# ADR 0001: Motor multi-tenant unificado sobre PostgreSQL

- **Fecha:** 2026-12-15
- **Estado:** Aceptada

## Contexto

Un sistema de reservas y recordatorios para múltiples negocios de servicios (estudios fitness, consultorios y atención por citas) debe garantizar tres propiedades críticas desde su primera versión productiva:

1. **Integridad transaccional bajo concurrencia:** impedir que dos solicitudes simultáneas reserven el mismo especialista, sala o último lugar disponible.
2. **Aislamiento estricto entre negocios (multi-tenancy):** asegurar que ninguna consulta o mutación de un negocio pueda leer o alterar registros de otro, incluso ante errores en filtros de aplicación.
3. **Confiabilidad en tareas diferidas:** garantizar que toda cita confirmada programe sus recordatorios y expiraciones sin perder mensajes entre una base de datos principal y un broker externo.

Distribuir estas responsabilidades desde el inicio entre servicios separados (API HTTP aparte, Redis + BullMQ para colas y esquemas aislados por cliente) introduce fallos de sincronización no transaccionales (escritura dual entre base de datos y cola), eleva la complejidad operativa y duplica componentes de infraestructura cuando una sola instancia moderna de PostgreSQL resuelve estos requisitos de forma nativa y atómica.

## Decisión

### 1. Motor único en PostgreSQL para datos, aislamiento e invariantes de agenda

- **Row-Level Security (RLS) como defensa en profundidad:** todas las tablas operativas incluyen `tenant_id`, habilitan `ENABLE` + `FORCE ROW LEVEL SECURITY` y son accedidas por la aplicación mediante un rol sin privilegios de superusuario (`app_user` con `NOBYPASSRLS`). El contexto del negocio se inyecta por transacción con `set_config('app.tenant_id', ..., true)` y políticas fail-closed (`NULLIF(current_setting('app.tenant_id', true), '')::uuid`), complementadas con llaves foráneas compuestas `(tenant_id, resource_id)` y `(tenant_id, service_id)`.
- **Exclusión declarativa y serialización por recurso en citas 1:1:** los bloques horarios se modelan con `tstzrange` semiabierto `[inicio, fin)` y extensión `btree_gist`, aplicando `EXCLUDE USING gist (tenant_id WITH =, resource_id WITH =, time_slot WITH &&)` sobre reservas activas (`pending`, `confirmed`) en modo `one_to_one`. Para evitar deadlocks cíclicos de `ShareLock` (`40P01`) en el índice GiST bajo ráfagas concurrentes sobre el mismo recurso, la transacción adquiere primero `pg_advisory_xact_lock(hashtext(tenant_id), hashtext(resource_id))`, logrando que las solicitudes perdedoras reciban limpiamente la violación de exclusión (`23P01` -> `409 Conflict`).
- **Control atómico de cupo en sesiones grupales:** las clases con capacidad múltiple actualizan cupos mediante sentencias condicionales atómicas (`booked < capacity`) o bloqueos de fila en PostgreSQL.
- **Configuración parametrizada en tablas:** zonas horarias (`timestamptz` en UTC con conversión por `tenants.timezone`), duración de servicios, modalidades y recursos se almacenan como datos por negocio, sin ramificaciones de código por tenant.

### 2. Monolito modular TypeScript y outbox transaccional con `pg-boss`

- **Fronteras internas claras en un solo monorepo (`pnpm` + Turborepo):**
  - `packages/core`: reglas puras de disponibilidad y zonas horarias sin I/O.
  - `packages/api`: contratos y validación `zod`.
  - `packages/db`: esquema Drizzle, migraciones SQL, RLS y repositorios.
  - `apps/web`: Next.js App Router para vistas públicas `/[slug]`, panel operativo, Route Handlers HTTP/SSE y recepción de webhooks.
  - `apps/worker`: proceso Node.js con `pg-boss` conectado al mismo PostgreSQL.
- **Outbox atómico sin broker externo:** al residir `pg-boss` sobre PostgreSQL, la inserción o cambio de estado de una reserva y el encolado de sus recordatorios o procesamientos de webhook comparten transacción SQL, eliminando inconsistencias por caída parcial entre servicios.

## Consecuencias

### Positivas

- **Atomicidad de extremo a extremo:** no existe ventana donde una reserva se confirme en base de datos y su trabajo de recordatorio quede sin registrar, ni condición de carrera donde dos transacciones simultáneas dupliquen una cita 1:1.
- **Aislamiento verificable en CI:** las garantías de RLS, llaves foráneas compuestas y contención concurrente (50 solicitudes paralelas al mismo horario) se prueban de forma determinista contra PostgreSQL 16 real en cada ejecución de pruebas.
- **Operación simple:** un único motor de estado que respaldar, monitorear y migrar.

### Trade-offs aceptados

- **Carga compartida en PostgreSQL:** la misma instancia atiende operaciones transaccionales de agenda y el sondeo ligero de colas de `pg-boss`, lo cual es adecuado para cargas bajas y medias (decenas de miles de reservas y trabajos diarios).
- **Acoplamiento inicial de despliegue HTTP en `apps/web`:** páginas y endpoints conviven en Next.js; mantener las reglas de negocio y el acceso a datos aislados en `packages/core`, `packages/api` y `packages/db` permite extraer un servicio HTTP dedicado en el futuro sin reescribir dominio ni persistencia.

## Umbrales para revisar esta decisión

- **Extracción de colas a un broker dedicado (Redis / BullMQ o cola gestionada):** si el volumen sostenido de trabajos en `pg-boss` supera ~50,000 jobs/día o la contención de sondeo impacta la latencia p95 de escritura en `bookings`.
- **Separación de API/webhooks fuera de `apps/web`:** si el tráfico de webhooks entrantes o conexiones persistentes en tiempo real demanda políticas de escalado horizontal y tiempos de ejecución independientes del frontend.
- **Particionado o instancias dedicadas por tenant:** si un negocio de alto volumen o con requisitos regulatorios específicos requiere aislamiento físico de almacenamiento o cómputo.
