# ADR 0001: Motor multi-tenant en PostgreSQL y demo genérico por nicho

- **Fecha:** 2026-12-15
- **Estado:** Aceptada
- **Contexto del Plan Maestro:** Sprint de 7 días · Tarea #6

## Contexto

Para validar tracción local en Puebla mientras se construye un sistema de portafolio con estándares de producción (`Agenda Core`), existen dos tensiones clásicas para un desarrollador individual con tiempo limitado (~12–15 h/semana en semestre con clases):

1. **Infraestructura vs. velocidad de entrega:** Armar múltiples servicios (Fastify aparte, Redis + BullMQ para colas, microservicios) multiplica puntos de fallo, configuración de despliegue y costo operativo antes de tener el primer cliente real.
2. **Ventas en frío vs. ingeniería reutilizable:** Hacer demos personalizadas para cada prospecto local consume 10–20 horas por negocio con tasa de cierre muy baja cuando el cliente aún no ha mostrado compromiso.

## Decisión

1. **Arquitectura multi-tenant única sobre PostgreSQL:**
   - Todas las entidades de negocio incluyen `tenant_id` con **Row-Level Security (RLS)** como defensa en profundidad, probada automáticamente en CI.
   - La integridad de reservas vive en la base de datos: `EXCLUDE USING gist` sobre `tstzrange` para citas 1:1 y actualizaciones condicionales / locks (`booked < capacity`) para clases con cupo.
   - La configuración de cada negocio (horarios, servicios, políticas, zona horaria) vive en tablas de datos, nunca hardcodeada por cliente.

2. **Monolito modular + cola en Postgres (`pg-boss`):**
   - `apps/web` (Next.js App Router + Route Handlers) sirve la página pública `/[slug]`, el panel y los endpoints/webhooks.
   - `apps/worker` (Node.js + `pg-boss`) procesa recordatorios, expiraciones y webhooks usando la misma instancia de PostgreSQL. Esto permite **outbox transaccional**: crear la cita y encolar el recordatorio ocurren en la misma transacción SQL sin necesitar Redis.

3. **Demo genérico por nicho en lugar de demos a medida en frío:**
   - Solo se mantienen demos genéricos con datos 100% sintéticos por nicho prioritario (estudios fitness y consultorios).
   - En reuniones de solución con prospectos calificados, el negocio se carga en vivo en ~10 minutos sobre la plataforma real y se envía un recordatorio de WhatsApp de prueba al teléfono del dueño.

## Consecuencias

### Positivas
- **Cero infraestructura redundante:** Un solo motor de base de datos (PostgreSQL) cubre transacciones, colas y aislamiento multi-tenant (~US$0–25/mes al arranque).
- **Atomicidad real:** Imposible crear una cita confirmada sin su recordatorio encolado o sufrir condiciones de carrera entre dos reservas simultáneas.
- **Tiempo protegido:** Evita quemar decenas de horas en demos desechables; cada mejora técnica beneficia a todos los tenants y al producto base.

### Trade-offs aceptados
- PostgreSQL absorbe tráfico transaccional y polling ligero de `pg-boss` (aceptable a escala de 1–10 negocios y miles de reservas al mes).
- Los primeros webhooks y páginas comparten despliegue en Next.js; el desacoplamiento por paquetes (`packages/core`, `packages/db`, `packages/api`) permite extraer servicios después sin reescribir la lógica de dominio.

## Cuándo revisar esta decisión (Umbrales)
- **Extraer colas a Redis + BullMQ:** si los jobs de `pg-boss` superan >50,000 jobs/día o el polling empieza a competir con latencia p95 de reservas en PostgreSQL.
- **Separar API HTTP fuera de Next.js:** si el tráfico de webhooks/integraciones móviles requiere escalado independiente o WebSockets persistentes de larga duración que superen el modelo serverless/container de `apps/web`.
- **Personalizaciones por cliente:** solo tras recibir anticipo formal y únicamente mediante banderas/configuración en base de datos, nunca en ramas separadas.
