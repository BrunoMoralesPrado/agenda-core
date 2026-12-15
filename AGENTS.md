# AGENTS.md — Instrucciones del Workspace `agenda-core` (`P1`)

Este repositorio es el **Proyecto Flagship (P1)** del Plan Maestro de Bruno (`estrategia-portafolio/PLAN_MAESTRO_PORTAFOLIO_Y_CARRERA.md`).

## Contexto y estado actual
- **Estado:** **ACTIVO (Meses 1–6)**. Prioridad #1 de ingeniería.
- **Regla de avance:** Ningún otro proyecto del portafolio empieza código productivo hasta que `agenda-core` tenga tests de concurrencia, CI en verde, deploy en producción y su README/ADR publicados.

## Decisiones de arquitectura fijas (NO cambiar sin nuevo ADR)
1. **Stack único:** TypeScript en todo el repo. Monorepo `pnpm` + Turborepo (`apps/web`, `apps/worker`, `packages/db`, `packages/core`, `packages/api`).
2. **Una sola base de datos:** PostgreSQL con Drizzle ORM. No agregues Redis, BullMQ ni MongoDB.
3. **Colas sobre Postgres:** Usa `pg-boss` para recordatorios, expiraciones y procesamiento de webhooks dentro de transacciones atómicas (outbox).
4. **API dentro de Next.js:** Usa Next.js App Router Route Handlers en `apps/web`; no levantes Fastify ni Express aparte.
5. **Multi-tenancy estricto:** Toda tabla de negocio lleva `tenant_id` y **Row-Level Security (RLS)** activa, acompañada de tests automáticos que verifiquen que un tenant no puede leer ni mutar datos de otro.
6. **Integridad de reservas en DB:**
   - Citas 1:1: `tstzrange` + `EXCLUDE USING gist (tenant_id WITH =, resource_id WITH =, time_slot WITH &&)`.
   - Clases grupales: `UPDATE ... SET booked = booked + 1 WHERE id = $1 AND booked < capacity RETURNING *` (o `SELECT ... FOR UPDATE`).
7. **Zonas horarias:** Almacena siempre en `timestamptz` (UTC) y convierte en frontera usando la zona del tenant (`America/Mexico_City`).
8. **WhatsApp Cloud API directa:** Sin BSP intermediario. Verifica `X-Hub-Signature-256`, deduplica por `wamid`, impón cuota por tenant en código y mantén respaldo `wa.me` + correo mientras Meta aprueba la cuenta.

## Estándares Frontend y Tiempo Real (Meta: Lyft Frontend Intern Summer 2027)
- Cuida especialmente **HTML semántico, accesibilidad (teclado/ARIA), CSS limpio y responsivo móvil-primero** en `/[slug]` y el panel.
- Implementa **actualización en tiempo real** (SSE o polling ligero) para disponibilidad de horarios y estado de confirmaciones por WhatsApp en el panel, además de manejo limpio de conflictos optimistas (`409 Conflict`).
- Escribe código listo para code review exigente: funciones pequeñas, validación `zod` en servidor, manejo explícito de errores y commits incrementales con **Conventional Commits** (`feat:`, `fix:`, `test:`, `docs:`, `chore:`).

## Restricciones de privacidad y datos
- **Prohibido** incluir datos reales de personas o negocios (teléfonos, correos, nombres de pacientes) en seeds, fixtures, tests o documentación pública. Usa generadores o fixtures 100% sintéticos.
- **No** recolectar ni almacenar diagnósticos médicos.
- Para textos de interfaz en español para usuarios finales, mantén un tono natural, claro y directo (sin jerga técnica ni lenguaje robótico de IA).
