import { randomUUID } from "node:crypto";
import {
  apiErrorResponseSchema,
  availabilityResponseSchema,
  bookingResponseSchema,
  type AvailabilityEvent
} from "@agenda-core/api";
import { localDateTimeToUtc } from "@agenda-core/core";
import { hashIpAddress } from "@agenda-core/core/auth-server";
import {
  createDbClient,
  loadRootEnvIfNeeded,
  requireDatabaseMigrationUrl,
  resources,
  scheduleBlocks,
  services,
  tenants,
  withTenant,
  workingSchedules,
  type DbConnection
} from "@agenda-core/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as getAvailability } from "../src/app/api/tenants/[slug]/availability/route";
import { POST as postBooking } from "../src/app/api/tenants/[slug]/bookings/route";
import { subscribeAvailabilityEvents } from "../src/lib/availability-events";
import { closeWebDb } from "../src/lib/db";
import { resolveRateLimitSalt } from "../src/lib/rate-limit";

loadRootEnvIfNeeded();
process.env.DB_POOL_MAX = "5";

const TEST_TIMEZONE = "America/Mexico_City";
// 2026-07-13 is Monday (dayOfWeek = 1); 2026-07-12 is Sunday (dayOfWeek = 0).
const MONDAY_DATE = "2026-07-13";
const SUNDAY_DATE = "2026-07-12";
const TEST_CLIENT_IP = `test-group-sched-${randomUUID()}`;

function tenantContext(slug: string) {
  return { params: Promise.resolve({ slug }) };
}

function buildPostRequest(slug: string, body: unknown): Request {
  return new Request(`http://localhost:3000/api/tenants/${slug}/bookings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": TEST_CLIENT_IP
    },
    body: JSON.stringify(body)
  });
}

function buildAvailabilityRequest(params: {
  slug: string;
  date: string;
  serviceId: string;
  resourceId: string;
}): Request {
  const url = new URL(
    `http://localhost:3000/api/tenants/${params.slug}/availability`
  );
  url.searchParams.set("date", params.date);
  url.searchParams.set("serviceId", params.serviceId);
  url.searchParams.set("resourceId", params.resourceId);
  return new Request(url.toString());
}

describe("Group bookings and working schedules HTTP API integration", () => {
  let adminConn: DbConnection;
  const createdTenantIds: string[] = [];

  let tenantId: string;
  let tenantSlug: string;
  let resourceId: string;
  let oneToOneServiceId: string;
  let groupServiceId: string;

  beforeAll(async () => {
    adminConn = createDbClient(requireDatabaseMigrationUrl(), { max: 5 });

    const suffix = randomUUID().slice(0, 8);
    tenantId = randomUUID();
    tenantSlug = `qa-sched-${suffix}`;
    resourceId = randomUUID();
    oneToOneServiceId = randomUUID();
    groupServiceId = randomUUID();

    await adminConn.db.insert(tenants).values({
      id: tenantId,
      slug: tenantSlug,
      name: "Estudio QA Horarios y Grupos",
      timezone: TEST_TIMEZONE,
      niche: "fitness"
    });
    createdTenantIds.push(tenantId);

    await withTenant(adminConn.db, tenantId, async (tx) => {
      await tx.insert(resources).values({
        id: resourceId,
        tenantId,
        name: "Sala Principal QA",
        kind: "room",
        isActive: true
      });

      await tx.insert(services).values([
        {
          id: oneToOneServiceId,
          tenantId,
          name: "Sesion Privada QA",
          durationMinutes: 60,
          priceCents: 40000,
          mode: "one_to_one",
          capacity: 1
        },
        {
          id: groupServiceId,
          tenantId,
          name: "Clase Grupal QA",
          durationMinutes: 60,
          priceCents: 20000,
          mode: "group",
          capacity: 2
        }
      ]);

      // Monday (dayOfWeek = 1) split shifts: 09:00-11:00 and 13:00-15:00.
      // Sunday (dayOfWeek = 0) has no working_schedules rows (closed).
      await tx.insert(workingSchedules).values([
        {
          tenantId,
          resourceId,
          dayOfWeek: 1,
          startTime: "09:00",
          endTime: "11:00",
          isActive: true
        },
        {
          tenantId,
          resourceId,
          dayOfWeek: 1,
          startTime: "13:00",
          endTime: "15:00",
          isActive: true
        }
      ]);

      // Schedule block on Monday 13:00-14:00.
      await tx.insert(scheduleBlocks).values({
        tenantId,
        resourceId,
        blockSlot: {
          start: localDateTimeToUtc(MONDAY_DATE, "13:00", TEST_TIMEZONE),
          end: localDateTimeToUtc(MONDAY_DATE, "14:00", TEST_TIMEZONE)
        },
        reason: "Mantenimiento de sala QA"
      });
    });
  });

  afterAll(async () => {
    try {
      if (createdTenantIds.length > 0) {
        await adminConn.pool.query(
          "DELETE FROM bookings WHERE tenant_id = ANY($1::uuid[])",
          [createdTenantIds]
        );
        await adminConn.pool.query(
          "DELETE FROM group_sessions WHERE tenant_id = ANY($1::uuid[])",
          [createdTenantIds]
        );
        await adminConn.pool.query(
          "DELETE FROM tenants WHERE id = ANY($1::uuid[])",
          [createdTenantIds]
        );
      }
      const ipHash = hashIpAddress(TEST_CLIENT_IP, resolveRateLimitSalt());
      await adminConn.pool.query(
        "DELETE FROM rate_limit_buckets WHERE bucket_key LIKE $1",
        [`%:${ipHash}%`]
      );
    } finally {
      await closeWebDb();
      await adminConn.pool.end();
    }
  });

  describe("GET /api/tenants/[slug]/availability with working_schedules and schedule_blocks", () => {
    it("respects split shifts and schedule_block on Monday", async () => {
      const response = await getAvailability(
        buildAvailabilityRequest({
          slug: tenantSlug,
          date: MONDAY_DATE,
          serviceId: oneToOneServiceId,
          resourceId
        }),
        tenantContext(tenantSlug)
      );

      expect(response.status).toBe(200);
      const body = availabilityResponseSchema.parse(await response.json());
      expect(body.slots.map((slot) => slot.localStart)).toEqual([
        "09:00",
        "10:00",
        "14:00"
      ]);
    });

    it("returns empty slots on closed Sunday", async () => {
      const response = await getAvailability(
        buildAvailabilityRequest({
          slug: tenantSlug,
          date: SUNDAY_DATE,
          serviceId: oneToOneServiceId,
          resourceId
        }),
        tenantContext(tenantSlug)
      );

      expect(response.status).toBe(200);
      const body = availabilityResponseSchema.parse(await response.json());
      expect(body.slots).toEqual([]);
    });
  });

  describe("POST /api/tenants/[slug]/bookings schedule enforcement", () => {
    it("returns 400 INVALID_TIME_SLOT on closed day, outside working hours, or inside schedule_block", async () => {
      const closedDayRes = await postBooking(
        buildPostRequest(tenantSlug, {
          serviceId: oneToOneServiceId,
          resourceId,
          startAt: localDateTimeToUtc(
            SUNDAY_DATE,
            "10:00",
            TEST_TIMEZONE
          ).toISOString(),
          endAt: localDateTimeToUtc(
            SUNDAY_DATE,
            "11:00",
            TEST_TIMEZONE
          ).toISOString(),
          customerName: "Cliente Domingo",
          customerPhone: "+525500008101"
        }),
        tenantContext(tenantSlug)
      );
      expect(closedDayRes.status).toBe(400);
      expect(
        apiErrorResponseSchema.parse(await closedDayRes.json()).code
      ).toBe("INVALID_TIME_SLOT");

      const outsideShiftRes = await postBooking(
        buildPostRequest(tenantSlug, {
          serviceId: oneToOneServiceId,
          resourceId,
          startAt: localDateTimeToUtc(
            MONDAY_DATE,
            "11:00",
            TEST_TIMEZONE
          ).toISOString(),
          endAt: localDateTimeToUtc(
            MONDAY_DATE,
            "12:00",
            TEST_TIMEZONE
          ).toISOString(),
          customerName: "Cliente Fuera de Turno",
          customerPhone: "+525500008102"
        }),
        tenantContext(tenantSlug)
      );
      expect(outsideShiftRes.status).toBe(400);
      expect(
        apiErrorResponseSchema.parse(await outsideShiftRes.json()).code
      ).toBe("INVALID_TIME_SLOT");

      const blockedRes = await postBooking(
        buildPostRequest(tenantSlug, {
          serviceId: oneToOneServiceId,
          resourceId,
          startAt: localDateTimeToUtc(
            MONDAY_DATE,
            "13:00",
            TEST_TIMEZONE
          ).toISOString(),
          endAt: localDateTimeToUtc(
            MONDAY_DATE,
            "14:00",
            TEST_TIMEZONE
          ).toISOString(),
          customerName: "Cliente Bloqueado",
          customerPhone: "+525500008103"
        }),
        tenantContext(tenantSlug)
      );
      expect(blockedRes.status).toBe(400);
      expect(
        apiErrorResponseSchema.parse(await blockedRes.json()).code
      ).toBe("INVALID_TIME_SLOT");
    });
  });

  describe("Group booking HTTP flow (capacity = 2)", () => {
    it("decrements remainingSpots, hides full slot, emits slot_occupied on capacity, and rejects 3rd booking with 409", async () => {
      const slotStart = localDateTimeToUtc(MONDAY_DATE, "09:00", TEST_TIMEZONE);
      const slotEnd = localDateTimeToUtc(MONDAY_DATE, "10:00", TEST_TIMEZONE);

      const initialAvailRes = await getAvailability(
        buildAvailabilityRequest({
          slug: tenantSlug,
          date: MONDAY_DATE,
          serviceId: groupServiceId,
          resourceId
        }),
        tenantContext(tenantSlug)
      );
      expect(initialAvailRes.status).toBe(200);
      const initialAvail = availabilityResponseSchema.parse(
        await initialAvailRes.json()
      );
      const initialSlot = initialAvail.slots.find((s) => s.localStart === "09:00");
      expect(initialSlot?.remainingSpots).toBe(2);

      const receivedEvents: AvailabilityEvent[] = [];
      const unsubscribe = subscribeAvailabilityEvents(tenantSlug, (event) => {
        receivedEvents.push(event);
      });

      try {
        const firstRes = await postBooking(
          buildPostRequest(tenantSlug, {
            serviceId: groupServiceId,
            resourceId,
            startAt: slotStart.toISOString(),
            endAt: slotEnd.toISOString(),
            customerName: "Alumno Uno QA",
            customerPhone: "+525500008201"
          }),
          tenantContext(tenantSlug)
        );
        expect(firstRes.status).toBe(201);
        const firstBooking = bookingResponseSchema.parse(await firstRes.json());
        expect(firstBooking.mode).toBe("group");
        expect(receivedEvents).toHaveLength(0);

        const midAvailRes = await getAvailability(
          buildAvailabilityRequest({
            slug: tenantSlug,
            date: MONDAY_DATE,
            serviceId: groupServiceId,
            resourceId
          }),
          tenantContext(tenantSlug)
        );
        expect(midAvailRes.status).toBe(200);
        const midAvail = availabilityResponseSchema.parse(
          await midAvailRes.json()
        );
        const midSlot = midAvail.slots.find((s) => s.localStart === "09:00");
        expect(midSlot?.remainingSpots).toBe(1);

        const secondRes = await postBooking(
          buildPostRequest(tenantSlug, {
            serviceId: groupServiceId,
            resourceId,
            startAt: slotStart.toISOString(),
            endAt: slotEnd.toISOString(),
            customerName: "Alumno Dos QA",
            customerPhone: "+525500008202"
          }),
          tenantContext(tenantSlug)
        );
        expect(secondRes.status).toBe(201);
        const secondBooking = bookingResponseSchema.parse(
          await secondRes.json()
        );
        expect(secondBooking.mode).toBe("group");

        expect(receivedEvents).toHaveLength(1);
        expect(receivedEvents[0]?.type).toBe("slot_occupied");
        expect(receivedEvents[0]?.tenantSlug).toBe(tenantSlug);
        expect(receivedEvents[0]?.resourceId).toBe(resourceId);

        const fullAvailRes = await getAvailability(
          buildAvailabilityRequest({
            slug: tenantSlug,
            date: MONDAY_DATE,
            serviceId: groupServiceId,
            resourceId
          }),
          tenantContext(tenantSlug)
        );
        expect(fullAvailRes.status).toBe(200);
        const fullAvail = availabilityResponseSchema.parse(
          await fullAvailRes.json()
        );
        expect(fullAvail.slots.find((s) => s.localStart === "09:00")).toBeUndefined();

        const thirdRes = await postBooking(
          buildPostRequest(tenantSlug, {
            serviceId: groupServiceId,
            resourceId,
            startAt: slotStart.toISOString(),
            endAt: slotEnd.toISOString(),
            customerName: "Alumno Tres QA",
            customerPhone: "+525500008203"
          }),
          tenantContext(tenantSlug)
        );
        expect(thirdRes.status).toBe(409);
      } finally {
        unsubscribe();
      }
    });
  });
});
