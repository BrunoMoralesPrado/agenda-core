# Arquitectura e Invariantes de Ingeniería

Este documento define las fronteras modulares, las garantías de aislamiento en base de datos y los estándares técnicos que rigen `agenda-core`. Cualquier cambio a estas decisiones requiere un nuevo ADR en [`docs/adr/`](./adr/).

## 1. Fronteras del Monorepo y Grafo de Dependencias

El repositorio es un monorepo TypeScript gestionado con `pnpm` y Turborepo. La separación por paquetes mantiene la lógica de dominio libre de dependencias de red o infraestructura:

- `packages/core` (`@agenda-core/core`): lógica pura de negocio sin I/O (cálculo de horarios disponibles, traslapes de intervalos semiabiertos, conversiones de zona horaria y errores tipados de dominio).
- `packages/api` (`@agenda-core/api`): contratos HTTP, esquemas de validación `zod` y serialización de errores compartidos entre servidor y cliente. Depende únicamente de `@agenda-core/core`.
- `packages/db` (`@agenda-core/db`): esquema en Drizzle ORM, tipo personalizado `tstzrange`, migraciones SQL, políticas RLS, bootstrap de roles y repositorios transaccionales. Depende únicamente de `@agenda-core/core`.
- `apps/web` (`@agenda-core/web`): aplicación Next.js (App Router) que sirve las páginas públicas `/[slug]`, el panel operativo, los Route Handlers HTTP/SSE y los receptores de webhooks. No se levantan servidores HTTP paralelos como Fastify o Express.
- `apps/worker` (`@agenda-core/worker`): proceso Node.js con `pg-boss` encargado de recordatorios programados, expiraciones de reservas pendientes y procesamiento asíncrono de eventos.

```mermaid
graph TD
  WEB["apps/web (Next.js App Router)"] --> API["packages/api (Contratos Zod)"]
  WEB --> DB["packages/db (Drizzle + PostgreSQL)"]
  WEB --> CORE["packages/core (Dominio puro)"]
  WORKER["apps/worker (Node.js + pg-boss)"] --> DB
  WORKER --> CORE
  API --> CORE
  DB --> CORE
```

## 2. Persistencia Única y Colas Transaccionales

Toda la persistencia y la mensajería interna operan sobre una sola instancia de **PostgreSQL** con **Drizzle ORM**:

- **Sin infraestructura duplicada:** no se utilizan Redis, BullMQ ni bases documentales externas.
- **Outbox transaccional con `pg-boss`:** los trabajos en segundo plano (recordatorios 24 h / 2 h antes de la cita, expiración de bloqueos temporales y entregas salientes) viven en el mismo motor PostgreSQL. Confirmar una reserva y encolar sus trabajos asociados ocurre dentro de la misma transacción SQL atómica.

## 3. Aislamiento Multi-Tenant Estricto (Defensa en Profundidad)

Todos los negocios comparten esquema físico bajo aislamiento fuerte garantizado por PostgreSQL:

1. **Columna `tenant_id` obligatoria:** toda tabla operativa (`resources`, `services`, `bookings`) incluye `tenant_id` con referencia a `tenants(id)`.
2. **Separación de roles de base de datos:**
   - Las migraciones y tareas administrativas se ejecutan con `DATABASE_MIGRATION_URL` (rol propietario).
   - La aplicación web, el worker y las pruebas se conectan mediante `DATABASE_URL` usando el rol restringido `app_user` (`NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`).
   - Sobre la tabla `tenants`, `app_user` solo posee permiso `SELECT` en columnas públicas (`id`, `slug`, `name`, `timezone`, `niche`) para resolver rutas `/[slug]`, sin permisos de escritura.
3. **Row-Level Security forzada y fail-closed:**
   - Cada tabla operativa activa `ENABLE ROW LEVEL SECURITY` y `FORCE ROW LEVEL SECURITY`.
   - Las políticas para `app_user` evalúan `USING` y `WITH CHECK` contra:
     ```sql
     tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
     ```
   - Si una consulta corre fuera de contexto transaccional (`app.tenant_id` vacío o ausente), la expresión evalúa a `NULL`: las lecturas devuelven `0` filas y cualquier intento de escritura falla con `SQLSTATE 42501`.
4. **Contexto por transacción (`withTenant`):**
   - El helper `withTenant(db, tenantId, fn)` valida que `tenantId` sea un UUID bien formado, abre una transacción y fija `SELECT set_config('app.tenant_id', tenantId, true)` con alcance estrictamente local a esa transacción, evitando contaminación en el pool de conexiones.
5. **Llaves foráneas compuestas cross-tenant:**
   - `resources` y `services` declaran restricciones `UNIQUE (tenant_id, id)`.
   - `bookings` referencia `(tenant_id, resource_id)` y `(tenant_id, service_id)` mediante llaves foráneas compuestas, impidiendo vincular un recurso o servicio perteneciente a otro negocio incluso con privilegios administrativos (`SQLSTATE 23503`).
6. **Verificación continua:** toda tabla nueva debe acompañarse de pruebas de integración contra PostgreSQL real que comprueben lectura aislada, bloqueo de mutaciones cruzadas y comportamiento fail-closed sin contexto.

## 4. Integridad de Reservas y Control de Concurrencia

La prevención de sobrecupo y doble reserva reside en restricciones e invariantes del motor de base de datos, nunca en verificaciones previas en memoria (`SELECT` antes de `INSERT`):

- **Citas individuales (`mode = 'one_to_one'`):**
  - El horario se almacena en una columna `tstzrange` con restricción `CHECK` que exige intervalos no vacíos y semiabiertos `[inicio, fin)` (`lower_inc(time_slot) AND NOT upper_inc(time_slot)`), permitiendo citas contiguas como `[10:00, 11:00)` y `[11:00, 12:00)` sin falso conflicto.
  - Con la extensión `btree_gist`, la restricción parcial `bookings_one_to_one_no_overlap` impide traslapes para un mismo negocio y recurso cuando la cita está activa:
    ```sql
    EXCLUDE USING gist (
      tenant_id WITH =,
      resource_id WITH =,
      time_slot WITH &&
    ) WHERE (status IN ('pending', 'confirmed') AND mode = 'one_to_one')
    ```
  - Al cancelar o expirar una reserva (`status IN ('cancelled', 'expired')`), el registro deja de participar en el índice parcial y libera el horario de inmediato conservando trazabilidad histórica.
  - **Prevención de deadlocks GiST bajo alta contención:** cuando decenas de transacciones paralelas intentan insertar el mismo rango en un índice GiST, PostgreSQL puede producir interbloqueos cíclicos de `ShareLock` (`SQLSTATE 40P01`). Para serializar ordenadamente los intentos concurrentes sobre el mismo recurso sin perder la garantía declarativa del constraint, `createBooking` adquiere primero un bloqueo transaccional liviano:
    ```sql
    SELECT pg_advisory_xact_lock(hashtext(tenant_id), hashtext(resource_id));
    ```
    Así, la primera transacción confirma la cita y las demás reciben de forma determinista la violación de exclusión `23P01`, traducida a `BookingConflictError` (`409 Conflict`).
- **Clases y sesiones grupales (`mode = 'group'`):**
  - El control de cupo se resuelve de forma atómica en base de datos mediante actualización condicional (`UPDATE ... SET booked = booked + 1 WHERE id = $1 AND booked < capacity RETURNING *`) o bloqueo explícito de fila (`SELECT ... FOR UPDATE`), rechazando cualquier incremento por encima de `capacity`.

## 5. Manejo de Zonas Horarias

- Todos los instantes y rangos (`created_at`, `time_slot`) se almacenan en PostgreSQL en **UTC** usando `timestamptz` / `tstzrange`.
- Cada negocio define su zona horaria IANA en `tenants.timezone` (por defecto `America/Mexico_City`).
- La conversión entre fechas locales del negocio y UTC ocurre exclusivamente en las fronteras de presentación y cálculo de horarios (`@agenda-core/core`).

## 6. Integración Directa con WhatsApp Cloud API

- La comunicación con WhatsApp se realiza directo contra **WhatsApp Cloud API**, sin proveedores intermediarios (BSP).
- Todo webhook entrante debe verificar la firma HMAC-SHA256 del encabezado `X-Hub-Signature-256` contra el cuerpo crudo de la petición antes de procesar eventos.
- Los mensajes y confirmaciones entrantes se deduplican de forma idempotente por `wamid`.
- El envío saliente aplica control de cuota por negocio en código y mantiene canales de respaldo (`wa.me` con mensaje prellenado y correo electrónico) cuando un negocio aún no cuenta con línea verificada.

## 7. Estándares de Interfaz, API y Flujo de Código

- **HTML semántico y accesibilidad:** páginas públicas `/[slug]` y panel construidos con elementos nativos accesibles por teclado, atributos ARIA donde aporten contexto real, estados de foco visibles y diseño responsivo pensado primero para pantallas móviles.
- **Tiempo real y conflictos optimistas:** actualización de disponibilidad y confirmaciones mediante Server-Sent Events (SSE) o consulta ligera. Ante una respuesta `409 Conflict`, la interfaz conserva los datos capturados por la persona usuaria, informa con claridad que el horario acaba de ocuparse y refresca las opciones libres.
- **Validación y contratos:** toda entrada externa (query params, payloads JSON, webhooks y variables de entorno) se valida en servidor con `zod` antes de tocar la capa de datos.
- **Historial de cambios:** commits pequeños y atómicos siguiendo **Conventional Commits** (`feat:`, `fix:`, `test:`, `docs:`, `chore:`).

## 8. Privacidad y Uso Exclusivo de Datos Sintéticos

- **Cero datos personales reales en el repositorio:** queda prohibido incluir nombres reales, teléfonos personales, correos o identificadores de clientes en seeds, fixtures, pruebas unitarias/integración o documentación. Todo dato de ejemplo debe ser claramente sintético (por ejemplo, numeración ficticia `+52550000XXXX`).
- **Minimización de datos en salud y bienestar:** el sistema gestiona agenda operativa, no expedientes clínicos. Queda prohibido solicitar, aceptar o almacenar diagnósticos médicos, síntomas detallados, recetas o historiales clínicos; los esquemas de entrada rechazan explícitamente vocabulario clínico en notas generales.
