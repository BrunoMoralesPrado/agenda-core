import { ForbiddenError, UnauthorizedError } from "@agenda-core/core";
import { describe, expect, it } from "vitest";
import {
  adminBookingsQuerySchema,
  adminBookingsResponseSchema,
  adminLoginInputSchema,
  adminResourceSchema,
  adminSchedulesResponseSchema,
  adminServiceSchema,
  adminSessionResponseSchema,
  createResourceInputSchema,
  createScheduleBlockInputSchema,
  createServiceInputSchema,
  replaceWorkingSchedulesInputSchema,
  toApiError,
  updateResourceInputSchema,
  updateServiceInputSchema,
} from "./index";

describe("adminLoginInputSchema & adminSessionResponseSchema", () => {
  it("normalizes email and tenantSlug and enforces password length bounds", () => {
    const parsed = adminLoginInputSchema.safeParse({
      tenantSlug: "  estudio-pulso-fitness  ",
      email: "  ADMIN@Estudio-Pulso-Demo.Example ",
      password: "SyntheticPassword2026!",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.tenantSlug).toBe("estudio-pulso-fitness");
      expect(parsed.data.email).toBe("admin@estudio-pulso-demo.example");
    }

    expect(
      adminLoginInputSchema.safeParse({
        tenantSlug: "   ",
        email: "admin@estudio-pulso-demo.example",
        password: "SyntheticPassword2026!",
      }).success,
    ).toBe(false);

    expect(
      adminLoginInputSchema.safeParse({
        tenantSlug: "estudio-pulso-fitness",
        email: "not-an-email",
        password: "SyntheticPassword2026!",
      }).success,
    ).toBe(false);

    expect(
      adminLoginInputSchema.safeParse({
        tenantSlug: "estudio-pulso-fitness",
        email: "admin@estudio-pulso-demo.example",
        password: "",
      }).success,
    ).toBe(false);

    expect(
      adminLoginInputSchema.safeParse({
        tenantSlug: "estudio-pulso-fitness",
        email: "admin@estudio-pulso-demo.example",
        password: "p".repeat(129),
      }).success,
    ).toBe(false);
  });

  it("validates adminSessionResponseSchema and maps 401/403 domain errors", () => {
    const session = adminSessionResponseSchema.safeParse({
      user: {
        id: "11111111-1111-4111-8111-111111111111",
        email: "admin@estudio-pulso-demo.example",
        displayName: "Administración Pulso Demo",
        role: "owner",
      },
      tenant: {
        id: "22222222-2222-4222-8222-222222222222",
        slug: "estudio-pulso-fitness",
        name: "Estudio Pulso Fitness",
        timezone: "America/Mexico_City",
        niche: "fitness",
      },
    });
    expect(session.success).toBe(true);

    expect(toApiError(new UnauthorizedError())).toEqual({
      status: 401,
      body: {
        code: "UNAUTHORIZED",
        message: "Tu sesión no es válida o expiró. Inicia sesión de nuevo.",
      },
    });
    expect(toApiError(new ForbiddenError())).toEqual({
      status: 403,
      body: {
        code: "FORBIDDEN",
        message: "No tienes permisos para acceder a este negocio.",
      },
    });
  });
});

describe("adminBookingsQuerySchema & adminBookingsResponseSchema", () => {
  it("accepts single-day and up-to-31-day date ranges with optional filters", () => {
    expect(
      adminBookingsQuerySchema.safeParse({
        from: "2026-05-01",
        to: "2026-05-01",
      }).success,
    ).toBe(true);

    expect(
      adminBookingsQuerySchema.safeParse({
        from: "2026-05-01",
        to: "2026-06-01",
        status: "confirmed",
        resourceId: "33333333-3333-4333-8333-333333333333",
      }).success,
    ).toBe(true);
  });

  it("rejects reversed ranges (to < from) and ranges exceeding 31 days", () => {
    expect(
      adminBookingsQuerySchema.safeParse({
        from: "2026-05-10",
        to: "2026-05-09",
      }).success,
    ).toBe(false);

    expect(
      adminBookingsQuerySchema.safeParse({
        from: "2026-05-01",
        to: "2026-06-02",
      }).success,
    ).toBe(false);
  });

  it("validates adminBookingsResponseSchema with enriched booking items", () => {
    const response = adminBookingsResponseSchema.safeParse({
      tenantSlug: "estudio-pulso-fitness",
      timezone: "America/Mexico_City",
      from: "2026-05-15",
      to: "2026-05-15",
      bookings: [
        {
          id: "44444444-4444-4444-8444-444444444444",
          tenantId: "22222222-2222-4222-8222-222222222222",
          resourceId: "33333333-3333-4333-8333-333333333333",
          serviceId: "55555555-5555-4555-8555-555555555555",
          mode: "group",
          status: "pending",
          startAt: "2026-05-15T15:00:00.000Z",
          endAt: "2026-05-15T16:00:00.000Z",
          customerName: "Persona Demo Uno",
          customerPhone: "+525500000101",
          generalNote: "Primera clase de prueba",
          createdAt: "2026-05-15T14:00:00.000Z",
          resourceName: "Sala Principal Demo",
          serviceName: "Clase Funcional Grupal",
          serviceDurationMinutes: 60,
          localDate: "2026-05-15",
          localStart: "09:00",
          localEnd: "10:00",
          expiresAt: "2026-05-15T14:30:00.000Z",
        },
      ],
    });

    expect(response.success).toBe(true);
  });
});

describe("resource and service admin CRUD schemas", () => {
  it("enforces createResourceInputSchema and updateResourceInputSchema rules", () => {
    expect(
      createResourceInputSchema.safeParse({
        name: "Especialista Demo",
        kind: "specialist",
        isActive: true,
      }).success,
    ).toBe(true);

    expect(
      createResourceInputSchema.safeParse({
        name: "A",
        kind: "specialist",
      }).success,
    ).toBe(false);

    expect(updateResourceInputSchema.safeParse({}).success).toBe(false);
    expect(
      updateResourceInputSchema.safeParse({ isActive: false }).success,
    ).toBe(true);

    expect(
      adminResourceSchema.safeParse({
        id: "33333333-3333-4333-8333-333333333333",
        name: "Especialista Demo",
        kind: "specialist",
        isActive: true,
        createdAt: "2026-05-15T14:00:00.000Z",
      }).success,
    ).toBe(true);
  });

  it("enforces one_to_one vs group capacity invariants on create and update service", () => {
    expect(
      createServiceInputSchema.safeParse({
        name: "Consulta General Demo",
        durationMinutes: 45,
        priceCents: 60000,
        mode: "one_to_one",
        capacity: 1,
      }).success,
    ).toBe(true);

    expect(
      createServiceInputSchema.safeParse({
        name: "Consulta Inválida",
        durationMinutes: 45,
        priceCents: 60000,
        mode: "one_to_one",
        capacity: 4,
      }).success,
    ).toBe(false);

    expect(
      createServiceInputSchema.safeParse({
        name: "Clase Grupal Demo",
        durationMinutes: 60,
        priceCents: 25000,
        mode: "group",
        capacity: 12,
      }).success,
    ).toBe(true);

    expect(
      createServiceInputSchema.safeParse({
        name: "Clase Grupal Inválida",
        durationMinutes: 60,
        priceCents: 25000,
        mode: "group",
        capacity: 1,
      }).success,
    ).toBe(false);

    // updateServiceInputSchema: requires >= 1 field, allows single-field partial update,
    // and enforces mode/capacity invariant whenever both are supplied together.
    expect(updateServiceInputSchema.safeParse({}).success).toBe(false);
    expect(
      updateServiceInputSchema.safeParse({ priceCents: 30000 }).success,
    ).toBe(true);
    expect(updateServiceInputSchema.safeParse({ capacity: 10 }).success).toBe(
      true,
    );
    expect(
      updateServiceInputSchema.safeParse({
        mode: "one_to_one",
        capacity: 2,
      }).success,
    ).toBe(false);
    expect(
      updateServiceInputSchema.safeParse({
        mode: "group",
        capacity: 1,
      }).success,
    ).toBe(false);
    expect(
      updateServiceInputSchema.safeParse({
        mode: "group",
        capacity: 8,
      }).success,
    ).toBe(true);

    expect(
      adminServiceSchema.safeParse({
        id: "55555555-5555-4555-8555-555555555555",
        name: "Clase Grupal Demo",
        durationMinutes: 60,
        priceCents: 25000,
        mode: "group",
        capacity: 12,
        createdAt: "2026-05-15T14:00:00.000Z",
      }).success,
    ).toBe(true);
  });
});

describe("working schedules and schedule blocks admin schemas", () => {
  it("validates replaceWorkingSchedulesInputSchema and rejects endTime <= startTime", () => {
    expect(
      replaceWorkingSchedulesInputSchema.safeParse({
        resourceId: null,
        items: [
          {
            dayOfWeek: 1,
            startTime: "08:00",
            endTime: "18:00",
            isActive: true,
          },
        ],
      }).success,
    ).toBe(true);

    expect(
      replaceWorkingSchedulesInputSchema.safeParse({
        items: [
          {
            dayOfWeek: 1,
            startTime: "18:00",
            endTime: "08:00",
            isActive: true,
          },
        ],
      }).success,
    ).toBe(false);

    expect(
      replaceWorkingSchedulesInputSchema.safeParse({
        items: [
          {
            dayOfWeek: 7,
            startTime: "08:00",
            endTime: "12:00",
            isActive: true,
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("validates createScheduleBlockInputSchema and adminSchedulesResponseSchema", () => {
    expect(
      createScheduleBlockInputSchema.safeParse({
        resourceId: "33333333-3333-4333-8333-333333333333",
        startAt: "2026-05-20T15:00:00.000Z",
        endAt: "2026-05-20T17:00:00.000Z",
        reason: "Mantenimiento preventivo de sala",
      }).success,
    ).toBe(true);

    expect(
      createScheduleBlockInputSchema.safeParse({
        startAt: "2026-05-20T17:00:00.000Z",
        endAt: "2026-05-20T15:00:00.000Z",
      }).success,
    ).toBe(false);

    expect(
      createScheduleBlockInputSchema.safeParse({
        startAt: "2026-05-20T15:00:00.000Z",
        endAt: "2026-05-20T17:00:00.000Z",
        reason: "r".repeat(161),
      }).success,
    ).toBe(false);

    expect(
      adminSchedulesResponseSchema.safeParse({
        schedules: [
          {
            id: "66666666-6666-4666-8666-666666666666",
            resourceId: null,
            dayOfWeek: 1,
            startTime: "08:00",
            endTime: "18:00",
            isActive: true,
          },
        ],
        blocks: [
          {
            id: "77777777-7777-4777-8777-777777777777",
            resourceId: "33333333-3333-4333-8333-333333333333",
            startAt: "2026-05-20T15:00:00.000Z",
            endAt: "2026-05-20T17:00:00.000Z",
            reason: "Mantenimiento preventivo de sala",
          },
        ],
      }).success,
    ).toBe(true);
  });
});
