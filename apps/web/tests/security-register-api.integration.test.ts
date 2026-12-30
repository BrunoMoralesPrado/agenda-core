import { randomUUID } from "node:crypto";
import { access } from "node:fs/promises";
import path from "node:path";
import {
  adminBookingItemSchema,
  adminBookingsSummaryResponseSchema,
  adminSessionResponseSchema,
  apiErrorResponseSchema,
  type AvailabilityEvent
} from "@agenda-core/api";
import { localDateTimeToUtc } from "@agenda-core/core";
import { hashIpAddress } from "@agenda-core/core/auth-server";
import {
  createDbClient,
  loadRootEnvIfNeeded,
  requireDatabaseMigrationUrl,
  resources,
  services,
  withTenant,
  type DbConnection
} from "@agenda-core/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as postAdminLogin } from "../src/app/api/admin/auth/login/route";
import { POST as postAdminLogoutAll } from "../src/app/api/admin/auth/logout-all/route";
import { GET as getAdminMe } from "../src/app/api/admin/auth/me/route";
import { POST as postAdminRegister } from "../src/app/api/admin/auth/register/route";
import { PATCH as patchAdminAppearance } from "../src/app/api/admin/tenants/[slug]/appearance/route";
import { POST as postAdminBooking } from "../src/app/api/admin/tenants/[slug]/bookings/route";
import { GET as getAdminBookingsSummary } from "../src/app/api/admin/tenants/[slug]/bookings/summary/route";
import manifest from "../src/app/manifest";
import { ADMIN_SESSION_COOKIE_NAME } from "../src/lib/admin-auth";
import { subscribeAvailabilityEvents } from "../src/lib/availability-events";
import { closeWebDb } from "../src/lib/db";
import { resolveRateLimitSalt } from "../src/lib/rate-limit";

loadRootEnvIfNeeded();
process.env.DB_POOL_MAX = "5";

const TEST_TIMEZONE = "America/Mexico_City";
const TEST_PASSWORD = "DemoRegisterPass2026!";

function tenantContext(slug: string) {
  return { params: Promise.resolve({ slug }) };
}

function extractCookiePair(setCookieHeader: string | null): string {
  if (!setCookieHeader) {
    throw new Error("Expected Set-Cookie header");
  }
  const firstSegment = setCookieHeader.split(";")[0]?.trim() ?? "";
  if (!firstSegment.startsWith(`${ADMIN_SESSION_COOKIE_NAME}=`)) {
    throw new Error(`Unexpected Set-Cookie header: ${setCookieHeader}`);
  }
  return firstSegment;
}

function buildJsonRequest(
  reqPath: string,
  method: "GET" | "POST" | "PATCH",
  options: {
    cookie?: string;
    body?: unknown;
    ip?: string;
  } = {}
): Request {
  const headers = new Headers();
  if (options.cookie) {
    headers.set("Cookie", options.cookie);
  }
  if (options.ip) {
    headers.set("x-forwarded-for", options.ip);
  }
  if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  return new Request(`http://localhost:3000${reqPath}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
}

describe("Security, Register, Manual Bookings, Summary, Appearance, Logout-All & Manifest integration", () => {
  let adminConn: DbConnection;
  const createdTenantIds: string[] = [];
  const usedSyntheticIps: string[] = [];

  const uniqueSuffix = randomUUID().slice(0, 8);
  const registerIp = `198.51.100.${(Math.floor(Math.random() * 200) + 10).toString()}`;
  const loginRateLimitIp = `203.0.113.${(Math.floor(Math.random() * 200) + 10).toString()}`;
  const primarySlug = `qa-reg-${uniqueSuffix}`;
  const primaryEmail = `owner-${uniqueSuffix}@qa-reg.example`;

  let primaryTenantId = "";
  let primaryCookie = "";
  let primaryResourceId = "";
  let primaryServiceId = "";

  beforeAll(async () => {
    adminConn = createDbClient(requireDatabaseMigrationUrl(), { max: 5 });
    usedSyntheticIps.push(registerIp, loginRateLimitIp);
  });

  afterAll(async () => {
    try {
      // Clean up synthetic tenants (cascades users, sessions, legal_consents, bookings, services, resources)
      for (const tenantId of createdTenantIds) {
        await adminConn.pool.query("DELETE FROM tenants WHERE id = $1", [
          tenantId
        ]);
      }

      // Clean up synthetic rate-limit buckets
      const salt = resolveRateLimitSalt();
      for (const ip of usedSyntheticIps) {
        const ipHash = hashIpAddress(ip, salt);
        await adminConn.pool.query(
          "DELETE FROM rate_limit_buckets WHERE bucket_key LIKE $1",
          [`%:${ipHash}%`]
        );
      }
    } finally {
      await closeWebDb();
      await adminConn.pool.end();
    }
  });

  it("POST /api/admin/auth/register returns 400 without acceptTerms/acceptPrivacy, 201 with Set-Cookie + legal_consents, and 409 SLUG_TAKEN on duplicate slug", async () => {
    // 1) Missing acceptTerms / acceptPrivacy -> 400
    const missingConsentRes = await postAdminRegister(
      buildJsonRequest("/api/admin/auth/register", "POST", {
        ip: registerIp,
        body: {
          businessName: "Estudio QA Registro",
          slug: primarySlug,
          niche: "fitness",
          timezone: TEST_TIMEZONE,
          displayName: "Ana Registro Demo",
          email: primaryEmail,
          password: TEST_PASSWORD,
          acceptTerms: false,
          acceptPrivacy: true
        }
      })
    );
    expect(missingConsentRes.status).toBe(400);
    const missingConsentErr = apiErrorResponseSchema.parse(
      await missingConsentRes.json()
    );
    expect(missingConsentErr.code).toBe("VALIDATION_ERROR");

    // 2) Valid registration -> 201 + Set-Cookie + legal_consents persisted
    const validRes = await postAdminRegister(
      buildJsonRequest("/api/admin/auth/register", "POST", {
        ip: registerIp,
        body: {
          businessName: "Estudio QA Registro",
          slug: primarySlug,
          niche: "fitness",
          timezone: TEST_TIMEZONE,
          displayName: "Ana Registro Demo",
          email: primaryEmail,
          password: TEST_PASSWORD,
          acceptTerms: true,
          acceptPrivacy: true
        }
      })
    );
    expect(validRes.status).toBe(201);
    primaryCookie = extractCookiePair(validRes.headers.get("Set-Cookie"));
    const sessionPayload = adminSessionResponseSchema.parse(
      await validRes.json()
    );
    expect(sessionPayload.tenant.slug).toBe(primarySlug);
    expect(sessionPayload.user.email).toBe(primaryEmail);

    primaryTenantId = sessionPayload.tenant.id;
    createdTenantIds.push(primaryTenantId);

    // Verify legal_consents row persisted in DB
    const consentResult = await adminConn.pool.query<{ count: string }>(
      "SELECT count(*)::text AS count FROM legal_consents WHERE tenant_id = $1",
      [primaryTenantId]
    );
    expect(Number(consentResult.rows[0]?.count ?? "0")).toBeGreaterThanOrEqual(
      1
    );

    // 3) Duplicate slug -> 409 SLUG_TAKEN
    const dupRes = await postAdminRegister(
      buildJsonRequest("/api/admin/auth/register", "POST", {
        ip: registerIp,
        body: {
          businessName: "Otro Estudio QA",
          slug: primarySlug,
          niche: "fitness",
          timezone: TEST_TIMEZONE,
          displayName: "Carlos Duplicado Demo",
          email: `dup-${uniqueSuffix}@qa-reg.example`,
          password: TEST_PASSWORD,
          acceptTerms: true,
          acceptPrivacy: true
        }
      })
    );
    expect(dupRes.status).toBe(409);
    const dupErr = apiErrorResponseSchema.parse(await dupRes.json());
    expect(dupErr.code).toBe("SLUG_TAKEN");
  });

  it("POST /api/admin/tenants/[slug]/bookings creates manual booking (201), emits SSE slot_occupied, and rejects overlap with 409", async () => {
    expect(primaryTenantId).not.toBe("");

    // Seed a resource and service for the registered tenant
    await withTenant(adminConn.db, primaryTenantId, async (tx) => {
      const [res] = await tx
        .insert(resources)
        .values({
          tenantId: primaryTenantId,
          name: "Coach QA Demo",
          kind: "specialist",
          isActive: true
        })
        .returning({ id: resources.id });
      const [svc] = await tx
        .insert(services)
        .values({
          tenantId: primaryTenantId,
          name: "Sesión QA Manual",
          durationMinutes: 60,
          priceCents: 40000,
          mode: "one_to_one",
          capacity: 1
        })
        .returning({ id: services.id });
      primaryResourceId = res!.id;
      primaryServiceId = svc!.id;
    });

    const receivedEvents: AvailabilityEvent[] = [];
    const unsubscribe = subscribeAvailabilityEvents(primarySlug, (event) => {
      receivedEvents.push(event);
    });

    const startUtc = localDateTimeToUtc("2026-08-10", "10:00", TEST_TIMEZONE);
    const endUtc = localDateTimeToUtc("2026-08-10", "11:00", TEST_TIMEZONE);

    try {
      // 1) Create manual booking -> 201
      const createRes = await postAdminBooking(
        buildJsonRequest(`/api/admin/tenants/${primarySlug}/bookings`, "POST", {
          cookie: primaryCookie,
          body: {
            resourceId: primaryResourceId,
            serviceId: primaryServiceId,
            startAt: startUtc.toISOString(),
            endAt: endUtc.toISOString(),
            customerName: "Cliente Manual QA",
            customerPhone: "+525500008801",
            generalNote: "Nota sintética QA",
            status: "confirmed"
          }
        }),
        tenantContext(primarySlug)
      );
      expect(createRes.status).toBe(201);
      const created = adminBookingItemSchema.parse(await createRes.json());
      expect(created.customerName).toBe("Cliente Manual QA");
      expect(created.status).toBe("confirmed");

      // Verify SSE slot_occupied event was emitted
      expect(
        receivedEvents.some(
          (ev) =>
            ev.type === "slot_occupied" &&
            ev.resourceId === primaryResourceId &&
            ev.startAt === startUtc.toISOString()
        )
      ).toBe(true);

      // 2) Overlapping booking -> 409
      const overlapRes = await postAdminBooking(
        buildJsonRequest(`/api/admin/tenants/${primarySlug}/bookings`, "POST", {
          cookie: primaryCookie,
          body: {
            resourceId: primaryResourceId,
            serviceId: primaryServiceId,
            startAt: startUtc.toISOString(),
            endAt: endUtc.toISOString(),
            customerName: "Cliente Traslape QA",
            customerPhone: "+525500008802",
            status: "confirmed"
          }
        }),
        tenantContext(primarySlug)
      );
      expect(overlapRes.status).toBe(409);
      const overlapErr = apiErrorResponseSchema.parse(await overlapRes.json());
      expect(overlapErr.code).toBe("BOOKING_CONFLICT");
    } finally {
      unsubscribe();
    }
  });

  it("GET /api/admin/tenants/[slug]/bookings/summary?year=2026 and PATCH /appearance work with active session", async () => {
    const summaryRes = await getAdminBookingsSummary(
      buildJsonRequest(
        `/api/admin/tenants/${primarySlug}/bookings/summary?year=2026`,
        "GET",
        { cookie: primaryCookie }
      ),
      tenantContext(primarySlug)
    );
    expect(summaryRes.status).toBe(200);
    const summary = adminBookingsSummaryResponseSchema.parse(
      await summaryRes.json()
    );
    expect(summary.year).toBe(2026);
    expect(summary.days.some((d) => d.date === "2026-08-10" && d.totalCount >= 1)).toBe(
      true
    );

    const appearanceRes = await patchAdminAppearance(
      buildJsonRequest(`/api/admin/tenants/${primarySlug}/appearance`, "PATCH", {
        cookie: primaryCookie,
        body: {
          themeId: "niebla-pizarra",
          colorMode: "dark"
        }
      }),
      tenantContext(primarySlug)
    );
    expect(appearanceRes.status).toBe(200);
    const appearanceBody = (await appearanceRes.json()) as {
      themeId: string;
      colorMode: string;
    };
    expect(appearanceBody.themeId).toBe("niebla-pizarra");
    expect(appearanceBody.colorMode).toBe("dark");
  });

  it("POST /api/admin/auth/logout-all revokes all sessions for the user", async () => {
    // Create a second session via login
    const secondLoginRes = await postAdminLogin(
      buildJsonRequest("/api/admin/auth/login", "POST", {
        ip: registerIp,
        body: {
          tenantSlug: primarySlug,
          email: primaryEmail,
          password: TEST_PASSWORD
        }
      })
    );
    expect(secondLoginRes.status).toBe(200);
    const secondCookie = extractCookiePair(
      secondLoginRes.headers.get("Set-Cookie")
    );

    // Call logout-all with primary cookie
    const logoutAllRes = await postAdminLogoutAll(
      buildJsonRequest("/api/admin/auth/logout-all", "POST", {
        cookie: primaryCookie
      })
    );
    expect(logoutAllRes.status).toBe(200);
    const logoutAllBody = (await logoutAllRes.json()) as {
      ok: boolean;
      revokedSessions: number;
    };
    expect(logoutAllBody.ok).toBe(true);
    expect(logoutAllBody.revokedSessions).toBeGreaterThanOrEqual(2);

    // Both primary and secondary cookies are now rejected by /api/admin/auth/me
    const mePrimary = await getAdminMe(
      buildJsonRequest("/api/admin/auth/me", "GET", { cookie: primaryCookie })
    );
    expect(mePrimary.status).toBe(401);

    const meSecond = await getAdminMe(
      buildJsonRequest("/api/admin/auth/me", "GET", { cookie: secondCookie })
    );
    expect(meSecond.status).toBe(401);
  });

  it("POST /api/admin/auth/login returns 429 + Retry-After header when rate limit is exceeded for an isolated synthetic IP", async () => {
    const rateLimitEmail = `rl-${uniqueSuffix}@qa-reg.example`;
    let got429 = false;
    let retryAfterHeader: string | null = null;

    // Default RATE_LIMIT_LOGIN_MAX is 10; 11th request must hit 429
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const res = await postAdminLogin(
        buildJsonRequest("/api/admin/auth/login", "POST", {
          ip: loginRateLimitIp,
          body: {
            tenantSlug: primarySlug,
            email: rateLimitEmail,
            password: "WrongPassword123!"
          }
        })
      );

      if (res.status === 429) {
        got429 = true;
        retryAfterHeader = res.headers.get("Retry-After");
        const errBody = apiErrorResponseSchema.parse(await res.json());
        expect(errBody.code).toBe("RATE_LIMIT_EXCEEDED");
        break;
      }
    }

    expect(got429).toBe(true);
    expect(retryAfterHeader).not.toBeNull();
    expect(Number(retryAfterHeader)).toBeGreaterThan(0);
  });

  it("manifest() exposes display: 'standalone' and valid existing PNG icon files", async () => {
    const data = manifest();
    expect(data.display).toBe("standalone");
    expect(Array.isArray(data.icons)).toBe(true);
    expect(data.icons?.length).toBeGreaterThanOrEqual(3);

    for (const icon of data.icons ?? []) {
      expect(icon.type).toBe("image/png");
      expect(icon.src.startsWith("/icons/")).toBe(true);
      const diskPath = path.join(process.cwd(), "public", icon.src.replace(/^\//, ""));
      await expect(access(diskPath)).resolves.toBeUndefined();
    }
  });
});
