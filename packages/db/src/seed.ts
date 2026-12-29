import { randomBytes, scryptSync } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { createDbClient } from "./client";
import { requireDatabaseMigrationUrl } from "./env";
import { upsertWorkingSchedules } from "./repositories/schedules";
import { upsertTenantWhatsAppConfig } from "./repositories/whatsapp";
import {
  bookings,
  resources,
  services,
  tenants,
  tenantUsers,
  workingSchedules
} from "./schema";
import { withTenant } from "./tenant";

const currentFile = fileURLToPath(import.meta.url);
const SEED_SCRYPT_N = 16384;
const SEED_SCRYPT_R = 8;
const SEED_SCRYPT_P = 1;
const SEED_SCRYPT_KEYLEN = 64;
const SEED_SCRYPT_MAXMEM = 130 * 1024 * 1024;

function hashSeedPassword(plainPassword: string): string {
  const salt = randomBytes(16);
  const derivedKey = scryptSync(plainPassword, salt, SEED_SCRYPT_KEYLEN, {
    N: SEED_SCRYPT_N,
    r: SEED_SCRYPT_R,
    p: SEED_SCRYPT_P,
    maxmem: SEED_SCRYPT_MAXMEM
  });
  return `scrypt$${SEED_SCRYPT_N}$${SEED_SCRYPT_R}$${SEED_SCRYPT_P}$${salt.toString("hex")}$${derivedKey.toString("hex")}`;
}

export async function seedDatabase(connectionString?: string): Promise<void> {
  const url = connectionString ?? requireDatabaseMigrationUrl();
  const { db, pool } = createDbClient(url, { max: 2 });
  const demoAdminPassword =
    process.env.DEMO_ADMIN_PASSWORD?.trim() || "DemoAgenda2026!";

  try {
    const [fitnessTenant] = await db
      .insert(tenants)
      .values({
        id: "10000000-0000-4000-8000-000000000001",
        slug: "estudio-pulso-fitness",
        name: "Estudio Pulso Fitness",
        timezone: "America/Mexico_City",
        niche: "fitness",
        themeId: "lino-salvia",
        colorMode: "light"
      })
      .onConflictDoUpdate({
        target: tenants.slug,
        set: {
          name: "Estudio Pulso Fitness",
          timezone: "America/Mexico_City",
          niche: "fitness",
          themeId: "lino-salvia",
          colorMode: "light"
        }
      })
      .returning({ id: tenants.id });

    const [clinicTenant] = await db
      .insert(tenants)
      .values({
        id: "20000000-0000-4000-8000-000000000002",
        slug: "consultorio-norte-demo",
        name: "Consultorio Norte Demo",
        timezone: "America/Mexico_City",
        niche: "clinic",
        themeId: "niebla-pizarra",
        colorMode: "light"
      })
      .onConflictDoUpdate({
        target: tenants.slug,
        set: {
          name: "Consultorio Norte Demo",
          timezone: "America/Mexico_City",
          niche: "clinic",
          themeId: "niebla-pizarra",
          colorMode: "light"
        }
      })
      .returning({ id: tenants.id });

    if (!fitnessTenant || !clinicTenant) {
      throw new Error("No se pudieron inicializar los tenants sintéticos.");
    }

    await withTenant(db, fitnessTenant.id, async (tx) => {
      const coachId = "10000000-0000-4000-8000-000000000101";
      const roomId = "10000000-0000-4000-8000-000000000102";
      const personalServiceId = "10000000-0000-4000-8000-000000000201";
      const groupServiceId = "10000000-0000-4000-8000-000000000202";

      await tx
        .insert(resources)
        .values([
          {
            id: coachId,
            tenantId: fitnessTenant.id,
            name: "Coach Demo Pulso",
            kind: "specialist",
            isActive: true
          },
          {
            id: roomId,
            tenantId: fitnessTenant.id,
            name: "Sala Principal Cycling",
            kind: "room",
            isActive: true
          }
        ])
        .onConflictDoUpdate({
          target: resources.id,
          set: {
            name: sql`excluded.name`,
            kind: sql`excluded.kind`,
            isActive: sql`excluded.is_active`
          }
        });

      await tx
        .insert(services)
        .values([
          {
            id: personalServiceId,
            tenantId: fitnessTenant.id,
            name: "Sesión Personalizada 1:1",
            durationMinutes: 60,
            priceCents: 45000,
            mode: "one_to_one",
            capacity: 1
          },
          {
            id: groupServiceId,
            tenantId: fitnessTenant.id,
            name: "Clase Grupal Indoor Cycling",
            durationMinutes: 50,
            priceCents: 22000,
            mode: "group",
            capacity: 12
          }
        ])
        .onConflictDoUpdate({
          target: services.id,
          set: {
            name: sql`excluded.name`,
            durationMinutes: sql`excluded.duration_minutes`,
            priceCents: sql`excluded.price_cents`,
            mode: sql`excluded.mode`,
            capacity: sql`excluded.capacity`
          }
        });

      // Estudio Pulso Fitness: lunes-domingo (0..6) 09:00–19:00
      await upsertWorkingSchedules(
        tx,
        fitnessTenant.id,
        [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
          resourceId: null,
          dayOfWeek,
          startTime: "09:00",
          endTime: "19:00",
          isActive: true
        }))
      );

      await upsertTenantWhatsAppConfig(tx, {
        tenantId: fitnessTenant.id,
        phoneNumberId: "100000000000001",
        displayPhoneE164: "+525500000900",
        isVerified: false,
        dailyQuotaLimit: 100
      });

      await tx
        .insert(tenantUsers)
        .values({
          id: "10000000-0000-4000-8000-000000000401",
          tenantId: fitnessTenant.id,
          email: "admin@estudio-pulso-demo.example",
          displayName: "Administración Pulso Demo",
          role: "owner",
          passwordHash: hashSeedPassword(demoAdminPassword),
          isActive: true
        })
        .onConflictDoNothing({
          target: [tenantUsers.tenantId, tenantUsers.email]
        });

      await tx
        .insert(bookings)
        .values({
          id: "10000000-0000-4000-8000-000000000301",
          tenantId: fitnessTenant.id,
          resourceId: coachId,
          serviceId: personalServiceId,
          mode: "one_to_one",
          timeSlot: {
            start: new Date("2026-06-15T16:00:00.000Z"),
            end: new Date("2026-06-15T17:00:00.000Z")
          },
          status: "confirmed",
          customerName: "Cliente Sintético Uno",
          customerPhone: "+525500000101",
          generalNote: "Horario matutino de entrenamiento demo"
        })
        .onConflictDoNothing({ target: bookings.id });
    });

    await withTenant(db, clinicTenant.id, async (tx) => {
      const specialistId = "20000000-0000-4000-8000-000000000101";
      const roomId = "20000000-0000-4000-8000-000000000102";
      const initialVisitServiceId = "20000000-0000-4000-8000-000000000201";
      const followUpServiceId = "20000000-0000-4000-8000-000000000202";

      await tx
        .insert(resources)
        .values([
          {
            id: specialistId,
            tenantId: clinicTenant.id,
            name: "Especialista Demo Norte",
            kind: "specialist",
            isActive: true
          },
          {
            id: roomId,
            tenantId: clinicTenant.id,
            name: "Cubículo Norte 1",
            kind: "room",
            isActive: true
          }
        ])
        .onConflictDoUpdate({
          target: resources.id,
          set: {
            name: sql`excluded.name`,
            kind: sql`excluded.kind`,
            isActive: sql`excluded.is_active`
          }
        });

      await tx
        .insert(services)
        .values([
          {
            id: initialVisitServiceId,
            tenantId: clinicTenant.id,
            name: "Cita Inicial de Orientación",
            durationMinutes: 45,
            priceCents: 60000,
            mode: "one_to_one",
            capacity: 1
          },
          {
            id: followUpServiceId,
            tenantId: clinicTenant.id,
            name: "Sesión de Seguimiento",
            durationMinutes: 30,
            priceCents: 45000,
            mode: "one_to_one",
            capacity: 1
          }
        ])
        .onConflictDoUpdate({
          target: services.id,
          set: {
            name: sql`excluded.name`,
            durationMinutes: sql`excluded.duration_minutes`,
            priceCents: sql`excluded.price_cents`,
            mode: sql`excluded.mode`,
            capacity: sql`excluded.capacity`
          }
        });

      // Consultorio Norte Demo: lunes-sábado (1..6) 09:00–18:00 (domingo cerrado)
      await tx
        .delete(workingSchedules)
        .where(
          sql`tenant_id = ${clinicTenant.id}::uuid AND resource_id IS NULL AND day_of_week = 0`
        );

      await upsertWorkingSchedules(
        tx,
        clinicTenant.id,
        [1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
          resourceId: null,
          dayOfWeek,
          startTime: "09:00",
          endTime: "18:00",
          isActive: true
        }))
      );

      await upsertTenantWhatsAppConfig(tx, {
        tenantId: clinicTenant.id,
        phoneNumberId: "200000000000002",
        displayPhoneE164: "+525500000901",
        isVerified: false,
        dailyQuotaLimit: 100
      });

      await tx
        .insert(tenantUsers)
        .values({
          id: "20000000-0000-4000-8000-000000000401",
          tenantId: clinicTenant.id,
          email: "admin@consultorio-norte-demo.example",
          displayName: "Administración Norte Demo",
          role: "owner",
          passwordHash: hashSeedPassword(demoAdminPassword),
          isActive: true
        })
        .onConflictDoNothing({
          target: [tenantUsers.tenantId, tenantUsers.email]
        });

      await tx
        .insert(bookings)
        .values({
          id: "20000000-0000-4000-8000-000000000301",
          tenantId: clinicTenant.id,
          resourceId: specialistId,
          serviceId: initialVisitServiceId,
          mode: "one_to_one",
          timeSlot: {
            start: new Date("2026-06-15T17:00:00.000Z"),
            end: new Date("2026-06-15T17:45:00.000Z")
          },
          status: "confirmed",
          customerName: "Visitante Sintético Dos",
          customerPhone: "+525500000102",
          generalNote: "Solicitud de horario matutino demo"
        })
        .onConflictDoNothing({ target: bookings.id });
    });
  } finally {
    await pool.end();
  }
}

const invokedDirectly =
  process.argv[1] !== undefined && resolve(process.argv[1]) === currentFile;

if (invokedDirectly) {
  seedDatabase()
    .then(() => {
      console.info(
        "[db:seed] Synthetic demo data seeded (Estudio Pulso Fitness, Consultorio Norte Demo)."
      );
    })
    .catch((error: unknown) => {
      console.error("[db:seed] Failed to seed synthetic data:", error);
      process.exitCode = 1;
    });
}
