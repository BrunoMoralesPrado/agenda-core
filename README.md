# Agenda Core

Motor multi-tenant de reservas en línea y recordatorios automáticos por WhatsApp para negocios que operan por citas o cupos — como estudios fitness, consultorios y servicios locales.

`agenda-core` resuelve dos problemas frecuentes en la operación diaria: evita reservas duplicadas directamente en PostgreSQL bajo tráfico concurrente y mantiene aislado a cada negocio dentro de una misma base de datos mediante políticas estrictas de Row-Level Security (RLS).

## Garantías Técnicas Principales

- **Aislamiento multi-tenant fail-closed en PostgreSQL:** todas las tablas operativas (`resources`, `services`, `bookings`) fuerzan `ENABLE` + `FORCE ROW LEVEL SECURITY` sobre el rol sin privilegios `app_user` (`NOBYPASSRLS`). El contexto se fija localmente por transacción con `set_config('app.tenant_id', ..., true)`; cualquier consulta fuera de `withTenant` devuelve `0` filas en lectura y rechaza escrituras con `42501`.
- **Prevención declarativa de doble reserva y cero deadlocks GiST:** las citas individuales (`one_to_one`) usan rangos `tstzrange` semiabiertos `[inicio, fin)` con `EXCLUDE USING gist (tenant_id WITH =, resource_id WITH =, time_slot WITH &&)` parcial para estados activos (`pending`, `confirmed`), combinado con `pg_advisory_xact_lock` transaccional por recurso para serializar ráfagas paralelas sin interbloqueos cíclicos (`40P01`) y responder con `409 Conflict` determinista.
- **Integridad referencial cross-tenant:** llaves foráneas compuestas `(tenant_id, resource_id)` y `(tenant_id, service_id)` impiden asociar reservas con recursos o servicios de otro negocio incluso desde conexiones administrativas (`23503`).
- **Fechas en UTC de extremo a extremo:** almacenamiento exclusivo en `timestamptz` / `tstzrange` (UTC) y conversión en frontera según la zona IANA configurada en cada negocio (`America/Mexico_City` por defecto).
- **Colas y outbox sobre PostgreSQL (`pg-boss`):** `apps/worker` comparte el mismo motor PostgreSQL para procesar recordatorios, expiraciones y webhooks dentro de transacciones atómicas, sin depender de Redis.
- **Frontend y API unificados en Next.js:** `apps/web` utiliza Next.js App Router y Route Handlers con contratos validados en servidor mediante `zod`.

## Estructura del Monorepo

```text
agenda-core/
├── apps/
│   ├── web/            # Next.js App Router: vistas públicas, panel y Route Handlers HTTP/SSE
│   └── worker/         # Worker Node.js + pg-boss para recordatorios, expiraciones y webhooks
├── packages/
│   ├── core/           # Dominio puro sin I/O: disponibilidad, traslapes y zonas horarias
│   ├── api/            # Contratos HTTP, esquemas Zod y mapeo de errores
│   └── db/             # Drizzle ORM, tipo tstzrange, migraciones SQL, RLS, seeds y tests de DB
├── docs/
│   ├── architecture.md # Invariantes de arquitectura, modelo de seguridad y estándares
│   └── adr/
│       └── 0001-motor-multitenant-postgresql.md
├── docker-compose.yml  # Instancia local PostgreSQL 16 (postgres:16-alpine)
└── package.json
```

## Requisitos Previos

- **Node.js** `>= 22` (`.nvmrc` fijado en `24`)
- **pnpm** `12.x`
- **Docker** y Docker Compose (para levantar PostgreSQL 16 en local)

## Arranque y Desarrollo en Local

1. **Levantar PostgreSQL 16 en contenedor:**

   ```bash
   docker compose up -d db
   ```

2. **Configurar variables de entorno:**

   Copia `.env.example` a `.env` en la raíz del repositorio:

   ```bash
   cp .env.example .env
   ```

   *(En PowerShell: `Copy-Item .env.example .env`)*

   Variables requeridas:
   - `DATABASE_MIGRATION_URL`: rol propietario usado por `db:bootstrap`, `db:migrate` y `db:seed`.
   - `DATABASE_URL`: rol restringido `app_user` sujeto a RLS usado por la aplicación y las pruebas de integración.

3. **Instalar dependencias:**

   ```bash
   pnpm install
   ```

4. **Inicializar rol sujeto a RLS, aplicar migraciones y cargar datos sintéticos:**

   ```bash
   pnpm db:bootstrap
   pnpm db:migrate
   pnpm db:seed
   ```

5. **Ejecutar el entorno de desarrollo (`apps/web` y `apps/worker`):**

   ```bash
   pnpm dev
   ```

## Verificación y Pruebas

| Comando | Descripción |
| :--- | :--- |
| `pnpm test` | Ejecuta todas las suites unitarias y de integración con Vitest |
| `pnpm typecheck` | Verifica tipos estáticos en todos los paquetes y aplicaciones |
| `pnpm lint` | Ejecuta ESLint sobre TypeScript en todo el workspace |
| `pnpm build` | Compila el monorepo completo mediante Turborepo |

*(Asegúrate de exportar o cargar las variables de `.env` en tu terminal antes de correr `pnpm db:*` o `pnpm test` contra la base local.)*

### Cobertura actual de pruebas automatizadas

- **Dominio puro (`packages/core`):** pruebas unitarias de intervalos semiabiertos `[inicio, fin)`, generación de horarios disponibles con pasos personalizados, filtrado por estado de reserva (`pending`/`confirmed` vs. `cancelled`/`expired`) y conversión exacta entre UTC y zonas IANA (incluyendo bordes de horario de verano).
- **Contratos y validación (`packages/api`):** validación con `zod` de payloads de reserva, teléfonos E.164, rangos horarios válidos, consultas de disponibilidad, rechazo de términos clínicos en notas generales y traducción de errores de dominio a respuestas HTTP (`409`, `400`, `403`).
- **Aislamiento multi-tenant RLS (`packages/db/src/rls.integration.test.ts`):** pruebas contra PostgreSQL real conectando como `app_user` (`rolsuper = false`, `rolbypassrls = false`), verificando aislamiento de `SELECT`, bloqueo de `UPDATE`/`DELETE`/`INSERT` cruzados (`42501`), comportamiento fail-closed fuera de `withTenant`, acceso de solo lectura a `tenants` y cumplimiento de llaves foráneas compuestas (`23503`).
- **Concurrencia de reservas (`packages/db/src/concurrency.integration.test.ts`):** dispara **50 solicitudes simultáneas** intentando reservar exactamente el mismo recurso y horario; comprueba que **1** reserva se confirma, **49** reciben `BookingConflictError` (`409`), los bloques contiguos se insertan sin colisión y cancelar la reserva libera de inmediato el horario.
- **Integración Continua (`.github/workflows/ci.yml`):** GitHub Actions levanta un servicio `postgres:16-alpine`, ejecuta `typecheck`, `lint`, `build`, `db:bootstrap`, `db:migrate` y corre toda la suite de pruebas en cada push y pull request.

## Privacidad y Política de Datos Sintéticos

- **Datos 100% sintéticos:** todos los seeds (`Estudio Pulso Fitness`, `Consultorio Norte Demo`), pruebas y ejemplos emplean identidades y teléfonos ficticios (`+52550000XXXX`). No se almacenan datos personales reales en el repositorio.
- **Sin información clínica:** el motor administra disponibilidad y citas operativas; no recolecta ni persiste diagnósticos médicos, síntomas ni historiales clínicos.

## Documentación Técnica

- [Arquitectura e invariantes de ingeniería](./docs/architecture.md)
- [ADR 0001: Motor multi-tenant unificado sobre PostgreSQL](./docs/adr/0001-motor-multitenant-postgresql.md)
