import { randomUUID } from "node:crypto";
import { BookingConflictError } from "@agenda-core/core";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDbClient, type DbConnection } from "./client";
import { requireDatabaseMigrationUrl, requireDatabaseUrl } from "./env";
import { cancelBooking, createBooking } from "./repositories/bookings";
import {
  bookings,
  groupSessions,
  resources,
  services,
  tenants
} from "./schema";

describe("PostgreSQL booking concurrency & GiST exclusion constraint", () => {
  let appConn: DbConnection;
  let adminConn: DbConnection;

  let tenantId: string;
  let resourceId: string;
  let serviceId: string;
  let groupResourceId: string;
  let groupServiceId: string;

  const slot10to11 = {
    start: new Date("2027-06-15T10:00:00.000Z"),
    end: new Date("2027-06-15T11:00:00.000Z")
  };

  const slot11to12 = {
    start: new Date("2027-06-15T11:00:00.000Z"),
    end: new Date("2027-06-15T12:00:00.000Z")
  };

  const groupSlot10to11 = {
    start: new Date("2027-06-16T10:00:00.000Z"),
    end: new Date("2027-06-16T11:00:00.000Z")
  };

  beforeAll(async () => {
    appConn = createDbClient(requireDatabaseUrl(), {
      max: 50,
      connectionTimeoutMillis: 10_000
    });
    adminConn = createDbClient(requireDatabaseMigrationUrl(), { max: 5 });

    const suffix = randomUUID().slice(0, 8);
    tenantId = randomUUID();
    resourceId = randomUUID();
    serviceId = randomUUID();
    groupResourceId = randomUUID();
    groupServiceId = randomUUID();

    await adminConn.db.insert(tenants).values({
      id: tenantId,
      slug: `test-concurrency-${suffix}`,
      name: `Synthetic Concurrency Studio ${suffix}`,
      timezone: "America/Mexico_City",
      niche: "fitness"
    });

    await adminConn.db.insert(resources).values([
      {
        id: resourceId,
        tenantId,
        name: "Synthetic Specialist 1",
        kind: "specialist"
      },
      {
        id: groupResourceId,
        tenantId,
        name: "Synthetic Group Room 1",
        kind: "room"
      }
    ]);

    await adminConn.db.insert(services).values([
      {
        id: serviceId,
        tenantId,
        name: "Synthetic 1:1 Session",
        durationMinutes: 60,
        priceCents: 50000,
        mode: "one_to_one",
        capacity: 1
      },
      {
        id: groupServiceId,
        tenantId,
        name: "Synthetic Group Class",
        durationMinutes: 60,
        priceCents: 25000,
        mode: "group",
        capacity: 12
      }
    ]);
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

  it("allows exactly 1 of 50 simultaneous bookings for the same slot, supports contiguous slot, and frees slot after cancellation", async () => {
    const attempts = Array.from({ length: 50 }, (_, index) =>
      createBooking(appConn.db, {
        tenantId,
        resourceId,
        serviceId,
        timeSlot: slot10to11,
        customerName: `Synthetic Client ${index + 1}`,
        customerPhone: `+52550000${String(index + 1).padStart(4, "0")}`
      })
    );

    const results = await Promise.allSettled(attempts);

    const fulfilled = results.filter(
      (result): result is PromiseFulfilledResult<Awaited<ReturnType<typeof createBooking>>> =>
        result.status === "fulfilled"
    );
    const rejected = results.filter(
      (result): result is PromiseRejectedResult => result.status === "rejected"
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(49);

    for (const failure of rejected) {
      expect(failure.reason).toBeInstanceOf(BookingConflictError);
      expect((failure.reason as BookingConflictError).httpStatus).toBe(409);
    }

    const persistedForSlot = await adminConn.db
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.tenantId, tenantId),
          eq(bookings.resourceId, resourceId)
        )
      );

    expect(persistedForSlot).toHaveLength(1);
    const winner = fulfilled[0]!.value;
    expect(persistedForSlot[0]?.id).toBe(winner.id);

    // Contiguous slot [11:00, 12:00) must succeed without conflict
    const contiguousBooking = await createBooking(appConn.db, {
      tenantId,
      resourceId,
      serviceId,
      timeSlot: slot11to12,
      customerName: "Synthetic Contiguous Client",
      customerPhone: "+525500009001"
    });

    expect(contiguousBooking.id).toBeDefined();
    expect(contiguousBooking.timeSlot.start.toISOString()).toBe(
      slot11to12.start.toISOString()
    );
    expect(contiguousBooking.timeSlot.end.toISOString()).toBe(
      slot11to12.end.toISOString()
    );

    // Cancelling the winning booking frees [10:00, 11:00) for a new booking
    const cancelled = await cancelBooking(appConn.db, {
      tenantId,
      bookingId: winner.id
    });
    expect(cancelled).not.toBeNull();
    expect(cancelled?.status).toBe("cancelled");

    const rebooked = await createBooking(appConn.db, {
      tenantId,
      resourceId,
      serviceId,
      timeSlot: slot10to11,
      customerName: "Synthetic Rebooked Client",
      customerPhone: "+525500009002"
    });

    expect(rebooked.id).toBeDefined();
    expect(rebooked.id).not.toBe(winner.id);
    expect(rebooked.status).toBe("pending");
  });

  it("allows exactly 12 of 50 simultaneous group bookings (capacity=12), supports idempotent cancel/rebook, and blocks overlapping 1:1", async () => {
    const attempts = Array.from({ length: 50 }, (_, index) =>
      createBooking(appConn.db, {
        tenantId,
        resourceId: groupResourceId,
        serviceId: groupServiceId,
        mode: "group",
        timeSlot: groupSlot10to11,
        customerName: `Synthetic Group Client ${index + 1}`,
        customerPhone: `+52550000${String(2000 + index + 1).padStart(4, "0")}`
      })
    );

    const results = await Promise.allSettled(attempts);

    const fulfilled = results.filter(
      (
        result
      ): result is PromiseFulfilledResult<
        Awaited<ReturnType<typeof createBooking>>
      > => result.status === "fulfilled"
    );
    const rejected = results.filter(
      (result): result is PromiseRejectedResult => result.status === "rejected"
    );

    expect(fulfilled).toHaveLength(12);
    expect(rejected).toHaveLength(38);

    for (const failure of rejected) {
      expect(failure.reason).toBeInstanceOf(BookingConflictError);
      expect((failure.reason as BookingConflictError).httpStatus).toBe(409);
    }

    const groupSessionId = fulfilled[0]!.value.groupSessionId;
    expect(groupSessionId).not.toBeNull();

    const [sessionFull] = await adminConn.db
      .select()
      .from(groupSessions)
      .where(eq(groupSessions.id, groupSessionId!));

    expect(sessionFull?.bookedCount).toBe(12);

    // Cancel 1 booking -> frees 1 spot (booked_count === 11)
    const firstWinner = fulfilled[0]!.value;
    const cancelledFirst = await cancelBooking(appConn.db, {
      tenantId,
      bookingId: firstWinner.id
    });
    expect(cancelledFirst?.status).toBe("cancelled");

    const [sessionAfterCancel] = await adminConn.db
      .select()
      .from(groupSessions)
      .where(eq(groupSessions.id, groupSessionId!));
    expect(sessionAfterCancel?.bookedCount).toBe(11);

    // Re-book 1 -> fills again (booked_count === 12)
    const rebookedGroup = await createBooking(appConn.db, {
      tenantId,
      resourceId: groupResourceId,
      serviceId: groupServiceId,
      mode: "group",
      timeSlot: groupSlot10to11,
      customerName: "Synthetic Group Rebooked Client",
      customerPhone: "+525500009101"
    });
    expect(rebookedGroup.groupSessionId).toBe(groupSessionId);

    const [sessionAfterRebook] = await adminConn.db
      .select()
      .from(groupSessions)
      .where(eq(groupSessions.id, groupSessionId!));
    expect(sessionAfterRebook?.bookedCount).toBe(12);

    // Cancelling the same already-cancelled booking a second time is idempotent (stays 12, does not drop to 11)
    const cancelledSecondTime = await cancelBooking(appConn.db, {
      tenantId,
      bookingId: firstWinner.id
    });
    expect(cancelledSecondTime?.status).toBe("cancelled");

    const [sessionAfterIdempotentCancel] = await adminConn.db
      .select()
      .from(groupSessions)
      .where(eq(groupSessions.id, groupSessionId!));
    expect(sessionAfterIdempotentCancel?.bookedCount).toBe(12);

    // Mutual exclusion: 1:1 booking on the same resource/slot must throw BookingConflictError (409)
    let crossModeError: unknown;
    try {
      await createBooking(appConn.db, {
        tenantId,
        resourceId: groupResourceId,
        serviceId,
        mode: "one_to_one",
        timeSlot: groupSlot10to11,
        customerName: "Synthetic Cross Mode Client",
        customerPhone: "+525500009102"
      });
    } catch (error: unknown) {
      crossModeError = error;
    }

    expect(crossModeError).toBeInstanceOf(BookingConflictError);
    expect((crossModeError as BookingConflictError).httpStatus).toBe(409);
  });
});
