# Agenda Core (`P1` · Tier 1 · Flagship)

> **Estado:** **ACTIVO — EMPEZAR AQUÍ** (Meses 1–6 del Plan Maestro).
> No inicies `recepcionista-ia` ni proyectos posteriores hasta que este repo tenga tests de concurrencia, CI en verde, deploy vivo, README completo y ADR 0001.

Plataforma multi-tenant de reservas y recordatorios automáticos por WhatsApp para negocios de servicios (estudios fitness y consultorios), construida para operar en producción y servir como caso técnico central de portafolio.

## Problema e impacto que medimos
Negocios locales pierden ingresos por inasistencias (*no-shows*) y pierden horas contestando manualmente disponibilidad por WhatsApp y DM de Instagram. Este sistema permite agendar desde un enlace público ligero (`/[slug]`), evita reservas duplicadas en base de datos, envía recordatorios automáticos con confirmación de un toque y mide:
- Tasa de *no-show* antes y después
- Reservas procesadas por semana
- Tasa de confirmación vía WhatsApp
- Horas operativas ahorradas en recepción

## Stack cerrado (ver Plan Maestro §1.4 y §3)
- **Monorepo:** `pnpm` + Turborepo
- **Frontend & API (`apps/web`):** Next.js (App Router), React, TypeScript, Tailwind CSS, Route Handlers
- **Worker (`apps/worker`):** Node.js + `pg-boss` sobre PostgreSQL (recordatorios 24 h / 2 h, expiración, outbox, webhooks)
- **Base de datos (`packages/db`):** PostgreSQL (Neon/Supabase) + Drizzle ORM + Row-Level Security (`RLS`) + `EXCLUDE USING gist` (`btree_gist`)
- **Dominio y contratos (`packages/core`, `packages/api`):** lógica pura de disponibilidad + esquemas `zod` compartidos
- **Mensajería:** WhatsApp Cloud API directa (plantillas Utility, verificación `X-Hub-Signature-256`, deduplicación por `wamid`, cuota por tenant en código; respaldo `wa.me` + correo mientras Meta aprueba la cuenta)
- **Auth & Calidad:** Better Auth / Auth.js para staff; enlace firmado u OTP para cliente final · Vitest, Playwright, k6, Sentry, `pino`, GitHub Actions, Vercel

## Enfoque Frontend y Tiempo Real (alineado a Lyft Frontend Intern Summer 2027)
Además de la solidez transaccional, el frontend público (`/[slug]`) y el panel del negocio están diseñados para resolver problemas reales de interfaz y tiempo real:
- **HTML semántico, CSS responsivo y React moderno:** página pública rápida pensada para tráfico móvil desde la bio de Instagram.
- **Actualización en tiempo real:** stream **SSE** (Server-Sent Events) o polling ligero para reflejar cambios de disponibilidad y confirmaciones de WhatsApp sin recargar la página.
- **UI optimista con recuperación ante `409 Conflict`:** si dos clientes toman el último lugar al mismo tiempo, la interfaz maneja el rechazo del servidor con retroalimentación clara y recarga automática de horarios disponibles.
- **Pruebas en todos los niveles:** unitarias (Vitest), integración y concurrencia contra PostgreSQL real (50 solicitudes paralelas), E2E (Playwright) y carga (k6).

## Estructura objetivo del monorepo
```text
agenda-core/
├── apps/
│   ├── web/         # Next.js App Router: /[slug], panel, route handlers, SSE, webhooks
│   └── worker/      # Node + pg-boss: recordatorios, expiraciones, outbox
├── packages/
│   ├── db/          # Drizzle schema, migraciones, RLS, seeds 100% sintéticos
│   ├── core/        # Lógica pura de disponibilidad y reglas de cancelación
│   └── api/         # Contratos zod compartidos
├── docs/adr/        # Decisiones de arquitectura numeradas
├── PLAN_SPRINT_1.md # Guía paso a paso para arrancar esta semana
└── README.md
```

## Reglas de seguridad y privacidad
1. **Solo datos sintéticos en el repositorio público.** Nunca subas teléfonos, correos ni nombres de clientes o pacientes reales.
2. **Zonas horarias:** todo almacenado en `timestamptz` UTC; cada tenant guarda su zona horaria (por defecto `America/Mexico_City`).
3. **Datos mínimos:** en caso de consultorios, solo guardar motivo general de la cita, nunca diagnósticos ni expedientes clínicos.

## Primeros pasos
Revisa [PLAN_SPRINT_1.md](./PLAN_SPRINT_1.md) y [docs/adr/0001-motor-multitenant-y-demo-generico.md](./docs/adr/0001-motor-multitenant-y-demo-generico.md) para iniciar el scaffolding del monorepo.
