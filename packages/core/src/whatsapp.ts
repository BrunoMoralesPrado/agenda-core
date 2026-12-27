import { createHmac, timingSafeEqual } from "node:crypto";
import { DomainError, InvalidTimeSlotError } from "./errors";
import type { WhatsAppReplyAction } from "./types";

const SHA256_SIGNATURE_PREFIX = "sha256=";
const SHA256_HEX_PATTERN = /^[0-9a-fA-F]{64}$/;
const SHA256_DIGEST_BYTES = 32;
const MS_PER_MINUTE = 60_000;

const CONFIRM_REPLY_TOKENS = new Set(["CONFIRMAR", "CONFIRMO", "SI", "1"]);
const CANCEL_REPLY_TOKENS = new Set(["CANCELAR", "CANCELO", "NO", "2"]);

export const DEFAULT_PENDING_EXPIRATION_MINUTES = 30;

/**
 * Verifies Meta's `X-Hub-Signature-256` (`sha256=<64-hex>`) webhook header
 * against the raw HTTP payload using constant-time HMAC-SHA256 comparison.
 */
export function verifyWhatsAppSignature(
  rawBody: string | Buffer,
  signatureHeader: string | null | undefined,
  appSecret: string,
): boolean {
  if (typeof appSecret !== "string" || appSecret.trim().length === 0) {
    return false;
  }

  if (
    typeof signatureHeader !== "string" ||
    !signatureHeader.startsWith(SHA256_SIGNATURE_PREFIX)
  ) {
    return false;
  }

  const hexDigest = signatureHeader.slice(SHA256_SIGNATURE_PREFIX.length);
  if (!SHA256_HEX_PATTERN.test(hexDigest)) {
    return false;
  }

  const providedDigest = Buffer.from(hexDigest, "hex");
  const expectedDigest = createHmac("sha256", appSecret)
    .update(rawBody)
    .digest();

  if (
    providedDigest.byteLength !== SHA256_DIGEST_BYTES ||
    expectedDigest.byteLength !== SHA256_DIGEST_BYTES
  ) {
    return false;
  }

  return timingSafeEqual(providedDigest, expectedDigest);
}

/**
 * Builds a `https://wa.me/<digits>?text=<encoded>` click-to-chat fallback URL
 * from an E.164 phone number and message body.
 */
export function buildWaMeFallbackUrl(
  phoneE164: string,
  message: string,
): string {
  const digits = phoneE164.replace(/\D/g, "");
  if (digits.length === 0) {
    throw new DomainError(
      "El número telefónico debe contener dígitos válidos para generar el enlace de WhatsApp.",
      "INVALID_WHATSAPP_PHONE",
      400,
    );
  }

  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/**
 * Parses an inbound customer WhatsApp text/button reply into a normalized
 * booking intent (`"confirm" | "cancel" | "unknown"`).
 */
export function parseWhatsAppReplyAction(text: string): WhatsAppReplyAction {
  const normalized = text
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();

  if (CONFIRM_REPLY_TOKENS.has(normalized)) {
    return "confirm";
  }

  if (CANCEL_REPLY_TOKENS.has(normalized)) {
    return "cancel";
  }

  return "unknown";
}

/**
 * Computes the expiration instant for a newly created `pending` booking as
 * `min(createdAt + minutes, slotStart)`, clamped so it is never earlier than `createdAt`.
 */
export function computePendingBookingExpiresAt(
  createdAt: Date,
  slotStart: Date,
  minutes: number = DEFAULT_PENDING_EXPIRATION_MINUTES,
): Date {
  if (
    !(createdAt instanceof Date) ||
    Number.isNaN(createdAt.getTime()) ||
    !(slotStart instanceof Date) ||
    Number.isNaN(slotStart.getTime())
  ) {
    throw new InvalidTimeSlotError(
      "Las fechas para calcular la expiración de la reserva no son válidas.",
    );
  }

  if (typeof minutes !== "number" || !Number.isFinite(minutes) || minutes <= 0) {
    throw new InvalidTimeSlotError(
      "El tiempo de expiración debe ser un número mayor a 0 minutos.",
    );
  }

  const createdMs = createdAt.getTime();
  const ttlDeadlineMs = createdMs + minutes * MS_PER_MINUTE;
  const earliestDeadlineMs = Math.min(ttlDeadlineMs, slotStart.getTime());

  return new Date(Math.max(createdMs, earliestDeadlineMs));
}
