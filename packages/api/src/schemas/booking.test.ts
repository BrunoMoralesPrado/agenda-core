import { describe, expect, it } from "vitest";
import {
  availabilityQuerySchema,
  availabilityResponseSchema,
  availableSlotSchema,
  createBookingInputSchema,
  scheduleBlockSchema,
  tenantCatalogResponseSchema,
  workingScheduleSchema,
} from "./booking";

const SYNTHETIC_BOOKING_PAYLOAD = {
  resourceId: "11111111-1111-4111-8111-111111111111",
  serviceId: "22222222-2222-4222-8222-222222222222",
  mode: "one_to_one" as const,
  startAt: "2026-05-15T16:00:00.000Z",
  endAt: "2026-05-15T17:00:00.000Z",
  customerName: "Persona Demo Uno",
  customerPhone: "+525500000101",
  generalNote: "Primera visita de seguimiento general",
};

describe("createBookingInputSchema", () => {
  it("accepts a valid synthetic booking payload", () => {
    const parsed = createBookingInputSchema.safeParse(SYNTHETIC_BOOKING_PAYLOAD);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.customerName).toBe("Persona Demo Uno");
      expect(parsed.data.customerPhone).toBe("+525500000101");
    }
  });

  it("rejects when endAt is equal to or earlier than startAt", () => {
    const equalResult = createBookingInputSchema.safeParse({
      ...SYNTHETIC_BOOKING_PAYLOAD,
      endAt: SYNTHETIC_BOOKING_PAYLOAD.startAt,
    });
    expect(equalResult.success).toBe(false);
    if (!equalResult.success) {
      expect(equalResult.error.issues.some((i) => i.path.join(".") === "endAt")).toBe(
        true,
      );
    }

    const earlierResult = createBookingInputSchema.safeParse({
      ...SYNTHETIC_BOOKING_PAYLOAD,
      startAt: "2026-05-15T17:00:00.000Z",
      endAt: "2026-05-15T16:00:00.000Z",
    });
    expect(earlierResult.success).toBe(false);
  });

  it("rejects invalid UUID, invalid ISO datetime without offset, and invalid E.164 phone", () => {
    expect(
      createBookingInputSchema.safeParse({
        ...SYNTHETIC_BOOKING_PAYLOAD,
        resourceId: "not-a-uuid",
      }).success,
    ).toBe(false);

    expect(
      createBookingInputSchema.safeParse({
        ...SYNTHETIC_BOOKING_PAYLOAD,
        startAt: "2026-05-15 16:00:00",
      }).success,
    ).toBe(false);

    expect(
      createBookingInputSchema.safeParse({
        ...SYNTHETIC_BOOKING_PAYLOAD,
        customerPhone: "5500000101",
      }).success,
    ).toBe(false);
  });

  it("rejects clinical or medical diagnosis terms in generalNote", () => {
    const clinicalNotes = [
      "Traigo mi diagnóstico previo",
      "Consulta por síntomas recientes",
      "Necesito receta médica",
      "Adjunto historia clínica",
    ];

    for (const note of clinicalNotes) {
      const result = createBookingInputSchema.safeParse({
        ...SYNTHETIC_BOOKING_PAYLOAD,
        generalNote: note,
      });
      expect(result.success).toBe(false);
    }
  });
});

describe("availabilityQuerySchema", () => {
  it("accepts a valid query with optional resourceId", () => {
    const withResource = availabilityQuerySchema.safeParse({
      serviceId: "22222222-2222-4222-8222-222222222222",
      resourceId: "11111111-1111-4111-8111-111111111111",
      date: "2026-05-15",
    });
    expect(withResource.success).toBe(true);

    const withoutResource = availabilityQuerySchema.safeParse({
      serviceId: "22222222-2222-4222-8222-222222222222",
      date: "2026-05-15",
    });
    expect(withoutResource.success).toBe(true);
  });

  it("rejects invalid calendar dates and malformed serviceId", () => {
    expect(
      availabilityQuerySchema.safeParse({
        serviceId: "22222222-2222-4222-8222-222222222222",
        date: "2026-02-30",
      }).success,
    ).toBe(false);

    expect(
      availabilityQuerySchema.safeParse({
        serviceId: "invalid-id",
        date: "2026-05-15",
      }).success,
    ).toBe(false);
  });
});

describe("tenantCatalogResponseSchema", () => {
  const VALID_CATALOG = {
    tenant: {
      id: "33333333-3333-4333-8333-333333333333",
      slug: "estudio-demo",
      name: "Estudio Demo",
      timezone: "America/Mexico_City",
      niche: "fitness" as const,
    },
    resources: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        name: "Coach Demo",
        kind: "specialist" as const,
      },
    ],
    services: [
      {
        id: "22222222-2222-4222-8222-222222222222",
        name: "Sesión Demo",
        durationMinutes: 60,
        priceCents: 45000,
        mode: "one_to_one" as const,
        capacity: 1,
      },
    ],
  };

  it("accepts a valid synthetic tenant catalog response", () => {
    const parsed = tenantCatalogResponseSchema.safeParse(VALID_CATALOG);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.tenant.slug).toBe("estudio-demo");
      expect(parsed.data.resources).toHaveLength(1);
      expect(parsed.data.services).toHaveLength(1);
    }
  });

  it("rejects invalid niche, invalid resource kind, and negative priceCents", () => {
    expect(
      tenantCatalogResponseSchema.safeParse({
        ...VALID_CATALOG,
        tenant: { ...VALID_CATALOG.tenant, niche: "unknown_niche" },
      }).success,
    ).toBe(false);

    expect(
      tenantCatalogResponseSchema.safeParse({
        ...VALID_CATALOG,
        resources: [{ ...VALID_CATALOG.resources[0], kind: "unknown_kind" }],
      }).success,
    ).toBe(false);

    expect(
      tenantCatalogResponseSchema.safeParse({
        ...VALID_CATALOG,
        services: [{ ...VALID_CATALOG.services[0], priceCents: -100 }],
      }).success,
    ).toBe(false);
  });
});

describe("availabilityResponseSchema", () => {
  const VALID_AVAILABILITY = {
    tenantSlug: "estudio-demo",
    timezone: "America/Mexico_City",
    date: "2026-05-15",
    serviceId: "22222222-2222-4222-8222-222222222222",
    resourceId: "11111111-1111-4111-8111-111111111111",
    durationMinutes: 60,
    slots: [
      {
        startAt: "2026-05-15T15:00:00.000Z",
        endAt: "2026-05-15T16:00:00.000Z",
        localStart: "09:00",
        localEnd: "10:00",
      },
    ],
  };

  it("accepts a valid availability response with slots", () => {
    const parsed = availabilityResponseSchema.safeParse(VALID_AVAILABILITY);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.slots).toHaveLength(1);
      expect(parsed.data.slots[0]?.localStart).toBe("09:00");
    }
  });

  it("rejects slots where endAt <= startAt", () => {
    const equalResult = availabilityResponseSchema.safeParse({
      ...VALID_AVAILABILITY,
      slots: [
        {
          startAt: "2026-05-15T15:00:00.000Z",
          endAt: "2026-05-15T15:00:00.000Z",
          localStart: "09:00",
          localEnd: "09:00",
        },
      ],
    });
    expect(equalResult.success).toBe(false);

    const earlierResult = availabilityResponseSchema.safeParse({
      ...VALID_AVAILABILITY,
      slots: [
        {
          startAt: "2026-05-15T16:00:00.000Z",
          endAt: "2026-05-15T15:00:00.000Z",
          localStart: "10:00",
          localEnd: "09:00",
        },
      ],
    });
    expect(earlierResult.success).toBe(false);
  });

  it("rejects invalid localStart format and invalid calendar date", () => {
    expect(
      availabilityResponseSchema.safeParse({
        ...VALID_AVAILABILITY,
        slots: [
          {
            startAt: "2026-05-15T15:00:00.000Z",
            endAt: "2026-05-15T16:00:00.000Z",
            localStart: "9:00",
            localEnd: "10:00",
          },
        ],
      }).success,
    ).toBe(false);

    expect(
      availabilityResponseSchema.safeParse({
        ...VALID_AVAILABILITY,
        slots: [
          {
            startAt: "2026-05-15T15:00:00.000Z",
            endAt: "2026-05-15T16:00:00.000Z",
            localStart: "25:00",
            localEnd: "10:00",
          },
        ],
      }).success,
    ).toBe(false);

    expect(
      availabilityResponseSchema.safeParse({
        ...VALID_AVAILABILITY,
        date: "2026-02-30",
      }).success,
    ).toBe(false);
  });

  it("supports optional group capacity fields in availableSlotSchema while remaining backward-compatible", () => {
    const groupSlot = availableSlotSchema.safeParse({
      startAt: "2026-05-15T15:00:00.000Z",
      endAt: "2026-05-15T16:00:00.000Z",
      localStart: "09:00",
      localEnd: "10:00",
      remainingSpots: 6,
      capacity: 10,
    });
    expect(groupSlot.success).toBe(true);

    const invalidGroupSlot = availableSlotSchema.safeParse({
      startAt: "2026-05-15T15:00:00.000Z",
      endAt: "2026-05-15T16:00:00.000Z",
      localStart: "09:00",
      localEnd: "10:00",
      remainingSpots: 0,
      capacity: 10,
    });
    expect(invalidGroupSlot.success).toBe(false);
  });
});

describe("workingScheduleSchema & scheduleBlockSchema", () => {
  it("validates workingScheduleSchema dayOfWeek bounds and startTime < endTime", () => {
    expect(
      workingScheduleSchema.safeParse({
        resourceId: null,
        dayOfWeek: 1,
        startTime: "09:00",
        endTime: "13:00",
        isActive: true,
      }).success,
    ).toBe(true);

    expect(
      workingScheduleSchema.safeParse({
        id: "11111111-1111-4111-8111-111111111111",
        resourceId: "22222222-2222-4222-8222-222222222222",
        dayOfWeek: 7,
        startTime: "09:00",
        endTime: "13:00",
        isActive: true,
      }).success,
    ).toBe(false);

    expect(
      workingScheduleSchema.safeParse({
        dayOfWeek: 3,
        startTime: "15:00",
        endTime: "15:00",
        isActive: true,
      }).success,
    ).toBe(false);
  });

  it("validates scheduleBlockSchema ISO timestamps and endAt > startAt", () => {
    expect(
      scheduleBlockSchema.safeParse({
        resourceId: null,
        startAt: "2026-05-15T18:00:00.000Z",
        endAt: "2026-05-15T19:00:00.000Z",
        reason: "Mantenimiento preventivo de sala",
      }).success,
    ).toBe(true);

    expect(
      scheduleBlockSchema.safeParse({
        startAt: "2026-05-15T19:00:00.000Z",
        endAt: "2026-05-15T18:00:00.000Z",
        reason: null,
      }).success,
    ).toBe(false);
  });
});
