import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { DomainError } from "./errors";

export const SCRYPT_PARAMS = {
  N: 16384,
  r: 8,
  p: 1,
  keylen: 64,
} as const;

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const SALT_BYTES = 16;
const SESSION_TOKEN_BYTES = 32;

const MAX_SCRYPT_N = 65536;
const MAX_SCRYPT_R = 16;
const MAX_SCRYPT_P = 4;
const MAX_SCRYPT_MEMORY_BYTES = 128 * 1024 * 1024;
const SCRYPT_MAXMEM_OPTION = MAX_SCRYPT_MEMORY_BYTES + 2 * 1024 * 1024;

const POSITIVE_INT_PATTERN = /^[1-9]\d*$/;
const HEX_PATTERN = /^[0-9a-fA-F]+$/;

const DUMMY_SALT = randomBytes(SALT_BYTES);
const DUMMY_DERIVED_KEY = randomBytes(SCRYPT_PARAMS.keylen);

/**
 * Hashes a plain-text password using Node's `scryptSync` with a random 16-byte salt.
 * Format: `scrypt$16384$8$1$<saltHex>$<derivedHex>`
 */
export function hashPassword(plainPassword: string): string {
  if (
    typeof plainPassword !== "string" ||
    plainPassword.length < MIN_PASSWORD_LENGTH ||
    plainPassword.length > MAX_PASSWORD_LENGTH
  ) {
    throw new DomainError(
      "La contraseña debe tener entre 8 y 128 caracteres.",
      "INVALID_PASSWORD_LENGTH",
      400,
    );
  }

  const salt = randomBytes(SALT_BYTES);
  const derivedKey = scryptSync(plainPassword, salt, SCRYPT_PARAMS.keylen, {
    N: SCRYPT_PARAMS.N,
    r: SCRYPT_PARAMS.r,
    p: SCRYPT_PARAMS.p,
    maxmem: SCRYPT_MAXMEM_OPTION,
  });

  return `scrypt$${SCRYPT_PARAMS.N}$${SCRYPT_PARAMS.r}$${SCRYPT_PARAMS.p}$${salt.toString("hex")}$${derivedKey.toString("hex")}`;
}

/**
 * Verifies a plain-text password against a stored `scrypt$<N>$<r>$<p>$<saltHex>$<derivedHex>` hash
 * in constant time. Never throws on malformed input or out-of-range parameters.
 */
export function verifyPassword(
  plainPassword: string,
  storedHash: string,
): boolean {
  if (
    typeof plainPassword !== "string" ||
    typeof storedHash !== "string" ||
    plainPassword.length === 0 ||
    plainPassword.length > MAX_PASSWORD_LENGTH
  ) {
    return false;
  }

  const parts = storedHash.split("$");
  if (parts.length !== 6) {
    return false;
  }

  const [scheme, nRaw, rRaw, pRaw, saltHex, derivedHex] = parts;
  if (
    scheme !== "scrypt" ||
    !nRaw ||
    !rRaw ||
    !pRaw ||
    !saltHex ||
    !derivedHex
  ) {
    return false;
  }

  if (
    !POSITIVE_INT_PATTERN.test(nRaw) ||
    !POSITIVE_INT_PATTERN.test(rRaw) ||
    !POSITIVE_INT_PATTERN.test(pRaw)
  ) {
    return false;
  }

  const N = Number(nRaw);
  const r = Number(rRaw);
  const p = Number(pRaw);

  if (
    !Number.isSafeInteger(N) ||
    !Number.isSafeInteger(r) ||
    !Number.isSafeInteger(p)
  ) {
    return false;
  }

  // N must be a power of 2 greater than 1 and bounded to prevent CPU/memory DoS.
  if (N < 2 || N > MAX_SCRYPT_N || (N & (N - 1)) !== 0) {
    return false;
  }

  if (r < 1 || r > MAX_SCRYPT_R || p < 1 || p > MAX_SCRYPT_P) {
    return false;
  }

  if (
    128 * N * r > MAX_SCRYPT_MEMORY_BYTES ||
    128 * p * r > MAX_SCRYPT_MEMORY_BYTES
  ) {
    return false;
  }

  if (
    saltHex.length < 16 ||
    saltHex.length > 128 ||
    saltHex.length % 2 !== 0 ||
    !HEX_PATTERN.test(saltHex)
  ) {
    return false;
  }

  if (
    derivedHex.length < 32 ||
    derivedHex.length > 256 ||
    derivedHex.length % 2 !== 0 ||
    !HEX_PATTERN.test(derivedHex)
  ) {
    return false;
  }

  const salt = Buffer.from(saltHex, "hex");
  const expectedKey = Buffer.from(derivedHex, "hex");

  if (
    salt.byteLength !== saltHex.length / 2 ||
    expectedKey.byteLength !== derivedHex.length / 2
  ) {
    return false;
  }

  try {
    const derivedKey = scryptSync(plainPassword, salt, expectedKey.byteLength, {
      N,
      r,
      p,
      maxmem: SCRYPT_MAXMEM_OPTION,
    });

    if (derivedKey.byteLength !== expectedKey.byteLength) {
      return false;
    }

    return timingSafeEqual(derivedKey, expectedKey);
  } catch {
    return false;
  }
}

/**
 * Performs an equivalent-cost `scryptSync` derivation and constant-time comparison
 * to equalize response timing when a tenant or user email does not exist.
 */
export function verifyDummyPassword(plainPassword: string): void {
  const candidate =
    typeof plainPassword === "string"
      ? plainPassword.slice(0, MAX_PASSWORD_LENGTH)
      : "";

  const derivedKey = scryptSync(candidate, DUMMY_SALT, SCRYPT_PARAMS.keylen, {
    N: SCRYPT_PARAMS.N,
    r: SCRYPT_PARAMS.r,
    p: SCRYPT_PARAMS.p,
    maxmem: SCRYPT_MAXMEM_OPTION,
  });

  timingSafeEqual(derivedKey, DUMMY_DERIVED_KEY);
}

/**
 * Generates a cryptographically random 32-byte (64-hex-character) opaque session token.
 */
export function generateSessionToken(): string {
  return randomBytes(SESSION_TOKEN_BYTES).toString("hex");
}

/**
 * Computes the deterministic SHA-256 hex digest of a raw session token for storage/lookup.
 */
export function hashSessionToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

const STRONG_PASSWORD_MIN_LENGTH = 10;
const PASSWORD_LETTER_PATTERN = /\p{L}/u;
const PASSWORD_DIGIT_PATTERN = /\d/;

/**
 * Validates user-supplied password complexity for self-service registration and resets.
 * Enforces 10..128 characters, at least one Unicode letter, and at least one ASCII digit.
 */
export function validatePasswordStrength(password: string): {
  valid: boolean;
  message?: string;
} {
  if (typeof password !== "string" || password.length < STRONG_PASSWORD_MIN_LENGTH) {
    return {
      valid: false,
      message: "La contraseña debe tener al menos 10 caracteres.",
    };
  }

  if (password.length > MAX_PASSWORD_LENGTH) {
    return {
      valid: false,
      message: "La contraseña no puede superar 128 caracteres.",
    };
  }

  if (
    !PASSWORD_LETTER_PATTERN.test(password) ||
    !PASSWORD_DIGIT_PATTERN.test(password)
  ) {
    return {
      valid: false,
      message: "La contraseña debe incluir al menos una letra y un número.",
    };
  }

  return { valid: true };
}

/**
 * Hashes a client IP address with an application salt using SHA-256 (`salt + ":" + ip.trim().toLowerCase()`)
 * for rate limiting and legal consent evidence without persisting raw IP addresses.
 */
export function hashIpAddress(ip: string, salt: string): string {
  const normalizedIp = ip.trim().toLowerCase();
  return createHash("sha256")
    .update(`${salt}:${normalizedIp}`, "utf8")
    .digest("hex");
}
