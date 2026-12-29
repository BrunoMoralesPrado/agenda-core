import {
  BookingConflictError,
  InvalidTimeSlotError,
  RateLimitExceededError,
  ResourceNotFoundError,
  TenantContextMissingError,
} from "@agenda-core/core";
import { describe, expect, it } from "vitest";
import { toApiError } from "./errors";
import { createBookingInputSchema } from "./schemas/booking";

describe("toApiError", () => {
  it("maps BookingConflictError to 409", () => {
    const result = toApiError(new BookingConflictError());
    expect(result.status).toBe(409);
    expect(result.body.code).toBe("BOOKING_CONFLICT");
    expect(result.body.message.length).toBeGreaterThan(0);
  });

  it("maps TenantContextMissingError to 403", () => {
    const result = toApiError(new TenantContextMissingError());
    expect(result.status).toBe(403);
    expect(result.body.code).toBe("TENANT_CONTEXT_MISSING");
  });

  it("maps InvalidTimeSlotError to 400", () => {
    const result = toApiError(new InvalidTimeSlotError("Horario inválido."));
    expect(result.status).toBe(400);
    expect(result.body.code).toBe("INVALID_TIME_SLOT");
    expect(result.body.message).toBe("Horario inválido.");
  });

  it("maps ResourceNotFoundError to 404", () => {
    const result = toApiError(new ResourceNotFoundError("Recurso no encontrado."));
    expect(result.status).toBe(404);
    expect(result.body.code).toBe("NOT_FOUND");
    expect(result.body.message).toBe("Recurso no encontrado.");
    expect(result.retryAfterSeconds).toBeUndefined();
  });

  it("maps RateLimitExceededError to 429 with retryAfterSeconds", () => {
    const result = toApiError(new RateLimitExceededError(90));
    expect(result.status).toBe(429);
    expect(result.retryAfterSeconds).toBe(90);
    expect(result.body).toEqual({
      code: "RATE_LIMIT_EXCEEDED",
      message:
        "Hiciste demasiados intentos seguidos. Espera un momento antes de volver a intentarlo.",
    });
  });

  it("maps ZodError to 400 with structured details", () => {
    const parsed = createBookingInputSchema.safeParse({
      resourceId: "bad-uuid",
    });
    expect(parsed.success).toBe(false);
    if (parsed.success) {
      return;
    }

    const result = toApiError(parsed.error);
    expect(result.status).toBe(400);
    expect(result.body.code).toBe("VALIDATION_ERROR");
    expect(Array.isArray(result.body.details)).toBe(true);
    expect((result.body.details as Array<unknown>).length).toBeGreaterThan(0);
  });

  it("maps unexpected errors to 500 with a safe Spanish message and no internal leaks", () => {
    const sensitiveMessage = "password=super-secret-db-token at pg.connect";
    const result = toApiError(new Error(sensitiveMessage));

    expect(result.status).toBe(500);
    expect(result.body.code).toBe("INTERNAL_ERROR");
    expect(result.body.message).not.toContain("super-secret-db-token");
    expect(result.body.message).not.toContain("pg.connect");
    expect(result.body.details).toBeUndefined();
  });
});
