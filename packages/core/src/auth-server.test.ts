import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import * as coreRoot from "./index";
import {
  ADMIN_USER_ROLES,
  DomainError,
  ForbiddenError,
  UnauthorizedError,
} from "./index";
import {
  SCRYPT_PARAMS,
  generateSessionToken,
  hashIpAddress,
  hashPassword,
  hashSessionToken,
  validatePasswordStrength,
  verifyDummyPassword,
  verifyPassword,
} from "./auth-server";

describe("admin auth roles and domain errors", () => {
  it("exposes owner and staff roles and HTTP 401/403 domain errors from isomorphic barrel", () => {
    expect(ADMIN_USER_ROLES).toEqual(["owner", "staff"]);

    const unauthorized = new UnauthorizedError();
    expect(unauthorized).toBeInstanceOf(DomainError);
    expect(unauthorized.code).toBe("UNAUTHORIZED");
    expect(unauthorized.httpStatus).toBe(401);
    expect(unauthorized.message).toBe(
      "Tu sesión no es válida o expiró. Inicia sesión de nuevo.",
    );

    const forbidden = new ForbiddenError();
    expect(forbidden).toBeInstanceOf(DomainError);
    expect(forbidden.code).toBe("FORBIDDEN");
    expect(forbidden.httpStatus).toBe(403);
    expect(forbidden.message).toBe(
      "No tienes permisos para acceder a este negocio.",
    );
  });

  it("keeps @agenda-core/core root barrel strictly isomorphic without auth-server exports", () => {
    expect("hashPassword" in coreRoot).toBe(false);
    expect("verifyPassword" in coreRoot).toBe(false);
    expect("verifyDummyPassword" in coreRoot).toBe(false);
    expect("generateSessionToken" in coreRoot).toBe(false);
    expect("hashSessionToken" in coreRoot).toBe(false);
    expect("validatePasswordStrength" in coreRoot).toBe(false);
    expect("hashIpAddress" in coreRoot).toBe(false);
    expect("verifyMetaWebhookSignature" in coreRoot).toBe(false);
  });
});

describe("hashPassword and verifyPassword", () => {
  const syntheticPassword = "SyntheticDemoPassword2026!";

  it("hashes with scrypt$16384$8$1 format and verifies matching vs wrong passwords", () => {
    expect(SCRYPT_PARAMS).toEqual({ N: 16384, r: 8, p: 1, keylen: 64 });

    const hashed = hashPassword(syntheticPassword);
    const segments = hashed.split("$");
    expect(segments).toHaveLength(6);
    expect(segments[0]).toBe("scrypt");
    expect(segments[1]).toBe("16384");
    expect(segments[2]).toBe("8");
    expect(segments[3]).toBe("1");
    expect(segments[4]).toMatch(/^[0-9a-f]{32}$/);
    expect(segments[5]).toMatch(/^[0-9a-f]{128}$/);

    expect(verifyPassword(syntheticPassword, hashed)).toBe(true);
    expect(verifyPassword("WrongSyntheticPassword2026!", hashed)).toBe(false);
    expect(verifyPassword("", hashed)).toBe(false);
    expect(verifyPassword("x".repeat(129), hashed)).toBe(false);
  });

  it("produces distinct random salts across calls for the same password", () => {
    const firstHash = hashPassword(syntheticPassword);
    const secondHash = hashPassword(syntheticPassword);

    expect(firstHash).not.toBe(secondHash);
    expect(verifyPassword(syntheticPassword, firstHash)).toBe(true);
    expect(verifyPassword(syntheticPassword, secondHash)).toBe(true);
  });

  it("enforces password length boundaries [8, 128] when hashing", () => {
    expect(() => hashPassword("1234567")).toThrow(DomainError);
    expect(() => hashPassword("a".repeat(129))).toThrow(DomainError);

    const minValid = "a".repeat(8);
    const maxValid = "b".repeat(128);
    expect(verifyPassword(minValid, hashPassword(minValid))).toBe(true);
    expect(verifyPassword(maxValid, hashPassword(maxValid))).toBe(true);
  });

  it("returns false without throwing on malformed, tampered, or out-of-bounds scrypt strings", () => {
    const validHash = hashPassword(syntheticPassword);
    const [, , , , validSalt, validDerived] = validHash.split("$");

    const malformedInputs = [
      "",
      "scrypt",
      `bcrypt$16384$8$1$${validSalt}$${validDerived}`,
      `scrypt$16384$8$1$${validSalt}`,
      `scrypt$16384$8$1$${validSalt}$${validDerived}$extra`,
      `scrypt$0$8$1$${validSalt}$${validDerived}`,
      `scrypt$-16384$8$1$${validSalt}$${validDerived}`,
      `scrypt$16385$8$1$${validSalt}$${validDerived}`, // not power of 2
      `scrypt$1048576$8$1$${validSalt}$${validDerived}`, // exceeds max N DoS cap
      `scrypt$16384$64$1$${validSalt}$${validDerived}`, // exceeds max r DoS cap
      `scrypt$16384$8$16$${validSalt}$${validDerived}`, // exceeds max p DoS cap
      `scrypt$16384$8$1$not_hex_salt_value_12345678901234$${validDerived}`,
      `scrypt$16384$8$1$abcd$${validDerived}`, // salt too short
      `scrypt$16384$8$1$${validSalt}$abc`, // odd length & too short derived key
      `scrypt$16384$8$1$${validSalt}$${"z".repeat(128)}`, // non-hex derived key
    ];

    for (const badHash of malformedInputs) {
      expect(verifyPassword(syntheticPassword, badHash)).toBe(false);
    }
  });
});

describe("verifyDummyPassword, generateSessionToken, and hashSessionToken", () => {
  it("executes verifyDummyPassword without throwing across normal, empty, and long inputs", () => {
    expect(() => verifyDummyPassword("SyntheticCandidate123!")).not.toThrow();
    expect(() => verifyDummyPassword("")).not.toThrow();
    expect(() => verifyDummyPassword("p".repeat(300))).not.toThrow();
  });

  it("generates unique 64-character hex session tokens", () => {
    const tokens = new Set<string>();
    for (let index = 0; index < 16; index += 1) {
      const token = generateSessionToken();
      expect(token).toMatch(/^[0-9a-f]{64}$/);
      tokens.add(token);
    }
    expect(tokens.size).toBe(16);
  });

  it("hashes session tokens deterministically using SHA-256", () => {
    const rawToken =
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const firstDigest = hashSessionToken(rawToken);
    const secondDigest = hashSessionToken(rawToken);
    const differentDigest = hashSessionToken(`${rawToken}00`);

    expect(firstDigest).toMatch(/^[0-9a-f]{64}$/);
    expect(firstDigest).toBe(secondDigest);
    expect(firstDigest).not.toBe(differentDigest);
  });
});

describe("validatePasswordStrength and hashIpAddress", () => {
  it("enforces 10..128 characters, at least one Unicode letter, and at least one digit", () => {
    expect(validatePasswordStrength("Agenda2026")).toEqual({ valid: true });
    expect(validatePasswordStrength("ContraseñaSegura9")).toEqual({
      valid: true,
    });
    expect(validatePasswordStrength(`${"a".repeat(127)}1`)).toEqual({
      valid: true,
    });

    const tooShort = validatePasswordStrength("Abcdefg12");
    expect(tooShort.valid).toBe(false);
    expect(tooShort.message).toBeTruthy();

    const tooLong = validatePasswordStrength(`${"a".repeat(128)}1`);
    expect(tooLong.valid).toBe(false);
    expect(tooLong.message).toBeTruthy();

    const missingDigit = validatePasswordStrength("SoloLetrasSeguras");
    expect(missingDigit.valid).toBe(false);
    expect(missingDigit.message).toBeTruthy();

    const missingLetter = validatePasswordStrength("1234567890!");
    expect(missingLetter.valid).toBe(false);
    expect(missingLetter.message).toBeTruthy();
  });

  it("hashes IPv4 and IPv6 addresses deterministically using salt + ':' + trimmed lowercase IP", () => {
    const salt = "synthetic-ip-salt-2026";
    const expectedIpv6 = createHash("sha256")
      .update(`${salt}:2001:db8::ff00:42:8329`, "utf8")
      .digest("hex");

    const digestA = hashIpAddress("  2001:DB8::FF00:42:8329  ", salt);
    const digestB = hashIpAddress("2001:db8::ff00:42:8329", salt);
    const digestOtherSalt = hashIpAddress("2001:db8::ff00:42:8329", "other-salt");

    expect(digestA).toBe(expectedIpv6);
    expect(digestA).toBe(digestB);
    expect(digestA).toMatch(/^[0-9a-f]{64}$/);
    expect(digestA).not.toBe(digestOtherSalt);
  });
});
