import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDbClient, type DbConnection } from "./client";
import { requireDatabaseMigrationUrl, requireDatabaseUrl } from "./env";
import { listTenantBookingsSummaryByYear } from "./repositories/admin";
import {
  createAdminSession,
  resolveAdminSessionByTokenHash
} from "./repositories/auth";
import { getPgErrorCode } from "./repositories/bookings";
import {
  consumeRateLimit,
  registerTenantAccount,
  revokeAllUserSessions
} from "./repositories/security";
import {
  bookings,
  groupSessions,
  legalConsents,
  rateLimitBuckets,
  resources,
  scheduleBlocks,
  services,
  tenants,
  tenantUsers,
  workingSchedules
} from "./schema";

async function expectPgErrorCode(
  promise: Promise<unknown>,
  expectedCode: string
): Promise<void> {
  let caught: unknown;
  try {
    await promise;
  } catch (error: unknown) {
    caught = error;
  }

  expect(caught).toBeDefined();
  expect(getPgErrorCode(caught)).toBe(expectedCode);
}

describe("Phase 5 security, registration, session revocation, and annual summary integration", () => {
  let appConn: DbConnection;
  let adminConn: DbConnection;

  const createdTenantIds: string[] = [];
  const createdBucketKeys: string[] = [];

  beforeAll(() => {
    appConn = createDbClient(requireDatabaseUrl(), { max: 5 });
    adminConn = createDbClient(requireDatabaseMigrationUrl(), { max: 5 });
  });

  afterAll(async () => {
    try {
      if (adminConn && createdBucketKeys.length > 0) {
        await adminConn.db
          .delete(rateLimitBuckets)
          .where(inArray(rateLimitBuckets.bucketKey, createdBucketKeys));
      }

      if (adminConn && createdTenantIds.length > 0) {
        await adminConn.db
          .delete(bookings)
          .where(inArray(bookings.tenantId, createdTenantIds));
        await adminConn.db
          .delete(groupSessions)
          .where(inArray(groupSessions.tenantId, createdTenantIds));
        await adminConn.db
          .delete(tenants)
          .where(inArray(tenants.id, createdTenantIds));
      }
    } finally {
      await Promise.all([appConn?.pool.end(), adminConn?.pool.end()]);
    }
  });

  it("consumeRateLimit allows hits up to maxHits, blocks on maxHits + 1 with retryAfterSeconds > 0, and isolates by scope/key", async () => {
    const suffix = randomUUID().slice(0, 8);
    const keyA = `auth-login:ip-a-${suffix}`;
    const keyB = `auth-login:ip-b-${suffix}`;
    const otherScopeKey = `public-booking:ip-a-${suffix}`;
    createdBucketKeys.push(keyA, keyB, otherScopeKey);

    const maxHits = 3;
    const windowSeconds = 60;

    const hit1 = await consumeRateLimit(appConn.db, {
      bucketKey: keyA,
      maxHits,
      windowSeconds
    });
    const hit2 = await consumeRateLimit(appConn.db, {
      bucketKey: keyA,
      maxHits,
      windowSeconds
    });
    const hit3 = await consumeRateLimit(appConn.db, {
      bucketKey: keyA,
      maxHits,
      windowSeconds
    });
    const hit4 = await consumeRateLimit(appConn.db, {
      bucketKey: keyA,
      maxHits,
      windowSeconds
    });

    expect(hit1).toEqual({
      allowed: true,
      remaining: 2,
      retryAfterSeconds: 0
    });
    expect(hit2).toEqual({
      allowed: true,
      remaining: 1,
      retryAfterSeconds: 0
    });
    expect(hit3).toEqual({
      allowed: true,
      remaining: 0,
      retryAfterSeconds: 0
    });
    expect(hit4.allowed).toBe(false);
    expect(hit4.remaining).toBe(0);
    expect(hit4.retryAfterSeconds).toBeGreaterThan(0);

    const isolatedByKey = await consumeRateLimit(appConn.db, {
      bucketKey: keyB,
      maxHits,
      windowSeconds
    });
    expect(isolatedByKey).toEqual({
      allowed: true,
      remaining: 2,
      retryAfterSeconds: 0
    });

    const isolatedByScope = await consumeRateLimit(appConn.db, {
      bucketKey: otherScopeKey,
      maxHits,
      windowSeconds
    });
    expect(isolatedByScope).toEqual({
      allowed: true,
      remaining: 2,
      retryAfterSeconds: 0
    });
  });

  it("registerTenantAccount atomically creates tenant, owner, resource, service, working schedules, and legal consent, and rejects duplicate slugs with 23505", async () => {
    const suffix = randomUUID().slice(0, 8);
    const slug = `synth-reg-${suffix}`;
    const email = `owner-${suffix}@reg.example`;

    const registered = await registerTenantAccount(appConn.db, {
      slug,
      businessName: `Synthetic Studio ${suffix}`,
      niche: "fitness",
      timezone: "America/Mexico_City",
      themeId: "lino-salvia",
      colorMode: "light",
      email,
      displayName: "Synthetic Owner",
      passwordHash: "scrypt$synthetic$reg-hash",
      legalVersion: "2026-04-v1",
      ipHash: `ip-hash-${suffix}`,
      userAgentPreview: "Vitest/SyntheticAgent"
    });
    createdTenantIds.push(registered.tenantId);

    const [createdTenant] = await adminConn.db
      .select()
      .from(tenants)
      .where(eq(tenants.id, registered.tenantId));
    expect(createdTenant).toBeDefined();
    expect(createdTenant?.slug).toBe(slug);
    expect(createdTenant?.themeId).toBe("lino-salvia");
    expect(createdTenant?.colorMode).toBe("light");

    const createdUsers = await adminConn.db
      .select()
      .from(tenantUsers)
      .where(eq(tenantUsers.tenantId, registered.tenantId));
    expect(createdUsers).toHaveLength(1);
    expect(createdUsers[0]?.id).toBe(registered.userId);
    expect(createdUsers[0]?.email).toBe(email);
    expect(createdUsers[0]?.role).toBe("owner");

    const createdResources = await adminConn.db
      .select()
      .from(resources)
      .where(eq(resources.tenantId, registered.tenantId));
    expect(createdResources.length).toBeGreaterThanOrEqual(1);

    const createdServices = await adminConn.db
      .select()
      .from(services)
      .where(eq(services.tenantId, registered.tenantId));
    expect(createdServices.length).toBeGreaterThanOrEqual(1);

    const createdSchedules = await adminConn.db
      .select()
      .from(workingSchedules)
      .where(eq(workingSchedules.tenantId, registered.tenantId));
    expect(createdSchedules.length).toBeGreaterThanOrEqual(1);

    const createdConsents = await adminConn.db
      .select()
      .from(legalConsents)
      .where(eq(legalConsents.tenantId, registered.tenantId));
    expect(createdConsents).toHaveLength(1);
    expect(createdConsents[0]?.userId).toBe(registered.userId);
    expect(createdConsents[0]?.consentScope).toBe("account_registration");
    expect(createdConsents[0]?.legalVersion).toBe("2026-04-v1");

    await expectPgErrorCode(
      registerTenantAccount(appConn.db, {
        slug,
        businessName: `Duplicate Studio ${suffix}`,
        niche: "fitness",
        email: `other-owner-${suffix}@reg.example`,
        displayName: "Duplicate Owner",
        passwordHash: "scrypt$synthetic$dup-hash",
        legalVersion: "2026-04-v1"
      }),
      "23505"
    );
  });

  it("revokeAllUserSessions revokes all sessions for the target user without affecting other users", async () => {
    const suffix = randomUUID().slice(0, 8);
    const tenantId = randomUUID();
    const userAId = randomUUID();
    const userBId = randomUUID();
    createdTenantIds.push(tenantId);

    await adminConn.db.insert(tenants).values({
      id: tenantId,
      slug: `synth-revoke-${suffix}`,
      name: `Synthetic Revoke Tenant ${suffix}`,
      timezone: "America/Mexico_City",
      niche: "clinic"
    });

    await adminConn.db.insert(tenantUsers).values([
      {
        id: userAId,
        tenantId,
        email: `user-a-${suffix}@revoke.example`,
        displayName: "Synthetic User A",
        role: "owner",
        passwordHash: "scrypt$synthetic$a",
        isActive: true
      },
      {
        id: userBId,
        tenantId,
        email: `user-b-${suffix}@revoke.example`,
        displayName: "Synthetic User B",
        role: "staff",
        passwordHash: "scrypt$synthetic$b",
        isActive: true
      }
    ]);

    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000);
    const tokenA1 = `revoke-token-a1-${suffix}`;
    const tokenA2 = `revoke-token-a2-${suffix}`;
    const tokenB1 = `revoke-token-b1-${suffix}`;

    await createAdminSession(appConn.db, {
      tenantId,
      userId: userAId,
      tokenHash: tokenA1,
      expiresAt: futureExpiry
    });
    await createAdminSession(appConn.db, {
      tenantId,
      userId: userAId,
      tokenHash: tokenA2,
      expiresAt: futureExpiry
    });
    await createAdminSession(appConn.db, {
      tenantId,
      userId: userBId,
      tokenHash: tokenB1,
      expiresAt: futureExpiry
    });

    expect(
      await resolveAdminSessionByTokenHash(appConn.db, tokenA1)
    ).not.toBeNull();
    expect(
      await resolveAdminSessionByTokenHash(appConn.db, tokenA2)
    ).not.toBeNull();
    expect(
      await resolveAdminSessionByTokenHash(appConn.db, tokenB1)
    ).not.toBeNull();

    const revokedCount = await revokeAllUserSessions(appConn.db, {
      tenantId,
      userId: userAId
    });
    expect(revokedCount).toBe(2);

    expect(
      await resolveAdminSessionByTokenHash(appConn.db, tokenA1)
    ).toBeNull();
    expect(
      await resolveAdminSessionByTokenHash(appConn.db, tokenA2)
    ).toBeNull();

    const remainingUserBSession = await resolveAdminSessionByTokenHash(
      appConn.db,
      tokenB1
    );
    expect(remainingUserBSession).not.toBeNull();
    expect(remainingUserBSession?.userId).toBe(userBId);
  });

  it("listTenantBookingsSummaryByYear computes exact per-day status counts, hasBlock flags, and multi-tenant isolation", async () => {
    const suffix = randomUUID().slice(0, 8);
    const tenantAId = randomUUID();
    const tenantBId = randomUUID();
    const resourceAId = randomUUID();
    const resourceBId = randomUUID();
    const serviceAId = randomUUID();
    const serviceBId = randomUUID();
    createdTenantIds.push(tenantAId, tenantBId);

    await adminConn.db.insert(tenants).values([
      {
        id: tenantAId,
        slug: `synth-sum-a-${suffix}`,
        name: `Synthetic Summary A ${suffix}`,
        timezone: "America/Mexico_City",
        niche: "fitness"
      },
      {
        id: tenantBId,
        slug: `synth-sum-b-${suffix}`,
        name: `Synthetic Summary B ${suffix}`,
        timezone: "America/Mexico_City",
        niche: "clinic"
      }
    ]);

    await adminConn.db.insert(resources).values([
      {
        id: resourceAId,
        tenantId: tenantAId,
        name: "Synthetic Specialist A",
        kind: "specialist"
      },
      {
        id: resourceBId,
        tenantId: tenantBId,
        name: "Synthetic Specialist B",
        kind: "specialist"
      }
    ]);

    await adminConn.db.insert(services).values([
      {
        id: serviceAId,
        tenantId: tenantAId,
        name: "Synthetic Service A",
        durationMinutes: 60,
        priceCents: 35000,
        mode: "one_to_one",
        capacity: 1
      },
      {
        id: serviceBId,
        tenantId: tenantBId,
        name: "Synthetic Service B",
        durationMinutes: 60,
        priceCents: 35000,
        mode: "one_to_one",
        capacity: 1
      }
    ]);

    // 2028-03-15 in America/Mexico_City (UTC-6):
    // 10:00 local = 16:00Z, 12:00 local = 18:00Z, 14:00 local = 20:00Z
    await adminConn.db.insert(bookings).values([
      {
        tenantId: tenantAId,
        resourceId: resourceAId,
        serviceId: serviceAId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2028-03-15T16:00:00.000Z"),
          end: new Date("2028-03-15T17:00:00.000Z")
        },
        status: "confirmed",
        customerName: "Synthetic Client A1",
        customerPhone: "+525500002001"
      },
      {
        tenantId: tenantAId,
        resourceId: resourceAId,
        serviceId: serviceAId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2028-03-15T18:00:00.000Z"),
          end: new Date("2028-03-15T19:00:00.000Z")
        },
        status: "pending",
        customerName: "Synthetic Client A2",
        customerPhone: "+525500002002"
      },
      {
        tenantId: tenantAId,
        resourceId: resourceAId,
        serviceId: serviceAId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2028-03-15T20:00:00.000Z"),
          end: new Date("2028-03-15T21:00:00.000Z")
        },
        status: "cancelled",
        customerName: "Synthetic Client A3",
        customerPhone: "+525500002003"
      },
      // Tenant B booking on the same date + another date (must not leak into Tenant A)
      {
        tenantId: tenantBId,
        resourceId: resourceBId,
        serviceId: serviceBId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2028-03-15T16:00:00.000Z"),
          end: new Date("2028-03-15T17:00:00.000Z")
        },
        status: "confirmed",
        customerName: "Synthetic Client B1",
        customerPhone: "+525500002004"
      },
      {
        tenantId: tenantBId,
        resourceId: resourceBId,
        serviceId: serviceBId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2028-03-20T16:00:00.000Z"),
          end: new Date("2028-03-20T17:00:00.000Z")
        },
        status: "confirmed",
        customerName: "Synthetic Client B2",
        customerPhone: "+525500002005"
      }
    ]);

    await adminConn.db.insert(scheduleBlocks).values([
      // Block on 2028-03-16 for Tenant A (no bookings on that day)
      {
        tenantId: tenantAId,
        resourceId: resourceAId,
        blockSlot: {
          start: new Date("2028-03-16T15:00:00.000Z"),
          end: new Date("2028-03-16T17:00:00.000Z")
        },
        reason: "Synthetic Block A"
      },
      // Block on 2028-03-15 for Tenant B (must not set hasBlock on Tenant A's 2028-03-15)
      {
        tenantId: tenantBId,
        resourceId: resourceBId,
        blockSlot: {
          start: new Date("2028-03-15T15:00:00.000Z"),
          end: new Date("2028-03-15T17:00:00.000Z")
        },
        reason: "Synthetic Block B"
      }
    ]);

    const summaryA = await listTenantBookingsSummaryByYear(appConn.db, {
      tenantId: tenantAId,
      year: 2028,
      timeZone: "America/Mexico_City"
    });

    expect(summaryA).toEqual([
      {
        date: "2028-03-15",
        totalCount: 3,
        confirmedCount: 1,
        pendingCount: 1,
        cancelledCount: 1,
        hasBlock: false
      },
      {
        date: "2028-03-16",
        totalCount: 0,
        confirmedCount: 0,
        pendingCount: 0,
        cancelledCount: 0,
        hasBlock: true
      }
    ]);
  });
});
