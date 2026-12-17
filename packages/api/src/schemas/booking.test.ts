import { describe, expect, it } from "vitest";
import { availabilityQuerySchema, createBookingInputSchema } from "./booking";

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
