import { randomUUID } from "node:crypto";
import { BookingConflictError } from "@agenda-core/core";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDbClient, type DbConnection } from "./client";
import { requireDatabaseMigrationUrl, requireDatabaseUrl } from "./env";
import { createBooking } from "./repositories/bookings";
import { claimDueOutboxEvents } from "./repositories/outbox";
import {
  createScheduleBlock,
  listScheduleBlocksForRange,
  listWorkingSchedulesForDay,
  upsertWorkingSchedules
} from "./repositories/schedules";
import {
  bookings,
  groupSessions,
  outboxEvents,
  resources,
  services,
  tenants
} from "./schema";

describe("PostgreSQL outbox atomicity, SKIP LOCKED claims, working schedules & schedule blocks", () => {
  let appConn: DbConnection;
  let adminConn: DbConnection;

  let tenantId: string;
  let resourceAId: string;
  let resourceBId: string;
  let serviceId: string;

  beforeAll(async () => {
    appConn = createDbClient(requireDatabaseUrl(), { max: 10 });
    adminConn = createDbClient(requireDatabaseMigrationUrl(), { max: 5 });

    const suffix = randomUUID().slice(0, 8);
    tenantId = randomUUID();
    resourceAId = randomUUID();
    resourceBId = randomUUID();
    serviceId = randomUUID();

    await adminConn.db.insert(tenants).values({
      id: tenantId,
      slug: `test-outbox-schedules-${suffix}`,
      name: `Synthetic Outbox Studio ${suffix}`,
      timezone: "America/Mexico_City",
      niche: "fitness"
    });

    await adminConn.db.insert(resources).values([
      {
        id: resourceAId,
        tenantId,
        name: "Synthetic Specialist A",
        kind: "specialist"
      },
      {
        id: resourceBId,
        tenantId,
        name: "Synthetic Specialist B",
        kind: "specialist"
      }
    ]);

    await adminConn.db.insert(services).values({
      id: serviceId,
      tenantId,
      name: "Synthetic 1:1 Consultation",
      durationMinutes: 60,
      priceCents: 50000,
      mode: "one_to_one",
      capacity: 1
    });
  });

  afterAll(async () => {
    if (adminConn && tenantId) {
      await adminConn.db
        .delete(bookings)
        .where(eq(bookings.tenantId, tenantId));
      await adminConn.db
        .delete(groupSessions)
        .where(eq(groupSessions.tenantId, tenantId));
      await adminConn.db.delete(tenants).where(eq(tenants.id, tenantId));
    }

    await Promise.all([appConn?.pool.end(), adminConn?.pool.end()]);
  });

  it("enqueues outbox events atomically on booking creation and leaves no orphan events on 409 conflict", async () => {
    const fixedNow = new Date("2027-07-01T10:00:00.000Z");
    const farSlot = {
      start: new Date("2027-07-03T10:00:00.000Z"), // +48h -> triggers 24h and 2h reminders
      end: new Date("2027-07-03T11:00:00.000Z")
    };

    const farBooking = await createBooking(appConn.db, {
      tenantId,
      resourceId: resourceAId,
      serviceId,
      timeSlot: farSlot,
      status: "pending",
      customerName: "Synthetic Far Client",
      customerPhone: "+525500003001",
      now: fixedNow
    });

    const farEvents = await adminConn.db
      .select()
      .from(outboxEvents)
      .where(eq(outboxEvents.bookingId, farBooking.id));

    const farEventTypes = farEvents.map((event) => event.eventType).sort();
    expect(farEventTypes).toEqual([
      "booking_expire_pending",
      "booking_reminder_24h",
      "booking_reminder_2h",
      "whatsapp_booking_confirmation"
    ]);
    for (const event of farEvents) {
      expect(event.status).toBe("pending");
      expect(event.attempts).toBe(0);
    }

    const nearSlot = {
      start: new Date("2027-07-01T11:00:00.000Z"), // +1h -> no 24h or 2h reminders
      end: new Date("2027-07-01T12:00:00.000Z")
    };

    const nearBooking = await createBooking(appConn.db, {
      tenantId,
      resourceId: resourceAId,
      serviceId,
      timeSlot: nearSlot,
      status: "pending",
      customerName: "Synthetic Near Client",
      customerPhone: "+525500003002",
      now: fixedNow
    });

    const nearEvents = await adminConn.db
      .select()
      .from(outboxEvents)
      .where(eq(outboxEvents.bookingId, nearBooking.id));

    const nearEventTypes = nearEvents.map((event) => event.eventType).sort();
    expect(nearEventTypes).toEqual([
      "booking_expire_pending",
      "whatsapp_booking_confirmation"
    ]);

    const eventsBeforeConflict = await adminConn.db
      .select()
      .from(outboxEvents)
      .where(eq(outboxEvents.tenantId, tenantId));

    let conflictError: unknown;
    try {
      await createBooking(appConn.db, {
        tenantId,
        resourceId: resourceAId,
        serviceId,
        timeSlot: farSlot,
        status: "pending",
        customerName: "Synthetic Conflict Client",
        customerPhone: "+525500003003",
        now: fixedNow
      });
    } catch (error: unknown) {
      conflictError = error;
    }

    expect(conflictError).toBeInstanceOf(BookingConflictError);
    expect((conflictError as BookingConflictError).httpStatus).toBe(409);

    const eventsAfterConflict = await adminConn.db
      .select()
      .from(outboxEvents)
      .where(eq(outboxEvents.tenantId, tenantId));

    expect(eventsAfterConflict).toHaveLength(eventsBeforeConflict.length);
  });

  it("claims due outbox events without duplicates under concurrent FOR UPDATE SKIP LOCKED calls", async () => {
    const dueTime = new Date("2027-07-01T09:00:00.000Z");
    const claimNow = new Date("2027-07-01T10:05:00.000Z");

    await adminConn.db.insert(outboxEvents).values(
      Array.from({ length: 6 }, (_, index) => ({
        tenantId,
        bookingId: null,
        eventType: "whatsapp_booking_confirmation" as const,
        payload: { syntheticBatchIndex: index },
        status: "pending" as const,
        runAt: new Date(dueTime.getTime() + index * 1000)
      }))
    );

    const [claimA, claimB] = await Promise.all([
      claimDueOutboxEvents(appConn.db, {
        tenantId,
        limit: 4,
        now: claimNow
      }),
      claimDueOutboxEvents(appConn.db, {
        tenantId,
        limit: 4,
        now: claimNow
      })
    ]);

    const idsA = claimA.map((event) => event.id);
    const idsB = claimB.map((event) => event.id);
    const combinedIds = [...idsA, ...idsB];
    const uniqueIds = new Set(combinedIds);

    expect(combinedIds.length).toBeGreaterThanOrEqual(6);
    expect(uniqueIds.size).toBe(combinedIds.length);

    for (const event of [...claimA, ...claimB]) {
      expect(event.status).toBe("dispatched");
      expect(event.attempts).toBe(1);
      expect(event.dispatchedAt).not.toBeNull();
    }
  });

  it("resolves working_schedules precedence: null when unconfigured, global fallback, empty array on closed day, and resource override", async () => {
    // 1. No rules configured -> null
    const unconfigured = await listWorkingSchedulesForDay(appConn.db, {
      tenantId,
      resourceId: resourceAId,
      dayOfWeek: 1
    });
    expect(unconfigured).toBeNull();

    // 2. Configure global tenant rules for Monday (dayOfWeek = 1)
    await upsertWorkingSchedules(appConn.db, tenantId, [
      {
        resourceId: null,
        dayOfWeek: 1,
        startTime: "09:00",
        endTime: "13:00",
        isActive: true
      },
      {
        resourceId: null,
        dayOfWeek: 1,
        startTime: "15:00",
        endTime: "19:00",
        isActive: true
      }
    ]);

    const globalMonday = await listWorkingSchedulesForDay(appConn.db, {
      tenantId,
      resourceId: resourceBId,
      dayOfWeek: 1
    });
    expect(globalMonday).toEqual([
      { startTime: "09:00", endTime: "13:00" },
      { startTime: "15:00", endTime: "19:00" }
    ]);

    // 3. Tenant has rules, but Sunday (dayOfWeek = 0) has no active windows -> []
    const closedSunday = await listWorkingSchedulesForDay(appConn.db, {
      tenantId,
      resourceId: resourceBId,
      dayOfWeek: 0
    });
    expect(closedSunday).toEqual([]);

    // 4. Resource-specific override for resourceA on Monday
    await upsertWorkingSchedules(appConn.db, tenantId, [
      {
        resourceId: resourceAId,
        dayOfWeek: 1,
        startTime: "10:00",
        endTime: "14:00",
        isActive: true
      }
    ]);

    const resourceAMonday = await listWorkingSchedulesForDay(appConn.db, {
      tenantId,
      resourceId: resourceAId,
      dayOfWeek: 1
    });
    expect(resourceAMonday).toEqual([{ startTime: "10:00", endTime: "14:00" }]);

    // resourceB still falls back to global
    const resourceBMonday = await listWorkingSchedulesForDay(appConn.db, {
      tenantId,
      resourceId: resourceBId,
      dayOfWeek: 1
    });
    expect(resourceBMonday).toEqual([
      { startTime: "09:00", endTime: "13:00" },
      { startTime: "15:00", endTime: "19:00" }
    ]);
  });

  it("filters schedule_blocks by GiST range overlap and resource_id IS NULL OR resource_id = $id", async () => {
    const globalBlock = await createScheduleBlock(appConn.db, {
      tenantId,
      resourceId: null,
      blockSlot: {
        start: new Date("2027-07-10T12:00:00.000Z"),
        end: new Date("2027-07-10T13:00:00.000Z")
      },
      reason: "Synthetic Global Maintenance"
    });

    const resourceAOverlapBlock = await createScheduleBlock(appConn.db, {
      tenantId,
      resourceId: resourceAId,
      blockSlot: {
        start: new Date("2027-07-10T14:00:00.000Z"),
        end: new Date("2027-07-10T15:00:00.000Z")
      },
      reason: "Synthetic Resource A Break"
    });

    await createScheduleBlock(appConn.db, {
      tenantId,
      resourceId: resourceBId,
      blockSlot: {
        start: new Date("2027-07-10T14:00:00.000Z"),
        end: new Date("2027-07-10T15:00:00.000Z")
      },
      reason: "Synthetic Resource B Break"
    });

    await createScheduleBlock(appConn.db, {
      tenantId,
      resourceId: resourceAId,
      blockSlot: {
        start: new Date("2027-07-10T18:00:00.000Z"),
        end: new Date("2027-07-10T19:00:00.000Z")
      },
      reason: "Synthetic Out Of Range Block"
    });

    const blocksForResourceA = await listScheduleBlocksForRange(appConn.db, {
      tenantId,
      resourceId: resourceAId,
      rangeStart: new Date("2027-07-10T09:00:00.000Z"),
      rangeEnd: new Date("2027-07-10T18:00:00.000Z")
    });

    expect(blocksForResourceA.map((block) => block.id)).toEqual([
      globalBlock.id,
      resourceAOverlapBlock.id
    ]);

    const globalOnlyBlocks = await listScheduleBlocksForRange(appConn.db, {
      tenantId,
      resourceId: null,
      rangeStart: new Date("2027-07-10T09:00:00.000Z"),
      rangeEnd: new Date("2027-07-10T18:00:00.000Z")
    });

    expect(globalOnlyBlocks.map((block) => block.id)).toEqual([globalBlock.id]);
  });
});
