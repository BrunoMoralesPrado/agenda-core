import { createHmac, timingSafeEqual } from "node:crypto";

const SHA256_SIGNATURE_PREFIX = "sha256=";
const SHA256_HEX_PATTERN = /^[0-9a-fA-F]{64}$/;
const SHA256_DIGEST_BYTES = 32;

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
