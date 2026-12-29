import { randomUUID } from "node:crypto";
import { DomainError } from "@agenda-core/core";
import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDbClient, type DbConnection } from "./client";
import { requireDatabaseMigrationUrl, requireDatabaseUrl } from "./env";
import {
  createTenantResource,
  createTenantService,
  deleteScheduleBlock,
  listAllWorkingSchedules,
  listTenantBookingsForRange,
  listUpcomingScheduleBlocks,
  replaceWorkingSchedules,
  updateTenantResource,
  updateTenantService
} from "./repositories/admin";
import {
  createAdminSession,
  createTenantUser,
  findTenantUserByEmail,
  getActiveTenantUserById,
  resolveAdminSessionByTokenHash,
  revokeAdminSession
} from "./repositories/auth";
import { createScheduleBlock } from "./repositories/schedules";
import { bookings, groupSessions, tenants } from "./schema";

async function expectDomainError(
  promise: Promise<unknown>,
  expectedCode: string,
  expectedStatus: number
): Promise<void> {
  let caught: unknown;
  try {
    await promise;
  } catch (error: unknown) {
    caught = error;
  }

  expect(caught).toBeInstanceOf(DomainError);
  const domainErr = caught as DomainError;
  expect(domainErr.code).toBe(expectedCode);
  expect(domainErr.httpStatus).toBe(expectedStatus);
}

describe("Admin & Auth repositories integration", () => {
  let appConn: DbConnection;
  let adminConn: DbConnection;
  let tenantId: string;
  let suffix: string;

  beforeAll(async () => {
    appConn = createDbClient(requireDatabaseUrl(), { max: 5 });
    adminConn = createDbClient(requireDatabaseMigrationUrl(), { max: 5 });

    suffix = randomUUID().slice(0, 8);
    tenantId = randomUUID();

    await adminConn.db.insert(tenants).values({
      id: tenantId,
      slug: `test-admin-auth-${suffix}`,
      name: `Synthetic Admin Studio ${suffix}`,
      timezone: "America/Mexico_City",
      niche: "fitness"
    });
  });

  afterAll(async () => {
    if (adminConn && tenantId) {
      const ids = [tenantId];
      await adminConn.db
        .delete(bookings)
        .where(inArray(bookings.tenantId, ids));
      await adminConn.db
        .delete(groupSessions)
        .where(inArray(groupSessions.tenantId, ids));
      await adminConn.db.delete(tenants).where(inArray(tenants.id, ids));
    }

    await Promise.all([appConn?.pool.end(), adminConn?.pool.end()]);
  });

  it("creates tenant users, finds by email case-insensitively with trim, and returns null for inactive users", async () => {
    const activeEmail = `admin-active-${suffix}@demo.example`;
    const inactiveEmail = `admin-inactive-${suffix}@demo.example`;

    const activeUser = await createTenantUser(appConn.db, {
      tenantId,
      email: `  ADMIN-ACTIVE-${suffix}@DEMO.EXAMPLE  `,
      displayName: "  Admin Active  ",
      role: "owner",
      passwordHash: "scrypt$synthetic$active",
      isActive: true
    });

    expect(activeUser.email).toBe(activeEmail);
    expect(activeUser.displayName).toBe("Admin Active");
    expect(activeUser.role).toBe("owner");
    expect(activeUser.isActive).toBe(true);

    const foundByEmail = await findTenantUserByEmail(appConn.db, {
      tenantId,
      email: `  Admin-Active-${suffix}@Demo.Example `
    });
    expect(foundByEmail).not.toBeNull();
    expect(foundByEmail?.id).toBe(activeUser.id);

    const foundActiveById = await getActiveTenantUserById(appConn.db, {
      tenantId,
      userId: activeUser.id
    });
    expect(foundActiveById).not.toBeNull();
    expect(foundActiveById?.id).toBe(activeUser.id);

    const inactiveUser = await createTenantUser(appConn.db, {
      tenantId,
      email: inactiveEmail,
      displayName: "Admin Inactive",
      role: "staff",
      passwordHash: "scrypt$synthetic$inactive",
      isActive: false
    });

    const foundInactiveById = await getActiveTenantUserById(appConn.db, {
      tenantId,
      userId: inactiveUser.id
    });
    expect(foundInactiveById).toBeNull();
  });

  it("creates, resolves, and revokes admin sessions idempotently (true first time, false second time)", async () => {
    const user = await createTenantUser(appConn.db, {
      tenantId,
      email: `admin-session-${suffix}@demo.example`,
      displayName: "Session Admin",
      role: "owner",
      passwordHash: "scrypt$synthetic$session"
    });

    const tokenHash = `session-hash-${suffix}-${randomUUID().slice(0, 8)}`;
    const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);

    const session = await createAdminSession(appConn.db, {
      tenantId,
      userId: user.id,
      tokenHash,
      expiresAt
    });

    expect(session.tenantId).toBe(tenantId);
    expect(session.userId).toBe(user.id);
    expect(session.revokedAt).toBeNull();

    const resolved = await resolveAdminSessionByTokenHash(
      appConn.db,
      tokenHash
    );
    expect(resolved).not.toBeNull();
    expect(resolved?.sessionId).toBe(session.id);
    expect(resolved?.tenantId).toBe(tenantId);
    expect(resolved?.userId).toBe(user.id);

    const firstRevoke = await revokeAdminSession(appConn.db, {
      tenantId,
      sessionId: session.id
    });
    expect(firstRevoke).toBe(true);

    const secondRevoke = await revokeAdminSession(appConn.db, {
      tenantId,
      sessionId: session.id
    });
    expect(secondRevoke).toBe(false);

    const resolvedAfterRevoke = await resolveAdminSessionByTokenHash(
      appConn.db,
      tokenHash
    );
    expect(resolvedAfterRevoke).toBeNull();
  });

  it("creates and updates tenant resources, returning null when resource does not exist", async () => {
    const created = await createTenantResource(appConn.db, {
      tenantId,
      name: "  Room Alpha  ",
      kind: "room"
    });

    expect(created.name).toBe("Room Alpha");
    expect(created.kind).toBe("room");
    expect(created.isActive).toBe(true);

    const updated = await updateTenantResource(appConn.db, {
      tenantId,
      resourceId: created.id,
      name: "Room Alpha Renovated",
      isActive: false
    });

    expect(updated).not.toBeNull();
    expect(updated?.name).toBe("Room Alpha Renovated");
    expect(updated?.isActive).toBe(false);

    const missing = await updateTenantResource(appConn.db, {
      tenantId,
      resourceId: randomUUID(),
      name: "Does Not Exist"
    });
    expect(missing).toBeNull();
  });

  it("creates and updates tenant services and enforces INVALID_SERVICE_CAPACITY (400)", async () => {
    await expectDomainError(
      createTenantService(appConn.db, {
        tenantId,
        name: "Bad One-to-One",
        durationMinutes: 45,
        priceCents: 30000,
        mode: "one_to_one",
        capacity: 3
      }),
      "INVALID_SERVICE_CAPACITY",
      400
    );

    await expectDomainError(
      createTenantService(appConn.db, {
        tenantId,
        name: "Bad Group",
        durationMinutes: 60,
        priceCents: 20000,
        mode: "group",
        capacity: 1
      }),
      "INVALID_SERVICE_CAPACITY",
      400
    );

    const oneToOne = await createTenantService(appConn.db, {
      tenantId,
      name: "Individual Coaching",
      durationMinutes: 60,
      priceCents: 50000,
      mode: "one_to_one",
      capacity: 1
    });
    expect(oneToOne.mode).toBe("one_to_one");
    expect(oneToOne.capacity).toBe(1);

    await expectDomainError(
      updateTenantService(appConn.db, {
        tenantId,
        serviceId: oneToOne.id,
        capacity: 2
      }),
      "INVALID_SERVICE_CAPACITY",
      400
    );

    await expectDomainError(
      updateTenantService(appConn.db, {
        tenantId,
        serviceId: oneToOne.id,
        mode: "group"
      }),
      "INVALID_SERVICE_CAPACITY",
      400
    );

    const upgradedToGroup = await updateTenantService(appConn.db, {
      tenantId,
      serviceId: oneToOne.id,
      mode: "group",
      capacity: 8,
      name: "Small Group Coaching"
    });
    expect(upgradedToGroup).not.toBeNull();
    expect(upgradedToGroup?.mode).toBe("group");
    expect(upgradedToGroup?.capacity).toBe(8);
    expect(upgradedToGroup?.name).toBe("Small Group Coaching");

    await expectDomainError(
      updateTenantService(appConn.db, {
        tenantId,
        serviceId: oneToOne.id,
        mode: "one_to_one"
      }),
      "INVALID_SERVICE_CAPACITY",
      400
    );
  });

  it("lists tenant bookings for range with joined fields and filters by status and resourceId", async () => {
    const res1 = await createTenantResource(appConn.db, {
      tenantId,
      name: "Coach One",
      kind: "specialist"
    });
    const res2 = await createTenantResource(appConn.db, {
      tenantId,
      name: "Coach Two",
      kind: "specialist"
    });
    const svc = await createTenantService(appConn.db, {
      tenantId,
      name: "Assessment 45m",
      durationMinutes: 45,
      priceCents: 40000,
      mode: "one_to_one",
      capacity: 1
    });

    await adminConn.db.insert(bookings).values([
      {
        tenantId,
        resourceId: res1.id,
        serviceId: svc.id,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2027-07-01T10:00:00.000Z"),
          end: new Date("2027-07-01T10:45:00.000Z")
        },
        status: "confirmed",
        customerName: "Synthetic Client Confirmed",
        customerPhone: "+525500002001"
      },
      {
        tenantId,
        resourceId: res2.id,
        serviceId: svc.id,
        mode: "one_to_one",
        timeSlot: {
          start: new Date("2027-07-01T12:00:00.000Z"),
          end: new Date("2027-07-01T12:45:00.000Z")
        },
        status: "cancelled",
        customerName: "Synthetic Client Cancelled",
        customerPhone: "+525500002002"
      }
    ]);

    const rangeStart = new Date("2027-07-01T00:00:00.000Z");
    const rangeEnd = new Date("2027-07-02T00:00:00.000Z");

    const allInRange = await listTenantBookingsForRange(appConn.db, {
      tenantId,
      rangeStart,
      rangeEnd
    });
    expect(allInRange).toHaveLength(2);
    expect(allInRange[0]?.resourceName).toBe("Coach One");
    expect(allInRange[0]?.serviceName).toBe("Assessment 45m");
    expect(allInRange[0]?.serviceDurationMinutes).toBe(45);

    const onlyConfirmed = await listTenantBookingsForRange(appConn.db, {
      tenantId,
      rangeStart,
      rangeEnd,
      status: "confirmed"
    });
    expect(onlyConfirmed).toHaveLength(1);
    expect(onlyConfirmed[0]?.customerName).toBe("Synthetic Client Confirmed");

    const onlyRes2 = await listTenantBookingsForRange(appConn.db, {
      tenantId,
      rangeStart,
      rangeEnd,
      resourceId: res2.id
    });
    expect(onlyRes2).toHaveLength(1);
    expect(onlyRes2[0]?.resourceName).toBe("Coach Two");
    expect(onlyRes2[0]?.status).toBe("cancelled");
  });

  it("replaces working schedules atomically for global vs resource scope, lists upcoming blocks, and deletes blocks", async () => {
    const resource = await createTenantResource(appConn.db, {
      tenantId,
      name: "Studio Schedule Resource",
      kind: "room"
    });

    await replaceWorkingSchedules(appConn.db, {
      tenantId,
      resourceId: null,
      items: [
        { dayOfWeek: 1, startTime: "09:00", endTime: "17:00", isActive: true },
        { dayOfWeek: 2, startTime: "09:00", endTime: "17:00", isActive: true }
      ]
    });

    await replaceWorkingSchedules(appConn.db, {
      tenantId,
      resourceId: resource.id,
      items: [
        { dayOfWeek: 3, startTime: "10:00", endTime: "14:00", isActive: true }
      ]
    });

    // Replace only global schedules; resource schedule must remain untouched.
    const replacedGlobal = await replaceWorkingSchedules(appConn.db, {
      tenantId,
      resourceId: null,
      items: [
        { dayOfWeek: 5, startTime: "08:00", endTime: "12:00", isActive: true }
      ]
    });
    expect(replacedGlobal).toHaveLength(1);
    expect(replacedGlobal[0]?.dayOfWeek).toBe(5);
    expect(replacedGlobal[0]?.resourceId).toBeNull();

    const globalAfter = await listAllWorkingSchedules(appConn.db, {
      tenantId,
      resourceId: null
    });
    expect(globalAfter).toHaveLength(1);
    expect(globalAfter[0]?.dayOfWeek).toBe(5);

    const resourceAfter = await listAllWorkingSchedules(appConn.db, {
      tenantId,
      resourceId: resource.id
    });
    expect(resourceAfter).toHaveLength(1);
    expect(resourceAfter[0]?.dayOfWeek).toBe(3);

    const cutoff = new Date("2027-08-01T00:00:00.000Z");
    await createScheduleBlock(appConn.db, {
      tenantId,
      resourceId: resource.id,
      blockSlot: {
        start: new Date("2027-07-15T10:00:00.000Z"),
        end: new Date("2027-07-15T12:00:00.000Z")
      },
      reason: "Past Block"
    });

    const upcomingBlock = await createScheduleBlock(appConn.db, {
      tenantId,
      resourceId: resource.id,
      blockSlot: {
        start: new Date("2027-08-10T10:00:00.000Z"),
        end: new Date("2027-08-10T12:00:00.000Z")
      },
      reason: "Upcoming Maintenance"
    });

    const upcomingList = await listUpcomingScheduleBlocks(appConn.db, {
      tenantId,
      resourceId: resource.id,
      from: cutoff
    });
    expect(upcomingList).toHaveLength(1);
    expect(upcomingList[0]?.id).toBe(upcomingBlock.id);
    expect(upcomingList[0]?.reason).toBe("Upcoming Maintenance");

    const deletedFirst = await deleteScheduleBlock(appConn.db, {
      tenantId,
      blockId: upcomingBlock.id
    });
    expect(deletedFirst).toBe(true);

    const deletedSecond = await deleteScheduleBlock(appConn.db, {
      tenantId,
      blockId: upcomingBlock.id
    });
    expect(deletedSecond).toBe(false);

    const upcomingAfterDelete = await listUpcomingScheduleBlocks(appConn.db, {
      tenantId,
      resourceId: resource.id,
      from: cutoff
    });
    expect(upcomingAfterDelete).toHaveLength(0);
  });
});
