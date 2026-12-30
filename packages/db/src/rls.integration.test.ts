import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDbClient, type DbConnection } from "./client";
import { requireDatabaseMigrationUrl, requireDatabaseUrl } from "./env";
import { resolveAdminSessionByTokenHash } from "./repositories/auth";
import { getPgErrorCode, getPublicTenantBySlug } from "./repositories/bookings";
import { updateTenantAppearance } from "./repositories/security";
import { resolveTenantIdByWhatsAppPhoneNumberId } from "./repositories/whatsapp";
import {
  adminSessions,
  bookings,
  groupSessions,
  legalConsents,
  outboxEvents,
  rateLimitBuckets,
  resources,
  scheduleBlocks,
  services,
  tenants,
  tenantUsers,
  tenantWhatsappConfigs,
  whatsappMessages,
  workingSchedules
} from "./schema";
import { withTenant } from "./tenant";

interface SyntheticTenantFixture {
  readonly tenantId: string;
  readonly slug: string;
  readonly resourceId: string;
  readonly serviceId: string;
  readonly groupServiceId: string;
  readonly bookingId: string;
  readonly workingScheduleId: string;
  readonly scheduleBlockId: string;
  readonly groupSessionId: string;
  readonly outboxEventId: string;
  readonly whatsappConfigId: string;
  readonly whatsappPhoneNumberId: string;
  readonly whatsappMessageId: string;
  readonly tenantUserId: string;
  readonly tenantUserEmail: string;
  readonly adminSessionId: string;
  readonly adminSessionTokenHash: string;
  readonly legalConsentId: string;
}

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

describe("PostgreSQL RLS multi-tenant isolation", () => {
  let appConn: DbConnection;
  let adminConn: DbConnection;
  let tenantA: SyntheticTenantFixture;
  let tenantB: SyntheticTenantFixture;

  beforeAll(async () => {
    appConn = createDbClient(requireDatabaseUrl(), { max: 5 });
    adminConn = createDbClient(requireDatabaseMigrationUrl(), { max: 5 });

    const suffix = randomUUID().slice(0, 8);
    const tenantAId = randomUUID();
    const tenantBId = randomUUID();
    const resourceAId = randomUUID();
    const resourceBId = randomUUID();
    const serviceAId = randomUUID();
    const serviceBId = randomUUID();
    const groupServiceAId = randomUUID();
    const groupServiceBId = randomUUID();
    const bookingAId = randomUUID();
    const bookingBId = randomUUID();
    const workingScheduleAId = randomUUID();
    const workingScheduleBId = randomUUID();
    const scheduleBlockAId = randomUUID();
    const scheduleBlockBId = randomUUID();
    const groupSessionAId = randomUUID();
    const groupSessionBId = randomUUID();
    const outboxEventAId = randomUUID();
    const outboxEventBId = randomUUID();
    const whatsappConfigAId = randomUUID();
    const whatsappConfigBId = randomUUID();
    const whatsappMessageAId = randomUUID();
    const whatsappMessageBId = randomUUID();
    const tenantUserAId = randomUUID();
    const tenantUserBId = randomUUID();
    const adminSessionAId = randomUUID();
    const adminSessionBId = randomUUID();
    const legalConsentAId = randomUUID();
    const legalConsentBId = randomUUID();

    tenantA = {
      tenantId: tenantAId,
      slug: `test-rls-a-${suffix}`,
      resourceId: resourceAId,
      serviceId: serviceAId,
      groupServiceId: groupServiceAId,
      bookingId: bookingAId,
      workingScheduleId: workingScheduleAId,
      scheduleBlockId: scheduleBlockAId,
      groupSessionId: groupSessionAId,
      outboxEventId: outboxEventAId,
      whatsappConfigId: whatsappConfigAId,
      whatsappPhoneNumberId: `wa-phone-a-${suffix}`,
      whatsappMessageId: whatsappMessageAId,
      tenantUserId: tenantUserAId,
      tenantUserEmail: `admin-rls-a-${suffix}@demo.example`,
      adminSessionId: adminSessionAId,
      adminSessionTokenHash: `rls-token-hash-a-${suffix}`,
      legalConsentId: legalConsentAId
    };

    tenantB = {
      tenantId: tenantBId,
      slug: `test-rls-b-${suffix}`,
      resourceId: resourceBId,
      serviceId: serviceBId,
      groupServiceId: groupServiceBId,
      bookingId: bookingBId,
      workingScheduleId: workingScheduleBId,
      scheduleBlockId: scheduleBlockBId,
      groupSessionId: groupSessionBId,
      outboxEventId: outboxEventBId,
      whatsappConfigId: whatsappConfigBId,
      whatsappPhoneNumberId: `wa-phone-b-${suffix}`,
      whatsappMessageId: whatsappMessageBId,
      tenantUserId: tenantUserBId,
      tenantUserEmail: `admin-rls-b-${suffix}@demo.example`,
      adminSessionId: adminSessionBId,
      adminSessionTokenHash: `rls-token-hash-b-${suffix}`,
      legalConsentId: legalConsentBId
    };

    await adminConn.db.insert(tenants).values([
      {
        id: tenantA.tenantId,
        slug: tenantA.slug,
        name: `Synthetic Studio A ${suffix}`,
        timezone: "America/Mexico_City",
        niche: "fitness"
      },
      {
        id: tenantB.tenantId,
        slug: tenantB.slug,
        name: `Synthetic Clinic B ${suffix}`,
        timezone: "America/Mexico_City",
        niche: "clinic"
      }
    ]);

    await adminConn.db.insert(resources).values([
      {
        id: tenantA.resourceId,
        tenantId: tenantA.tenantId,
        name: "Synthetic Coach A",
        kind: "specialist"
      },
      {
        id: tenantB.resourceId,
        tenantId: tenantB.tenantId,
        name: "Synthetic Specialist B",
        kind: "specialist"
      }
    ]);

    await adminConn.db.insert(services).values([
      {
        id: tenantA.serviceId,
        tenantId: tenantA.tenantId,
        name: "Synthetic Session A",
        durationMinutes: 60,
        priceCents: 45000,
        mode: "one_to_one",
        capacity: 1
      },
      {
        id: tenantA.groupServiceId,
        tenantId: tenantA.tenantId,
        name: "Synthetic Group Class A",
        durationMinutes: 60,
        priceCents: 25000,
        mode: "group",
        capacity: 10
      },
      {
        id: tenantB.serviceId,
        tenantId: tenantB.tenantId,
        name: "Synthetic Consultation B",
        durationMinutes: 60,
        priceCents: 60000,
        mode: "one_to_one",
        capacity: 1
      },
      {
        id: tenantB.groupServiceId,
        tenantId: tenantB.tenantId,
        name: "Synthetic Group Class B",
        durationMinutes: 60,
        priceCents: 30000,
        mode: "group",
        capacity: 10
      }
    ]);

    await adminConn.db.insert(bookings).values([
      {
        id: tenantA.bookingId,
        tenantId: tenantA.tenantId,
        resourceId: tenantA.resourceId,
        serviceId: tenantA.serviceId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2027-05-10T10:00:00.000Z"),
          end: new Date("2027-05-10T11:00:00.000Z")
        },
        status: "confirmed",
        customerName: "Synthetic Customer A",
        customerPhone: "+525500000001"
      },
      {
        id: tenantB.bookingId,
        tenantId: tenantB.tenantId,
        resourceId: tenantB.resourceId,
        serviceId: tenantB.serviceId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2027-05-10T10:00:00.000Z"),
          end: new Date("2027-05-10T11:00:00.000Z")
        },
        status: "confirmed",
        customerName: "Synthetic Customer B",
        customerPhone: "+525500000002"
      }
    ]);

    await adminConn.db.insert(workingSchedules).values([
      {
        id: tenantA.workingScheduleId,
        tenantId: tenantA.tenantId,
        resourceId: tenantA.resourceId,
        dayOfWeek: 1,
        startTime: "09:00",
        endTime: "18:00",
        isActive: true
      },
      {
        id: tenantB.workingScheduleId,
        tenantId: tenantB.tenantId,
        resourceId: tenantB.resourceId,
        dayOfWeek: 1,
        startTime: "09:00",
        endTime: "18:00",
        isActive: true
      }
    ]);

    await adminConn.db.insert(scheduleBlocks).values([
      {
        id: tenantA.scheduleBlockId,
        tenantId: tenantA.tenantId,
        resourceId: tenantA.resourceId,
        blockSlot: {
          start: new Date("2027-05-11T12:00:00.000Z"),
          end: new Date("2027-05-11T13:00:00.000Z")
        },
        reason: "Synthetic Block A"
      },
      {
        id: tenantB.scheduleBlockId,
        tenantId: tenantB.tenantId,
        resourceId: tenantB.resourceId,
        blockSlot: {
          start: new Date("2027-05-11T12:00:00.000Z"),
          end: new Date("2027-05-11T13:00:00.000Z")
        },
        reason: "Synthetic Block B"
      }
    ]);

    await adminConn.db.insert(groupSessions).values([
      {
        id: tenantA.groupSessionId,
        tenantId: tenantA.tenantId,
        resourceId: tenantA.resourceId,
        serviceId: tenantA.groupServiceId,
        timeSlot: {
          start: new Date("2027-05-12T10:00:00.000Z"),
          end: new Date("2027-05-12T11:00:00.000Z")
        },
        capacity: 10,
        bookedCount: 1
      },
      {
        id: tenantB.groupSessionId,
        tenantId: tenantB.tenantId,
        resourceId: tenantB.resourceId,
        serviceId: tenantB.groupServiceId,
        timeSlot: {
          start: new Date("2027-05-12T10:00:00.000Z"),
          end: new Date("2027-05-12T11:00:00.000Z")
        },
        capacity: 10,
        bookedCount: 1
      }
    ]);

    await adminConn.db.insert(outboxEvents).values([
      {
        id: tenantA.outboxEventId,
        tenantId: tenantA.tenantId,
        bookingId: tenantA.bookingId,
        eventType: "whatsapp_booking_confirmation",
        payload: { synthetic: "A" },
        status: "pending",
        runAt: new Date("2027-05-10T09:00:00.000Z")
      },
      {
        id: tenantB.outboxEventId,
        tenantId: tenantB.tenantId,
        bookingId: tenantB.bookingId,
        eventType: "whatsapp_booking_confirmation",
        payload: { synthetic: "B" },
        status: "pending",
        runAt: new Date("2027-05-10T09:00:00.000Z")
      }
    ]);

    await adminConn.db.insert(tenantWhatsappConfigs).values([
      {
        id: tenantA.whatsappConfigId,
        tenantId: tenantA.tenantId,
        phoneNumberId: tenantA.whatsappPhoneNumberId,
        displayPhoneE164: "+525500001001",
        fallbackEmail: "synthetic-a@example.com",
        isVerified: true,
        dailyQuotaLimit: 100,
        dailySentCount: 0
      },
      {
        id: tenantB.whatsappConfigId,
        tenantId: tenantB.tenantId,
        phoneNumberId: tenantB.whatsappPhoneNumberId,
        displayPhoneE164: "+525500001002",
        fallbackEmail: "synthetic-b@example.com",
        isVerified: true,
        dailyQuotaLimit: 100,
        dailySentCount: 0
      }
    ]);

    await adminConn.db.insert(whatsappMessages).values([
      {
        id: tenantA.whatsappMessageId,
        tenantId: tenantA.tenantId,
        bookingId: tenantA.bookingId,
        wamid: `wamid-a-${suffix}`,
        direction: "outbound",
        channel: "whatsapp_cloud",
        recipientPhone: "+525500000001",
        bodyPreview: "Synthetic Message A",
        status: "sent"
      },
      {
        id: tenantB.whatsappMessageId,
        tenantId: tenantB.tenantId,
        bookingId: tenantB.bookingId,
        wamid: `wamid-b-${suffix}`,
        direction: "outbound",
        channel: "whatsapp_cloud",
        recipientPhone: "+525500000002",
        bodyPreview: "Synthetic Message B",
        status: "sent"
      }
    ]);

    await adminConn.db.insert(tenantUsers).values([
      {
        id: tenantA.tenantUserId,
        tenantId: tenantA.tenantId,
        email: tenantA.tenantUserEmail,
        displayName: "Synthetic Admin A",
        role: "owner",
        passwordHash: "scrypt$synthetic$hashA",
        isActive: true
      },
      {
        id: tenantB.tenantUserId,
        tenantId: tenantB.tenantId,
        email: tenantB.tenantUserEmail,
        displayName: "Synthetic Admin B",
        role: "owner",
        passwordHash: "scrypt$synthetic$hashB",
        isActive: true
      }
    ]);

    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000);
    await adminConn.db.insert(adminSessions).values([
      {
        id: tenantA.adminSessionId,
        tenantId: tenantA.tenantId,
        userId: tenantA.tenantUserId,
        tokenHash: tenantA.adminSessionTokenHash,
        expiresAt: futureExpiry
      },
      {
        id: tenantB.adminSessionId,
        tenantId: tenantB.tenantId,
        userId: tenantB.tenantUserId,
        tokenHash: tenantB.adminSessionTokenHash,
        expiresAt: futureExpiry
      }
    ]);

    const acceptedAt = new Date("2027-05-01T12:00:00.000Z");
    await adminConn.db.insert(legalConsents).values([
      {
        id: tenantA.legalConsentId,
        tenantId: tenantA.tenantId,
        userId: tenantA.tenantUserId,
        consentScope: "account_registration",
        legalVersion: "2026-04-v1",
        termsAcceptedAt: acceptedAt,
        privacyAcceptedAt: acceptedAt,
        ipHash: `rls-ip-a-${suffix}`,
        userAgentPreview: "SyntheticAgent/A"
      },
      {
        id: tenantB.legalConsentId,
        tenantId: tenantB.tenantId,
        userId: tenantB.tenantUserId,
        consentScope: "account_registration",
        legalVersion: "2026-04-v1",
        termsAcceptedAt: acceptedAt,
        privacyAcceptedAt: acceptedAt,
        ipHash: `rls-ip-b-${suffix}`,
        userAgentPreview: "SyntheticAgent/B"
      }
    ]);
  });

  afterAll(async () => {
    if (adminConn && tenantA && tenantB) {
      await adminConn.db
        .update(tenants)
        .set({ themeId: "lino-salvia", colorMode: "light" })
        .where(eq(tenants.id, tenantA.tenantId));

      const testTenantIds = [tenantA.tenantId, tenantB.tenantId];
      await adminConn.db
        .delete(bookings)
        .where(inArray(bookings.tenantId, testTenantIds));
      await adminConn.db
        .delete(groupSessions)
        .where(inArray(groupSessions.tenantId, testTenantIds));
      await adminConn.db
        .delete(tenants)
        .where(inArray(tenants.id, testTenantIds));
    }

    await Promise.all([appConn?.pool.end(), adminConn?.pool.end()]);
  });

  it("connects as unprivileged app_user without superuser or bypassrls", async () => {
    const result = await appConn.db.execute(
      sql`SELECT current_user AS current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`
    );

    expect(result.rows).toHaveLength(1);
    const row = result.rows[0] as {
      current_user: string;
      rolsuper: boolean;
      rolbypassrls: boolean;
    };
    expect(row.current_user).toBe("app_user");
    expect(row.rolsuper).toBe(false);
    expect(row.rolbypassrls).toBe(false);
  });

  it("isolates SELECT inside withTenant(A) so only Tenant A rows are visible across all tenant tables", async () => {
    await withTenant(appConn.db, tenantA.tenantId, async (tx) => {
      const visibleResources = await tx.select().from(resources);
      const visibleServices = await tx.select().from(services);
      const visibleBookings = await tx.select().from(bookings);
      const visibleWorkingSchedules = await tx.select().from(workingSchedules);
      const visibleScheduleBlocks = await tx.select().from(scheduleBlocks);
      const visibleGroupSessions = await tx.select().from(groupSessions);
      const visibleOutboxEvents = await tx.select().from(outboxEvents);
      const visibleWhatsappConfigs = await tx
        .select()
        .from(tenantWhatsappConfigs);
      const visibleWhatsappMessages = await tx.select().from(whatsappMessages);
      const visibleTenantUsers = await tx.select().from(tenantUsers);
      const visibleAdminSessions = await tx.select().from(adminSessions);
      const visibleLegalConsents = await tx.select().from(legalConsents);

      expect(visibleResources).toHaveLength(1);
      expect(visibleResources[0]?.id).toBe(tenantA.resourceId);
      expect(visibleResources.some((r) => r.tenantId === tenantB.tenantId)).toBe(
        false
      );

      expect(visibleServices).toHaveLength(2);
      expect(visibleServices.map((s) => s.id).sort()).toEqual(
        [tenantA.serviceId, tenantA.groupServiceId].sort()
      );
      expect(visibleServices.some((s) => s.tenantId === tenantB.tenantId)).toBe(
        false
      );

      expect(visibleBookings).toHaveLength(1);
      expect(visibleBookings[0]?.id).toBe(tenantA.bookingId);
      expect(visibleBookings.some((b) => b.tenantId === tenantB.tenantId)).toBe(
        false
      );

      expect(visibleWorkingSchedules).toHaveLength(1);
      expect(visibleWorkingSchedules[0]?.id).toBe(tenantA.workingScheduleId);
      expect(
        visibleWorkingSchedules.some((w) => w.tenantId === tenantB.tenantId)
      ).toBe(false);

      expect(visibleScheduleBlocks).toHaveLength(1);
      expect(visibleScheduleBlocks[0]?.id).toBe(tenantA.scheduleBlockId);
      expect(
        visibleScheduleBlocks.some((b) => b.tenantId === tenantB.tenantId)
      ).toBe(false);

      expect(visibleGroupSessions).toHaveLength(1);
      expect(visibleGroupSessions[0]?.id).toBe(tenantA.groupSessionId);
      expect(
        visibleGroupSessions.some((g) => g.tenantId === tenantB.tenantId)
      ).toBe(false);

      expect(visibleOutboxEvents).toHaveLength(1);
      expect(visibleOutboxEvents[0]?.id).toBe(tenantA.outboxEventId);
      expect(
        visibleOutboxEvents.some((e) => e.tenantId === tenantB.tenantId)
      ).toBe(false);

      expect(visibleWhatsappConfigs).toHaveLength(1);
      expect(visibleWhatsappConfigs[0]?.id).toBe(tenantA.whatsappConfigId);
      expect(
        visibleWhatsappConfigs.some((c) => c.tenantId === tenantB.tenantId)
      ).toBe(false);

      expect(visibleWhatsappMessages).toHaveLength(1);
      expect(visibleWhatsappMessages[0]?.id).toBe(tenantA.whatsappMessageId);
      expect(
        visibleWhatsappMessages.some((m) => m.tenantId === tenantB.tenantId)
      ).toBe(false);

      expect(visibleTenantUsers).toHaveLength(1);
      expect(visibleTenantUsers[0]?.id).toBe(tenantA.tenantUserId);
      expect(
        visibleTenantUsers.some((u) => u.tenantId === tenantB.tenantId)
      ).toBe(false);

      expect(visibleAdminSessions).toHaveLength(1);
      expect(visibleAdminSessions[0]?.id).toBe(tenantA.adminSessionId);
      expect(
        visibleAdminSessions.some((s) => s.tenantId === tenantB.tenantId)
      ).toBe(false);

      expect(visibleLegalConsents).toHaveLength(1);
      expect(visibleLegalConsents[0]?.id).toBe(tenantA.legalConsentId);
      expect(
        visibleLegalConsents.some((c) => c.tenantId === tenantB.tenantId)
      ).toBe(false);
    });
  });

  it("prevents cross-tenant UPDATE and DELETE against Tenant B from withTenant(A) across all tenant tables", async () => {
    await withTenant(appConn.db, tenantA.tenantId, async (tx) => {
      const updatedBookings = await tx
        .update(bookings)
        .set({ customerName: "Tampered Name" })
        .where(eq(bookings.id, tenantB.bookingId))
        .returning();
      const deletedBookings = await tx
        .delete(bookings)
        .where(eq(bookings.id, tenantB.bookingId))
        .returning();

      const updatedSchedules = await tx
        .update(workingSchedules)
        .set({ isActive: false })
        .where(eq(workingSchedules.id, tenantB.workingScheduleId))
        .returning();
      const deletedSchedules = await tx
        .delete(workingSchedules)
        .where(eq(workingSchedules.id, tenantB.workingScheduleId))
        .returning();

      const updatedBlocks = await tx
        .update(scheduleBlocks)
        .set({ reason: "Tampered Block" })
        .where(eq(scheduleBlocks.id, tenantB.scheduleBlockId))
        .returning();
      const deletedBlocks = await tx
        .delete(scheduleBlocks)
        .where(eq(scheduleBlocks.id, tenantB.scheduleBlockId))
        .returning();

      const updatedGroupSessions = await tx
        .update(groupSessions)
        .set({ bookedCount: 0 })
        .where(eq(groupSessions.id, tenantB.groupSessionId))
        .returning();
      const deletedGroupSessions = await tx
        .delete(groupSessions)
        .where(eq(groupSessions.id, tenantB.groupSessionId))
        .returning();

      const updatedOutbox = await tx
        .update(outboxEvents)
        .set({ status: "cancelled" })
        .where(eq(outboxEvents.id, tenantB.outboxEventId))
        .returning();
      const deletedOutbox = await tx
        .delete(outboxEvents)
        .where(eq(outboxEvents.id, tenantB.outboxEventId))
        .returning();

      const updatedWaConfigs = await tx
        .update(tenantWhatsappConfigs)
        .set({ dailyQuotaLimit: 0 })
        .where(eq(tenantWhatsappConfigs.id, tenantB.whatsappConfigId))
        .returning();
      const deletedWaConfigs = await tx
        .delete(tenantWhatsappConfigs)
        .where(eq(tenantWhatsappConfigs.id, tenantB.whatsappConfigId))
        .returning();

      const updatedWaMessages = await tx
        .update(whatsappMessages)
        .set({ status: "failed" })
        .where(eq(whatsappMessages.id, tenantB.whatsappMessageId))
        .returning();
      const deletedWaMessages = await tx
        .delete(whatsappMessages)
        .where(eq(whatsappMessages.id, tenantB.whatsappMessageId))
        .returning();

      const updatedTenantUsers = await tx
        .update(tenantUsers)
        .set({ displayName: "Tampered Admin" })
        .where(eq(tenantUsers.id, tenantB.tenantUserId))
        .returning();
      const deletedTenantUsers = await tx
        .delete(tenantUsers)
        .where(eq(tenantUsers.id, tenantB.tenantUserId))
        .returning();

      const updatedAdminSessions = await tx
        .update(adminSessions)
        .set({ revokedAt: new Date() })
        .where(eq(adminSessions.id, tenantB.adminSessionId))
        .returning();
      const deletedAdminSessions = await tx
        .delete(adminSessions)
        .where(eq(adminSessions.id, tenantB.adminSessionId))
        .returning();

      const updatedLegalConsents = await tx
        .update(legalConsents)
        .set({ legalVersion: "tampered-version" })
        .where(eq(legalConsents.id, tenantB.legalConsentId))
        .returning();
      const deletedLegalConsents = await tx
        .delete(legalConsents)
        .where(eq(legalConsents.id, tenantB.legalConsentId))
        .returning();

      expect(updatedBookings).toHaveLength(0);
      expect(deletedBookings).toHaveLength(0);
      expect(updatedSchedules).toHaveLength(0);
      expect(deletedSchedules).toHaveLength(0);
      expect(updatedBlocks).toHaveLength(0);
      expect(deletedBlocks).toHaveLength(0);
      expect(updatedGroupSessions).toHaveLength(0);
      expect(deletedGroupSessions).toHaveLength(0);
      expect(updatedOutbox).toHaveLength(0);
      expect(deletedOutbox).toHaveLength(0);
      expect(updatedWaConfigs).toHaveLength(0);
      expect(deletedWaConfigs).toHaveLength(0);
      expect(updatedWaMessages).toHaveLength(0);
      expect(deletedWaMessages).toHaveLength(0);
      expect(updatedTenantUsers).toHaveLength(0);
      expect(deletedTenantUsers).toHaveLength(0);
      expect(updatedAdminSessions).toHaveLength(0);
      expect(deletedAdminSessions).toHaveLength(0);
      expect(updatedLegalConsents).toHaveLength(0);
      expect(deletedLegalConsents).toHaveLength(0);
    });

    const [bookingB] = await adminConn.db
      .select()
      .from(bookings)
      .where(eq(bookings.id, tenantB.bookingId));

    expect(bookingB).toBeDefined();
    expect(bookingB?.customerName).toBe("Synthetic Customer B");
    expect(bookingB?.status).toBe("confirmed");
  });

  it("rejects cross-tenant INSERT (tenantId = B inside withTenant(A)) with SQLSTATE 42501 across all tenant tables", async () => {
    await expectPgErrorCode(
      withTenant(appConn.db, tenantA.tenantId, async (tx) => {
        await tx.insert(bookings).values({
          tenantId: tenantB.tenantId,
          resourceId: tenantB.resourceId,
          serviceId: tenantB.serviceId,
          mode: "one_to_one",
          timeSlot: {
            start: new Date("2027-05-10T14:00:00.000Z"),
            end: new Date("2027-05-10T15:00:00.000Z")
          },
          status: "pending",
          customerName: "Cross Tenant Attempt",
          customerPhone: "+525500000099"
        });
      }),
      "42501"
    );

    await expectPgErrorCode(
      withTenant(appConn.db, tenantA.tenantId, async (tx) => {
        await tx.insert(workingSchedules).values({
          tenantId: tenantB.tenantId,
          resourceId: tenantB.resourceId,
          dayOfWeek: 2,
          startTime: "09:00",
          endTime: "12:00",
          isActive: true
        });
      }),
      "42501"
    );

    await expectPgErrorCode(
      withTenant(appConn.db, tenantA.tenantId, async (tx) => {
        await tx.insert(scheduleBlocks).values({
          tenantId: tenantB.tenantId,
          resourceId: tenantB.resourceId,
          blockSlot: {
            start: new Date("2027-05-11T15:00:00.000Z"),
            end: new Date("2027-05-11T16:00:00.000Z")
          },
          reason: "Cross Tenant Block"
        });
      }),
      "42501"
    );

    await expectPgErrorCode(
      withTenant(appConn.db, tenantA.tenantId, async (tx) => {
        await tx.insert(groupSessions).values({
          tenantId: tenantB.tenantId,
          resourceId: tenantB.resourceId,
          serviceId: tenantB.groupServiceId,
          timeSlot: {
            start: new Date("2027-05-12T14:00:00.000Z"),
            end: new Date("2027-05-12T15:00:00.000Z")
          },
          capacity: 10,
          bookedCount: 0
        });
      }),
      "42501"
    );

    await expectPgErrorCode(
      withTenant(appConn.db, tenantA.tenantId, async (tx) => {
        await tx.insert(outboxEvents).values({
          tenantId: tenantB.tenantId,
          bookingId: null,
          eventType: "whatsapp_booking_confirmation",
          payload: { crossTenant: true },
          status: "pending",
          runAt: new Date("2027-05-10T10:00:00.000Z")
        });
      }),
      "42501"
    );

    await expectPgErrorCode(
      withTenant(appConn.db, tenantA.tenantId, async (tx) => {
        await tx.insert(tenantWhatsappConfigs).values({
          tenantId: tenantB.tenantId,
          phoneNumberId: `cross-tenant-wa-${randomUUID().slice(0, 8)}`,
          displayPhoneE164: "+525500000095",
          isVerified: false
        });
      }),
      "42501"
    );

    await expectPgErrorCode(
      withTenant(appConn.db, tenantA.tenantId, async (tx) => {
        await tx.insert(whatsappMessages).values({
          tenantId: tenantB.tenantId,
          bookingId: null,
          direction: "outbound",
          channel: "whatsapp_cloud",
          recipientPhone: "+525500000094",
          bodyPreview: "Cross Tenant Message",
          status: "queued"
        });
      }),
      "42501"
    );

    await expectPgErrorCode(
      withTenant(appConn.db, tenantA.tenantId, async (tx) => {
        await tx.insert(tenantUsers).values({
          tenantId: tenantB.tenantId,
          email: `admin-cross-${randomUUID().slice(0, 8)}@demo.example`,
          displayName: "Cross Tenant Admin",
          role: "owner",
          passwordHash: "scrypt$synthetic$cross",
          isActive: true
        });
      }),
      "42501"
    );

    await expectPgErrorCode(
      withTenant(appConn.db, tenantA.tenantId, async (tx) => {
        await tx.insert(adminSessions).values({
          tenantId: tenantB.tenantId,
          userId: tenantB.tenantUserId,
          tokenHash: `cross-tenant-session-${randomUUID().slice(0, 8)}`,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000)
        });
      }),
      "42501"
    );

    await expectPgErrorCode(
      withTenant(appConn.db, tenantA.tenantId, async (tx) => {
        await tx.insert(legalConsents).values({
          tenantId: tenantB.tenantId,
          userId: tenantB.tenantUserId,
          consentScope: "account_registration",
          legalVersion: "2026-04-v1",
          termsAcceptedAt: new Date(),
          privacyAcceptedAt: new Date()
        });
      }),
      "42501"
    );
  });

  it("fails closed outside withTenant: SELECT returns 0 rows across all tenant tables and INSERT fails with 42501", async () => {
    const selectedResources = await appConn.db.select().from(resources);
    const selectedServices = await appConn.db.select().from(services);
    const selectedBookings = await appConn.db.select().from(bookings);
    const selectedWorkingSchedules = await appConn.db
      .select()
      .from(workingSchedules);
    const selectedScheduleBlocks = await appConn.db
      .select()
      .from(scheduleBlocks);
    const selectedGroupSessions = await appConn.db.select().from(groupSessions);
    const selectedOutboxEvents = await appConn.db.select().from(outboxEvents);
    const selectedWhatsappConfigs = await appConn.db
      .select()
      .from(tenantWhatsappConfigs);
    const selectedWhatsappMessages = await appConn.db
      .select()
      .from(whatsappMessages);
    const selectedTenantUsers = await appConn.db.select().from(tenantUsers);
    const selectedAdminSessions = await appConn.db.select().from(adminSessions);
    const selectedLegalConsents = await appConn.db.select().from(legalConsents);

    expect(selectedResources).toHaveLength(0);
    expect(selectedServices).toHaveLength(0);
    expect(selectedBookings).toHaveLength(0);
    expect(selectedWorkingSchedules).toHaveLength(0);
    expect(selectedScheduleBlocks).toHaveLength(0);
    expect(selectedGroupSessions).toHaveLength(0);
    expect(selectedOutboxEvents).toHaveLength(0);
    expect(selectedWhatsappConfigs).toHaveLength(0);
    expect(selectedWhatsappMessages).toHaveLength(0);
    expect(selectedTenantUsers).toHaveLength(0);
    expect(selectedAdminSessions).toHaveLength(0);
    expect(selectedLegalConsents).toHaveLength(0);

    await expectPgErrorCode(
      appConn.db.insert(bookings).values({
        tenantId: tenantA.tenantId,
        resourceId: tenantA.resourceId,
        serviceId: tenantA.serviceId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2027-05-10T16:00:00.000Z"),
          end: new Date("2027-05-10T17:00:00.000Z")
        },
        status: "pending",
        customerName: "No Context Attempt",
        customerPhone: "+525500000098"
      }),
      "42501"
    );
  });

  it("resolves tenantId by WhatsApp phone_number_id as app_user and returns null when missing", async () => {
    const resolvedA = await resolveTenantIdByWhatsAppPhoneNumberId(
      appConn.db,
      tenantA.whatsappPhoneNumberId
    );
    const resolvedB = await resolveTenantIdByWhatsAppPhoneNumberId(
      appConn.db,
      tenantB.whatsappPhoneNumberId
    );
    const missing = await resolveTenantIdByWhatsAppPhoneNumberId(
      appConn.db,
      `non-existent-phone-${randomUUID().slice(0, 8)}`
    );

    expect(resolvedA).toBe(tenantA.tenantId);
    expect(resolvedB).toBe(tenantB.tenantId);
    expect(missing).toBeNull();
  });

  it("resolves active admin session by tokenHash as app_user and returns null for revoked, expired, or unknown tokens", async () => {
    const resolvedA = await resolveAdminSessionByTokenHash(
      appConn.db,
      tenantA.adminSessionTokenHash
    );
    expect(resolvedA).not.toBeNull();
    expect(resolvedA?.sessionId).toBe(tenantA.adminSessionId);
    expect(resolvedA?.tenantId).toBe(tenantA.tenantId);
    expect(resolvedA?.userId).toBe(tenantA.tenantUserId);
    expect(resolvedA?.expiresAt).toBeInstanceOf(Date);

    const revokedTokenHash = `rls-revoked-token-${randomUUID().slice(0, 8)}`;
    const expiredTokenHash = `rls-expired-token-${randomUUID().slice(0, 8)}`;

    await adminConn.db.insert(adminSessions).values([
      {
        tenantId: tenantA.tenantId,
        userId: tenantA.tenantUserId,
        tokenHash: revokedTokenHash,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        revokedAt: new Date(Date.now() - 60 * 1000)
      },
      {
        tenantId: tenantA.tenantId,
        userId: tenantA.tenantUserId,
        tokenHash: expiredTokenHash,
        expiresAt: new Date(Date.now() - 60 * 1000)
      }
    ]);

    expect(
      await resolveAdminSessionByTokenHash(appConn.db, revokedTokenHash)
    ).toBeNull();
    expect(
      await resolveAdminSessionByTokenHash(appConn.db, expiredTokenHash)
    ).toBeNull();
    expect(
      await resolveAdminSessionByTokenHash(
        appConn.db,
        `non-existent-token-${randomUUID().slice(0, 8)}`
      )
    ).toBeNull();
  });

  it("allows getPublicTenantBySlug for app_user while blocking INSERT/UPDATE/DELETE on tenants with 42501", async () => {
    const publicTenant = await getPublicTenantBySlug(appConn.db, tenantA.slug);
    expect(publicTenant).not.toBeNull();
    expect(publicTenant?.id).toBe(tenantA.tenantId);
    expect(publicTenant?.slug).toBe(tenantA.slug);

    await expectPgErrorCode(
      appConn.db.insert(tenants).values({
        slug: `unauthorized-tenant-${randomUUID().slice(0, 8)}`,
        name: "Unauthorized Tenant",
        timezone: "America/Mexico_City",
        niche: "fitness"
      }),
      "42501"
    );

    await expectPgErrorCode(
      appConn.db
        .update(tenants)
        .set({ name: "Hijacked Tenant" })
        .where(eq(tenants.id, tenantA.tenantId)),
      "42501"
    );

    await expectPgErrorCode(
      appConn.db.delete(tenants).where(eq(tenants.id, tenantA.tenantId)),
      "42501"
    );
  });

  it("blocks direct SELECT and INSERT on rate_limit_buckets for app_user with SQLSTATE 42501", async () => {
    await expectPgErrorCode(
      appConn.db.select().from(rateLimitBuckets),
      "42501"
    );

    await expectPgErrorCode(
      appConn.db.insert(rateLimitBuckets).values({
        bucketKey: `direct-rls-probe-${randomUUID().slice(0, 8)}`,
        hitCount: 1,
        expiresAt: new Date(Date.now() + 60 * 1000)
      }),
      "42501"
    );
  });

  it("updateTenantAppearance rejects cross-tenant update with 42501 and updates own tenant appearance", async () => {
    await expectPgErrorCode(
      withTenant(appConn.db, tenantA.tenantId, async (tx) => {
        await updateTenantAppearance(tx, {
          tenantId: tenantB.tenantId,
          themeId: "niebla-pizarra",
          colorMode: "dark"
        });
      }),
      "42501"
    );

    const updated = await updateTenantAppearance(appConn.db, {
      tenantId: tenantA.tenantId,
      themeId: "niebla-pizarra",
      colorMode: "dark"
    });
    expect(updated).toBe(true);

    const refreshed = await getPublicTenantBySlug(appConn.db, tenantA.slug);
    expect(refreshed?.themeId).toBe("niebla-pizarra");
    expect(refreshed?.colorMode).toBe("dark");
  });

  it("enforces composite foreign key (23503) even as admin when mixing tenantA with tenantB resource", async () => {
    await expectPgErrorCode(
      adminConn.db.insert(bookings).values({
        tenantId: tenantA.tenantId,
        resourceId: tenantB.resourceId,
        serviceId: tenantA.serviceId,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2027-05-10T18:00:00.000Z"),
          end: new Date("2027-05-10T19:00:00.000Z")
        },
        status: "pending",
        customerName: "Composite FK Violation",
        customerPhone: "+525500000097"
      }),
      "23503"
    );
  });
});
