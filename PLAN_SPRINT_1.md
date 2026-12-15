# Plan de Arranque — Sprint 1 (`agenda-core`)

> Meta del Sprint 1 (Semanas 1–2): tener el monorepo funcionando con PostgreSQL real (Neon + RLS + `EXCLUDE USING gist`), test de concurrencia con 50 peticiones paralelas en verde en GitHub Actions y un deploy vivo en Vercel con `/[slug]` + actualización en tiempo real.

## 0. Prerrequisitos en tu máquina
Tienes `node v26.13.1`, `npm 11.20.0` y `git` instalados, pero `pnpm` aún no está activado en tu `PATH`. Actívalo antes de crear el monorepo:

```powershell
corepack enable
corepack prepare pnpm@latest --activate
pnpm --version
```
*(Si `corepack` pide permisos o falla, alternativa directa: `npm install -g pnpm`.)*

## 1. Estructura del monorepo (`pnpm` + Turborepo)
Crea los archivos raíz (`package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`) con estos espacios de trabajo:
- `apps/web` — Next.js App Router (TypeScript + Tailwind CSS + ESLint)
- `apps/worker` — Worker Node.js con `pg-boss` y TypeScript (`tsx` en dev)
- `packages/db` — Drizzle ORM, migraciones SQL, políticas RLS, script de seed sintético
- `packages/core` — Funciones puras de cálculo de slots disponibles y reglas de cancelación (sin I/O, testeadas con Vitest)
- `packages/api` — Esquemas `zod` y tipos compartidos para requests/responses y eventos SSE

## 2. Esquema mínimo de PostgreSQL (Semana 1)
1. Crea proyecto gratuito en **Neon** (o Postgres local vía Docker para tests en CI).
2. Activa extensión `btree_gist` en la primera migración:
   ```sql
   CREATE EXTENSION IF NOT EXISTS btree_gist;
   ```
3. Tablas iniciales mínimas:
   - `tenants` (`id`, `slug`, `name`, `timezone` default `'America/Mexico_City'`, `niche`, `created_at`)
   - `resources` (`id`, `tenant_id`, `name`, `kind` — ej. especialista o sala)
   - `services` (`id`, `tenant_id`, `name`, `duration_minutes`, `price_cents`, `mode` `'one_to_one' | 'group'`)
   - `bookings` (`id`, `tenant_id`, `resource_id`, `service_id`, `time_slot tstzrange`, `status`, `customer_name`, `customer_phone`, `created_at`)
   - Constraint obligatorio en `bookings` para citas 1:1 activas:
     ```sql
     ALTER TABLE bookings
       ADD CONSTRAINT bookings_no_overlap
       EXCLUDE USING gist (
         tenant_id WITH =,
         resource_id WITH =,
         time_slot WITH &&
       ) WHERE (status IN ('pending', 'confirmed'));
     ```
4. Activa **Row-Level Security (RLS)** en `resources`, `services` y `bookings` usando `current_setting('app.tenant_id', true)::uuid`.

## 3. Pruebas obligatorias desde el día 1 (Vitest + Postgres real)
1. **Unit tests (`packages/core`):** generación de horarios disponibles respetando zona horaria `America/Mexico_City` y reservas existentes.
2. **Test de fuga multi-tenant (`packages/db`):** insertar datos en Tenant A y Tenant B; consultar con sesión de Tenant A y confirmar `0` filas de Tenant B.
3. **Test de concurrencia (`apps/web` o `packages/db`):** lanzar `Promise.all` con **50 solicitudes simultáneas** intentando reservar exactamente el mismo horario y recurso:
   - Exactamente **1** solicitud responde éxito (`201 Created`).
   - Las otras **49** fallan limpiamente por constraint (`409 Conflict`).
   - En base de datos queda exactamente **1** registro.

## 4. Interfaz pública `/[slug]` + Tiempo Real (alineado a Lyft Frontend)
Construye una primera versión limpia y responsiva de `/[slug]`:
- Selector de servicio, fecha y horarios disponibles accesibles por teclado (`<button>` semánticos, estados claros de carga/error, contraste accesible).
- **Conexión en tiempo real:** endpoint SSE `GET /api/tenants/[slug]/availability/stream` (o actualización en tiempo real ante cambios) para marcar al instante un horario como ocupado si alguien más lo apartó.
- **Manejo optimista de conflicto (`409 Conflict`):** si el usuario intenta reservar un horario que acaba de ocuparse milisegundos antes, mostrar un aviso humano claro (*"Alguien apartó este horario justo antes. Ya actualizamos los horarios libres."*) y refrescar sin perder sus datos del formulario.

## 5. CI/CD y Deploy (fin de Semana 2)
- `.github/workflows/ci.yml`: en cada push / PR corre:
  1. `pnpm install --frozen-lockfile`
  2. `pnpm typecheck` y `pnpm lint`
  3. Servicio `postgres:16` en GitHub Actions + migraciones + tests unitarios y de concurrencia (50 requests)
- Conecta `apps/web` a **Vercel** (preview deploys en cada PR + producción en `main`).
- Verifica desde otro dispositivo que `/[slug]` con datos sintéticos funciona en vivo y empieza a usar commits con **Conventional Commits** (`feat:`, `test:`, `fix:`, `docs:`).
