import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_PENDING_EXPIRATION_MINUTES,
  DomainError,
  InvalidTimeSlotError,
  buildWaMeFallbackUrl,
  computePendingBookingExpiresAt,
  parseWhatsAppReplyAction,
} from "./index";
import { verifyWhatsAppSignature } from "./whatsapp-server";

describe("verifyWhatsAppSignature", () => {
  const secret = "synthetic_meta_app_secret_demo_001";
  const rawBody = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [{ id: "100000000000001", changes: [] }],
  });

  function sign(body: string | Buffer, key: string): string {
    return `sha256=${createHmac("sha256", key).update(body).digest("hex")}`;
  }

  it("accepts a valid HMAC-SHA256 signature for both string and Buffer payloads", () => {
    const validHeader = sign(rawBody, secret);
    expect(verifyWhatsAppSignature(rawBody, validHeader, secret)).toBe(true);
    expect(
      verifyWhatsAppSignature(
        Buffer.from(rawBody, "utf8"),
        validHeader.toUpperCase().replace(/^SHA256=/, "sha256="),
        secret,
      ),
    ).toBe(true);
  });

  it("rejects tampered payloads, wrong secret, missing prefix, malformed hex, or empty inputs", () => {
    const validHeader = sign(rawBody, secret);

    expect(
      verifyWhatsAppSignature(`${rawBody} `, validHeader, secret),
    ).toBe(false);
    expect(
      verifyWhatsAppSignature(rawBody, validHeader, "different_secret"),
    ).toBe(false);
    expect(verifyWhatsAppSignature(rawBody, validHeader, "")).toBe(false);
    expect(verifyWhatsAppSignature(rawBody, validHeader, "   ")).toBe(false);
    expect(verifyWhatsAppSignature(rawBody, null, secret)).toBe(false);
    expect(verifyWhatsAppSignature(rawBody, undefined, secret)).toBe(false);
    expect(verifyWhatsAppSignature(rawBody, "", secret)).toBe(false);
    expect(
      verifyWhatsAppSignature(rawBody, validHeader.slice("sha256=".length), secret),
    ).toBe(false);
    expect(
      verifyWhatsAppSignature(
        rawBody,
        validHeader.replace(/^sha256=/, "SHA256="),
        secret,
      ),
    ).toBe(false);
    expect(
      verifyWhatsAppSignature(rawBody, "sha256=abcd", secret),
    ).toBe(false);
    expect(
      verifyWhatsAppSignature(rawBody, `sha256=${"z".repeat(64)}`, secret),
    ).toBe(false);
  });
});

describe("buildWaMeFallbackUrl", () => {
  it("strips non-digits from synthetic E.164 phone and encodes message body", () => {
    const url = buildWaMeFallbackUrl(
      "+52 55 0000 0101",
      "Hola, confirmo mi cita a las 10:00.",
    );
    expect(url).toBe(
      "https://wa.me/525500000101?text=Hola%2C%20confirmo%20mi%20cita%20a%20las%2010%3A00.",
    );
  });

  it("throws DomainError when phone contains no digits", () => {
    expect(() => buildWaMeFallbackUrl("", "CONFIRMAR")).toThrow(DomainError);
    expect(() => buildWaMeFallbackUrl("+---", "CONFIRMAR")).toThrow(DomainError);
  });
});

describe("parseWhatsAppReplyAction", () => {
  it("maps confirmation keywords and accents to confirm", () => {
    expect(parseWhatsAppReplyAction("CONFIRMAR")).toBe("confirm");
    expect(parseWhatsAppReplyAction("  confirmo ")).toBe("confirm");
    expect(parseWhatsAppReplyAction("Sí")).toBe("confirm");
    expect(parseWhatsAppReplyAction("SÍ")).toBe("confirm");
    expect(parseWhatsAppReplyAction("si")).toBe("confirm");
    expect(parseWhatsAppReplyAction("1")).toBe("confirm");
  });

  it("maps cancellation keywords to cancel", () => {
    expect(parseWhatsAppReplyAction("CANCELAR")).toBe("cancel");
    expect(parseWhatsAppReplyAction("  cancelo  ")).toBe("cancel");
    expect(parseWhatsAppReplyAction("NO")).toBe("cancel");
    expect(parseWhatsAppReplyAction("no")).toBe("cancel");
    expect(parseWhatsAppReplyAction("2")).toBe("cancel");
  });

  it("returns unknown for unrecognized text or empty replies", () => {
    expect(parseWhatsAppReplyAction("")).toBe("unknown");
    expect(parseWhatsAppReplyAction("   ")).toBe("unknown");
    expect(parseWhatsAppReplyAction("Quiero cambiar de día")).toBe("unknown");
    expect(parseWhatsAppReplyAction("12")).toBe("unknown");
  });
});

describe("computePendingBookingExpiresAt", () => {
  it("returns createdAt + 30 minutes by default when slotStart is further away", () => {
    expect(DEFAULT_PENDING_EXPIRATION_MINUTES).toBe(30);
    const createdAt = new Date("2026-05-15T14:00:00.000Z");
    const slotStart = new Date("2026-05-15T18:00:00.000Z");

    expect(
      computePendingBookingExpiresAt(createdAt, slotStart).toISOString(),
    ).toBe("2026-05-15T14:30:00.000Z");
  });

  it("caps expiration at slotStart when slot begins sooner than TTL window", () => {
    const createdAt = new Date("2026-05-15T14:00:00.000Z");
    const slotStart = new Date("2026-05-15T14:12:00.000Z");

    expect(
      computePendingBookingExpiresAt(createdAt, slotStart, 30).toISOString(),
    ).toBe("2026-05-15T14:12:00.000Z");
  });

  it("never returns an instant earlier than createdAt", () => {
    const createdAt = new Date("2026-05-15T14:10:00.000Z");
    const pastSlotStart = new Date("2026-05-15T14:00:00.000Z");

    expect(
      computePendingBookingExpiresAt(createdAt, pastSlotStart).toISOString(),
    ).toBe("2026-05-15T14:10:00.000Z");
  });

  it("throws InvalidTimeSlotError for invalid dates or non-positive minutes", () => {
    const valid = new Date("2026-05-15T14:00:00.000Z");
    expect(() =>
      computePendingBookingExpiresAt(new Date("bad"), valid),
    ).toThrow(InvalidTimeSlotError);
    expect(() => computePendingBookingExpiresAt(valid, valid, 0)).toThrow(
      InvalidTimeSlotError,
    );
  });
});
