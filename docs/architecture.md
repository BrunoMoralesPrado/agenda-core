# Arquitectura e Invariantes de Ingeniería

Este documento define las fronteras modulares, las garantías de aislamiento en base de datos y los estándares técnicos que rigen `agenda-core`. Cualquier cambio a estas decisiones requiere un nuevo ADR en [`docs/adr/`](./adr/).

## 1. Fronteras del Monorepo y Grafo de Dependencias

El repositorio es un monorepo TypeScript gestionado con `pnpm` y Turborepo. La separación por paquetes mantiene la lógica de dominio libre de dependencias de red o infraestructura:

- `packages/core` (`@agenda-core/core`): lógica pura de negocio sin I/O (cálculo de horarios disponibles, traslapes de intervalos semiabiertos, conversiones de zona horaria, catálogo isomórfico de temas visuales y errores tipados de dominio). Los helpers criptográficos de servidor (`scrypt`, tokens y hash de IP) viven aislados en el subpath `@agenda-core/core/auth-server`.
- `packages/api` (`@agenda-core/api`): contratos HTTP, esquemas de validación `zod` y serialización de errores compartidos entre servidor y cliente. Depende únicamente de `@agenda-core/core`.
- `packages/db` (`@agenda-core/db`): esquema en Drizzle ORM, tipo personalizado `tstzrange`, migraciones SQL, políticas RLS, bootstrap de roles y repositorios transaccionales. Depende únicamente de `@agenda-core/core`.
- `apps/web` (`@agenda-core/web`): aplicación Next.js (App Router) que sirve la portada comercial, el registro de negocios `/registro`, las páginas legales (`/privacidad`, `/terminos`), las páginas públicas `/[slug]`, el panel operativo `/[slug]/admin`, el manifiesto y Service Worker PWA, los Route Handlers HTTP/SSE y los receptores de webhooks. No se levantan servidores HTTP paralelos como Fastify o Express.
- `apps/worker` (`@agenda-core/worker`): proceso Node.js con `pg-boss` encargado de recordatorios programados, expiraciones de reservas pendientes y procesamiento asíncrono de eventos.

```mermaid
graph TD
  WEB["apps/web (Next.js App Router + PWA)"] --> API["packages/api (Contratos Zod)"]
  WEB --> DB["packages/db (Drizzle + PostgreSQL)"]
  WEB --> CORE["packages/core (Dominio puro)"]
  WORKER["apps/worker (Node.js + pg-boss)"] --> DB
  WORKER --> CORE
  API --> CORE
  DB --> CORE
```

## 2. Persistencia Única, Colas Transaccionales y Control de Frecuencia

Toda la persistencia, el control de frecuencia HTTP y la mensajería interna operan sobre una sola instancia de **PostgreSQL** con **Drizzle ORM**:

- **Sin infraestructura duplicada:** no se utilizan Redis, BullMQ ni bases documentales externas.
- **Esquema `pgboss` dedicado:** el script de bootstrap crea el esquema `pgboss` con `AUTHORIZATION app_user` para que `apps/worker` inicialice y opere las tablas internas de `pg-boss` bajo el rol restringido `app_user` (`NOBYPASSRLS`), sin requerir permisos DDL sobre `public`.
- **Outbox transaccional (`outbox_events`) con `pg-boss`:** crear, confirmar, cancelar o expirar una reserva inserta o cancela sus eventos en `outbox_events` (`whatsapp_booking_confirmation`, `booking_expire_pending`, `booking_reminder_24h`, `booking_reminder_2h`, `whatsapp_booking_cancelled`) dentro de la misma transacción SQL atómica y bajo RLS. El proceso `apps/worker` reclama lotes vencidos con `FOR UPDATE SKIP LOCKED`, los publica en `pg-boss` y ejecuta entregas salientes, recordatorios y expiración automática de reservas `pending` según `bookings.expires_at`.
- **Rate limiting transaccional en PostgreSQL (`rate_limit_buckets`):** los endpoints sensibles (`POST /api/admin/auth/login`, `POST /api/admin/auth/register` y `POST /api/tenants/[slug]/bookings`) consumen cuota mediante la función atómica `public.consume_rate_limit(text, integer, integer)` (`SECURITY DEFINER`) usando hashes SHA-256 con sal (`RATE_LIMIT_SALT`) para no almacenar direcciones IP en claro. Al agotarse la ventana se responde `429 Too Many Requests` (`RATE_LIMIT_EXCEEDED`) junto con el encabezado estándar `Retry-After`.

## 3. Aislamiento Multi-Tenant Estricto (Defensa en Profundidad)

Todos los negocios comparten esquema físico bajo aislamiento fuerte garantizado por PostgreSQL:

1. **Columna `tenant_id` obligatoria:** toda tabla operativa (`resources`, `services`, `bookings`, `working_schedules`, `schedule_blocks`, `group_sessions`, `outbox_events`, `tenant_whatsapp_configs`, `whatsapp_messages`, `tenant_users`, `admin_sessions`, `legal_consents`) incluye `tenant_id` con referencia a `tenants(id)`.
2. **Separación de roles de base de datos:**
   - Las migraciones y tareas administrativas se ejecutan con `DATABASE_MIGRATION_URL` (rol propietario).
   - La aplicación web, el worker y las pruebas se conectan mediante `DATABASE_URL` usando el rol restringido `app_user` (`NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`).
   - Sobre la tabla `tenants`, `app_user` solo posee permiso `SELECT` en columnas públicas (`id`, `slug`, `name`, `timezone`, `niche`, `theme_id`, `color_mode`) para resolver rutas `/[slug]`, sin permisos directos de escritura sobre la tabla.
   - Para operaciones puntuales previas o transversales a `app.tenant_id`, se emplean funciones `SECURITY DEFINER` acotadas (`SET search_path = public, pg_temp`, `REVOKE ALL FROM PUBLIC`, `GRANT EXECUTE TO app_user`):
     - `public.resolve_tenant_by_whatsapp_phone_number_id(text)` devuelve exclusivamente el `tenant_id` asociado al identificador de línea de Meta.
     - `public.resolve_admin_session_by_token_hash(text)` resuelve únicamente `(session_id, tenant_id, user_id, expires_at)` para sesiones vigentes (`revoked_at IS NULL AND expires_at > now()`).
     - `public.register_tenant_account(...)` aprovisiona de forma atómica un nuevo negocio (`tenants`), su cuenta propietaria (`tenant_users`), su constancia legal (`legal_consents`), un recurso inicial, un servicio inicial y horarios base lunes a sábado sin otorgar `INSERT` global sobre `tenants` a `app_user`.
     - `public.update_tenant_appearance(uuid, text, text)` actualiza exclusivamente `theme_id` y `color_mode` verificando que `current_setting('app.tenant_id', true)::uuid` coincida con el negocio autenticado.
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
   - `resources`, `services`, `group_sessions`, `bookings` y `tenant_users` declaran restricciones `UNIQUE (tenant_id, id)`.
   - `bookings`, `working_schedules`, `schedule_blocks`, `group_sessions`, `outbox_events`, `whatsapp_messages`, `admin_sessions` y `legal_consents` referencian recursos, servicios, sesiones grupales, reservas o usuarios mediante llaves foráneas compuestas con `tenant_id`, impidiendo vínculos cruzados entre negocios incluso con privilegios administrativos (`SQLSTATE 23503`).
6. **Verificación continua:** toda tabla nueva debe acompañarse de pruebas de integración contra PostgreSQL real que comprueben lectura aislada, bloqueo de mutaciones cruzadas y comportamiento fail-closed sin contexto.

### Autenticación Administrativa y Endurecimiento HTTP

El acceso al panel operativo `/[slug]/admin` y a las rutas `/api/admin/**` mantiene aislamiento por negocio de extremo a extremo sin dependencias externas de sesión:

- **Credenciales y almacenamiento (`tenant_users`):** cada cuenta administrativa pertenece a un único `tenant_id` (`role IN ('owner', 'staff')`, correo normalizado único por `(tenant_id, email)`). Las contraseñas exigen complejidad mínima en registro (`>= 10` caracteres con al menos una letra y un dígito) y se derivan en servidor mediante `scrypt` (`node:crypto`, salt aleatorio de 16 bytes, comparación en tiempo constante `timingSafeEqual` y cálculo dummy ante negocio o correo inexistente).
- **Sesiones opacas, cookies y revocación global (`admin_sessions`):** al iniciar sesión o registrar un negocio se emite un token aleatorio de 32 bytes en la cookie `agenda_admin_session` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` en producción, vigencia de 7 días), almacenando en PostgreSQL únicamente su resumen SHA-256 (`token_hash`). Además del cierre individual (`POST /api/admin/auth/logout`), `POST /api/admin/auth/logout-all` revoca todas las sesiones activas del usuario en su negocio.
- **Resolución, autorización cross-tenant y middleware:** cada solicitud autentica el token, verifica bajo `withTenant` que la cuenta siga activa y exige coincidencia exacta entre `session.tenant.slug` y `[slug]` (`403 Forbidden` ante cruce de negocio, validación `Origin` en mutaciones). El middleware de Next.js fuerza `Cache-Control: no-store, private` sobre `/admin/**`, `/api/admin/**` y `/:slug/admin/**`, redirigiendo sin cookie a `/admin/login?tenant=<slug>`, mientras `next.config.ts` emite encabezados globales `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` y `Strict-Transport-Security` en producción.

## 4. Integridad de Reservas, Horarios y Control de Concurrencia

La prevención de sobrecupo y doble reserva reside en restricciones e invariantes del motor de base de datos, nunca en verificaciones previas en memoria (`SELECT` antes de `INSERT`):

- **Horarios laborales y bloqueos (`working_schedules` y `schedule_blocks`):**
  - `working_schedules` define ventanas locales `HH:mm` por día de la semana (`0..6`) específicas por `resource_id` o globales del negocio (`resource_id IS NULL`), soportando turnos partidos y días cerrados; si un negocio aún no configura filas, se aplica la ventana por defecto `09:00–19:00`.
  - `schedule_blocks` registra intervalos semiabiertos `tstzrange` indexados con GiST para mantenimiento, ausencias o cierres puntuales por recurso o a nivel negocio. Tanto el cálculo de disponibilidad como `POST /api/tenants/[slug]/bookings` rechazan intervalos fuera de ventana activa o traslapados con bloqueos.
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
  - **Serialización por recurso y prevención de deadlocks GiST:** bajo alta contención concurrente sobre un mismo índice GiST o al mezclar reservas individuales y sesiones grupales en el mismo recurso, `createBooking` adquiere primero un bloqueo transaccional por `(tenant_id, resource_id)`:
    ```sql
    SELECT pg_advisory_xact_lock(hashtext(tenant_id), hashtext(resource_id));
    ```
    Esto evita interbloqueos cíclicos `40P01`, garantiza exclusión mutua entre citas `one_to_one` y sesiones grupales activas (`booked_count > 0`) sobre el mismo recurso y traduce cualquier colisión a `BookingConflictError` (`409 Conflict`).
- **Clases y sesiones grupales (`mode = 'group'` y `group_sessions`):**
  - `group_sessions` materializa cada sesión por `(tenant_id, resource_id, service_id, time_slot)` con `CHECK (capacity > 1)` y `CHECK (booked_count >= 0 AND booked_count <= capacity)`.
  - Bajo el `pg_advisory_xact_lock` del recurso, `createBooking` verifica ausencia de citas `one_to_one` activas u otras clases grupales ocupadas en horarios traslapados, asegura la fila con `INSERT ... ON CONFLICT DO NOTHING` e incrementa el cupo de forma atómica (`UPDATE group_sessions SET booked_count = booked_count + 1 WHERE ... AND booked_count < capacity RETURNING *`). Si no quedan lugares, responde `409 Conflict`; al cancelar o expirar una reserva grupal vinculada por `(tenant_id, group_session_id)`, `booked_count` se decrementa en la misma transacción.
- **Vistas de agenda administrativa y alta manual:** el panel consulta rangos operativos (`GET /api/admin/tenants/[slug]/bookings`), resúmenes anuales de densidad y bloqueos (`GET /api/admin/tenants/[slug]/bookings/summary`) y permite registrar citas manuales (`POST /api/admin/tenants/[slug]/bookings`) sujetas a las mismas invariantes transaccionales de duración, exclusión GiST, cupo grupal y notificación SSE.

## 5. Manejo de Zonas Horarias

- Todos los instantes y rangos (`created_at`, `time_slot`) se almacenan en PostgreSQL en **UTC** usando `timestamptz` / `tstzrange`.
- Cada negocio define su zona horaria IANA en `tenants.timezone` (por defecto `America/Mexico_City`).
- La conversión entre fechas locales del negocio y UTC ocurre exclusivamente en las fronteras de presentación y cálculo de horarios (`@agenda-core/core`).

## 6. Integración Directa con WhatsApp Cloud API

- La comunicación con WhatsApp se realiza directo contra **WhatsApp Cloud API**, sin proveedores intermediarios (BSP).
- Todo webhook entrante debe verificar la firma HMAC-SHA256 del encabezado `X-Hub-Signature-256` contra el cuerpo crudo de la petición antes de procesar eventos.
- Los mensajes y confirmaciones entrantes se deduplican de forma idempotente por `wamid`.
- El envío saliente aplica control de cuota por negocio en código y mantiene canales de respaldo (`wa.me` con mensaje prellenado y correo electrónico) cuando un negocio aún no cuenta con línea verificada.

## 7. Estándares de Interfaz, Temas, PWA y Flujo de Código

- **HTML semántico, temas y accesibilidad:** páginas públicas, portada y panel construidos con elementos nativos accesibles por teclado, estados de foco visibles, 8 paletas editoriales con soporte claro/oscuro persistente por negocio (`tenants.theme_id`, `tenants.color_mode`) y diseño responsivo pensado primero para pantallas móviles.
- **PWA segura sin cacheo de datos privados:** manifiesto web instalable e interceptación en `public/sw.js` limitada estrictamente a recursos estáticos y respaldo sin conexión para navegación pública, excluyendo siempre `/api/**`, `/admin/**`, `/[slug]/admin/**`, `/registro` y métodos distintos de `GET`.
- **Tiempo real y conflictos optimistas:** actualización de disponibilidad y confirmaciones mediante Server-Sent Events (SSE) o consulta ligera. Ante una respuesta `409 Conflict`, la interfaz conserva los datos capturados por la persona usuaria, informa con claridad que el horario acaba de ocuparse y refresca las opciones libres.
- **Validación y contratos:** toda entrada externa (query params, payloads JSON, webhooks y variables de entorno) se valida en servidor con `zod` antes de tocar la capa de datos.
- **Historial de cambios:** commits pequeños y atómicos siguiendo **Conventional Commits** (`feat:`, `fix:`, `test:`, `docs:`, `chore:`).

## 8. Privacidad, Cumplimiento Legal en México y Uso Exclusivo de Datos Sintéticos

- **Cumplimiento normativo mexicano y evidencia de consentimiento (`legal_consents`):** los avisos y flujos de `/privacidad`, `/terminos` y `/registro` distinguen el carácter de Responsable (cuentas de negocio) y Encargado (reservas de clientes del negocio) conforme a la LFPDPPP vigente desde el 21 de marzo de 2025 ante la Secretaría Anticorrupción y Buen Gobierno (SABG), así como las reglas de consentimiento electrónico expreso del artículo 76 Bis de la LFPC y la NMX-COE-001-SCFI-2018. Toda alta exige casillas desmarcadas por defecto y persiste marca de tiempo, versión legal aceptada y `ip_hash` con sal.
- **Cero datos personales reales en el repositorio:** queda prohibido incluir nombres reales de clientes, teléfonos personales, correos productivos o identificadores privados en seeds, fixtures, configuración base (`site-config.ts`), pruebas o documentación. Todo dato por defecto debe ser sintético (`.example` o numeración ficticia `+52550000XXXX`).
- **Minimización de datos en salud y bienestar:** el sistema gestiona agenda operativa, no expedientes clínicos. Queda prohibido solicitar, aceptar o almacenar diagnósticos médicos, síntomas detallados, recetas o historiales clínicos; los esquemas de entrada rechazan explícitamente vocabulario clínico en notas generales.
