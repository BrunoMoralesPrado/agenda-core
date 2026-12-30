import { randomUUID } from "node:crypto";
import {
  apiErrorResponseSchema,
  availabilityResponseSchema,
  bookingResponseSchema,
  tenantCatalogResponseSchema
} from "@agenda-core/api";
import { localDateTimeToUtc } from "@agenda-core/core";
import { hashIpAddress } from "@agenda-core/core/auth-server";
import {
  cancelBooking,
  createBooking,
  createDbClient,
  listBlockingBookingsForRange,
  loadRootEnvIfNeeded,
  requireDatabaseMigrationUrl,
  resources,
  services,
  tenants,
  withTenant,
  type DbConnection
} from "@agenda-core/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as getAvailability } from "../src/app/api/tenants/[slug]/availability/route";
import { POST as postBooking } from "../src/app/api/tenants/[slug]/bookings/route";
import { GET as getTenantCatalog } from "../src/app/api/tenants/[slug]/route";
import { closeWebDb, getWebDb } from "../src/lib/db";
import { resolveRateLimitSalt } from "../src/lib/rate-limit";

loadRootEnvIfNeeded();
process.env.DB_POOL_MAX = "50";

const TEST_TIMEZONE = "America/Mexico_City";
const TEST_DATE = "2026-07-15";
const TEST_CLIENT_IP = `test-tenant-api-${randomUUID()}`;

interface TestTenantFixture {
  id: string;
  slug: string;
  activeResourceId: string;
  inactiveResourceId: string;
  oneToOneServiceId: string;
  groupServiceId: string;
}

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
    body: typeof body === "string" ? body : JSON.stringify(body)
  });
}

describe("Tenant HTTP API integration (PostgreSQL app_user)", () => {
  let adminConn: DbConnection;
  let tenantA: TestTenantFixture;
  let tenantB: TestTenantFixture;
  const createdTenantIds: string[] = [];

  beforeAll(async () => {
    adminConn = createDbClient(requireDatabaseMigrationUrl(), { max: 2 });

    const suffix = randomUUID().slice(0, 8);
    const tenantAId = randomUUID();
    const tenantBId = randomUUID();
    const tenantASlug = `qa-http-a-${suffix}`;
    const tenantBSlug = `qa-http-b-${suffix}`;

    const aActiveResourceId = randomUUID();
    const aInactiveResourceId = randomUUID();
    const aOneToOneServiceId = randomUUID();
    const aGroupServiceId = randomUUID();

    const bActiveResourceId = randomUUID();
    const bInactiveResourceId = randomUUID();
    const bOneToOneServiceId = randomUUID();
    const bGroupServiceId = randomUUID();

    await adminConn.db.insert(tenants).values([
      {
        id: tenantAId,
        slug: tenantASlug,
        name: "Estudio QA HTTP A",
        timezone: TEST_TIMEZONE,
        niche: "fitness"
      },
      {
        id: tenantBId,
        slug: tenantBSlug,
        name: "Consultorio QA HTTP B",
        timezone: TEST_TIMEZONE,
        niche: "clinic"
      }
    ]);
    createdTenantIds.push(tenantAId, tenantBId);

    await withTenant(adminConn.db, tenantAId, async (tx) => {
      await tx.insert(resources).values([
        {
          id: aActiveResourceId,
          tenantId: tenantAId,
          name: "Coach Activo A",
          kind: "specialist",
          isActive: true
        },
        {
          id: aInactiveResourceId,
          tenantId: tenantAId,
          name: "Sala Inactiva A",
          kind: "room",
          isActive: false
        }
      ]);
      await tx.insert(services).values([
        {
          id: aOneToOneServiceId,
          tenantId: tenantAId,
          name: "Entrenamiento 1 a 1",
          durationMinutes: 60,
          priceCents: 45000,
          mode: "one_to_one",
          capacity: 1
        },
        {
          id: aGroupServiceId,
          tenantId: tenantAId,
          name: "Clase Grupal Demo",
          durationMinutes: 60,
          priceCents: 20000,
          mode: "group",
          capacity: 10
        }
      ]);
    });

    await withTenant(adminConn.db, tenantBId, async (tx) => {
      await tx.insert(resources).values([
        {
          id: bActiveResourceId,
          tenantId: tenantBId,
          name: "Especialista Activo B",
          kind: "specialist",
          isActive: true
        },
        {
          id: bInactiveResourceId,
          tenantId: tenantBId,
          name: "Consultorio Inactivo B",
          kind: "room",
          isActive: false
        }
      ]);
      await tx.insert(services).values([
        {
          id: bOneToOneServiceId,
          tenantId: tenantBId,
          name: "Sesión Individual B",
          durationMinutes: 60,
          priceCents: 60000,
          mode: "one_to_one",
          capacity: 1
        },
        {
          id: bGroupServiceId,
          tenantId: tenantBId,
          name: "Taller Grupal B",
          durationMinutes: 60,
          priceCents: 25000,
          mode: "group",
          capacity: 8
        }
      ]);
    });

    tenantA = {
      id: tenantAId,
      slug: tenantASlug,
      activeResourceId: aActiveResourceId,
      inactiveResourceId: aInactiveResourceId,
      oneToOneServiceId: aOneToOneServiceId,
      groupServiceId: aGroupServiceId
    };

    tenantB = {
      id: tenantBId,
      slug: tenantBSlug,
      activeResourceId: bActiveResourceId,
      inactiveResourceId: bInactiveResourceId,
      oneToOneServiceId: bOneToOneServiceId,
      groupServiceId: bGroupServiceId
    };

    // Seed one active booking (10:00-11:00) and one cancelled booking (11:00-12:00) on tenant A
    await withTenant(adminConn.db, tenantA.id, async (tx) => {
      await createBooking(tx, {
        tenantId: tenantA.id,
        resourceId: tenantA.activeResourceId,
        serviceId: tenantA.oneToOneServiceId,
        mode: "one_to_one",
        timeSlot: {
          start: localDateTimeToUtc(TEST_DATE, "10:00", TEST_TIMEZONE),
          end: localDateTimeToUtc(TEST_DATE, "11:00", TEST_TIMEZONE)
        },
        customerName: "Cliente Activo Demo",
        customerPhone: "+525500002222",
        generalNote: null
      });

      const cancelled = await createBooking(tx, {
        tenantId: tenantA.id,
        resourceId: tenantA.activeResourceId,
        serviceId: tenantA.oneToOneServiceId,
        mode: "one_to_one",
        timeSlot: {
          start: localDateTimeToUtc(TEST_DATE, "11:00", TEST_TIMEZONE),
          end: localDateTimeToUtc(TEST_DATE, "12:00", TEST_TIMEZONE)
        },
        customerName: "Cliente Cancelado Demo",
        customerPhone: "+525500003333",
        generalNote: null
      });

      await cancelBooking(tx, {
        tenantId: tenantA.id,
        bookingId: cancelled.id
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

  describe("GET /api/tenants/[slug]", () => {
    it("returns 200 with valid catalog excluding inactive resources", async () => {
      const response = await getTenantCatalog(
        new Request(`http://localhost:3000/api/tenants/${tenantA.slug}`),
        tenantContext(tenantA.slug)
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");

      const body = tenantCatalogResponseSchema.parse(await response.json());
      expect(body.tenant.id).toBe(tenantA.id);
      expect(body.tenant.slug).toBe(tenantA.slug);
      expect(body.resources.map((r) => r.id)).toEqual([
        tenantA.activeResourceId
      ]);
      expect(
        body.resources.some((r) => r.id === tenantA.inactiveResourceId)
      ).toBe(false);
      expect(body.services.length).toBe(2);
    });

    it("returns 404 NOT_FOUND for a non-existent slug", async () => {
      const response = await getTenantCatalog(
        new Request("http://localhost:3000/api/tenants/slug-inexistente-qa"),
        tenantContext("slug-inexistente-qa")
      );

      expect(response.status).toBe(404);
      const body = apiErrorResponseSchema.parse(await response.json());
      expect(body.code).toBe("NOT_FOUND");
    });
  });

  describe("GET /api/tenants/[slug]/availability", () => {
    it("returns 200 slots in America/Mexico_City excluding active bookings and ignoring cancelled bookings", async () => {
      const url = new URL(
        `http://localhost:3000/api/tenants/${tenantA.slug}/availability`
      );
      url.searchParams.set("date", TEST_DATE);
      url.searchParams.set("serviceId", tenantA.oneToOneServiceId);
      url.searchParams.set("resourceId", tenantA.activeResourceId);

      const response = await getAvailability(
        new Request(url),
        tenantContext(tenantA.slug)
      );

      expect(response.status).toBe(200);
      const body = availabilityResponseSchema.parse(await response.json());
      expect(body.timezone).toBe(TEST_TIMEZONE);
      expect(body.date).toBe(TEST_DATE);

      const localStarts = body.slots.map((slot) => slot.localStart);
      expect(localStarts).toContain("09:00");
      expect(localStarts).not.toContain("10:00");
      expect(localStarts).toContain("11:00");
    });

    it("returns 400 VALIDATION_ERROR for an invalid date", async () => {
      const url = new URL(
        `http://localhost:3000/api/tenants/${tenantA.slug}/availability`
      );
      url.searchParams.set("date", "2026-02-30");
      url.searchParams.set("serviceId", tenantA.oneToOneServiceId);
      url.searchParams.set("resourceId", tenantA.activeResourceId);

      const response = await getAvailability(
        new Request(url),
        tenantContext(tenantA.slug)
      );

      expect(response.status).toBe(400);
      const body = apiErrorResponseSchema.parse(await response.json());
      expect(body.code).toBe("VALIDATION_ERROR");
    });

    it("returns 404 NOT_FOUND for non-existent slug", async () => {
      const url = new URL(
        "http://localhost:3000/api/tenants/slug-inexistente-qa/availability"
      );
      url.searchParams.set("date", TEST_DATE);
      url.searchParams.set("serviceId", tenantA.oneToOneServiceId);
      url.searchParams.set("resourceId", tenantA.activeResourceId);

      const response = await getAvailability(
        new Request(url),
        tenantContext("slug-inexistente-qa")
      );

      expect(response.status).toBe(404);
      const body = apiErrorResponseSchema.parse(await response.json());
      expect(body.code).toBe("NOT_FOUND");
    });

    it("returns 404 NOT_FOUND when serviceId or resourceId belongs to another tenant", async () => {
      const urlWithForeignResource = new URL(
        `http://localhost:3000/api/tenants/${tenantA.slug}/availability`
      );
      urlWithForeignResource.searchParams.set("date", TEST_DATE);
      urlWithForeignResource.searchParams.set(
        "serviceId",
        tenantA.oneToOneServiceId
      );
      urlWithForeignResource.searchParams.set(
        "resourceId",
        tenantB.activeResourceId
      );

      const resForeignResource = await getAvailability(
        new Request(urlWithForeignResource),
        tenantContext(tenantA.slug)
      );
      expect(resForeignResource.status).toBe(404);
      expect(
        apiErrorResponseSchema.parse(await resForeignResource.json()).code
      ).toBe("NOT_FOUND");

      const urlWithForeignService = new URL(
        `http://localhost:3000/api/tenants/${tenantA.slug}/availability`
      );
      urlWithForeignService.searchParams.set("date", TEST_DATE);
      urlWithForeignService.searchParams.set(
        "serviceId",
        tenantB.oneToOneServiceId
      );
      urlWithForeignService.searchParams.set(
        "resourceId",
        tenantA.activeResourceId
      );

      const resForeignService = await getAvailability(
        new Request(urlWithForeignService),
        tenantContext(tenantA.slug)
      );
      expect(resForeignService.status).toBe(404);
      expect(
        apiErrorResponseSchema.parse(await resForeignService.json()).code
      ).toBe("NOT_FOUND");
    });
  });

  describe("POST /api/tenants/[slug]/bookings", () => {
    it("creates a booking and returns 201 Created matching bookingResponseSchema", async () => {
      const start = localDateTimeToUtc(TEST_DATE, "12:00", TEST_TIMEZONE);
      const end = localDateTimeToUtc(TEST_DATE, "13:00", TEST_TIMEZONE);

      const response = await postBooking(
        buildPostRequest(tenantA.slug, {
          serviceId: tenantA.oneToOneServiceId,
          resourceId: tenantA.activeResourceId,
          startAt: start.toISOString(),
          endAt: end.toISOString(),
          customerName: "Andrea Demo",
          customerPhone: "+525500005678",
          generalNote: "Primera visita al estudio"
        }),
        tenantContext(tenantA.slug)
      );

      expect(response.status).toBe(201);
      const body = bookingResponseSchema.parse(await response.json());
      expect(body.tenantId).toBe(tenantA.id);
      expect(body.resourceId).toBe(tenantA.activeResourceId);
      expect(body.serviceId).toBe(tenantA.oneToOneServiceId);
      expect(body.mode).toBe("one_to_one");
      expect(body.status).toBe("pending");
      expect(body.startAt).toBe(start.toISOString());
      expect(body.endAt).toBe(end.toISOString());
    });

    it("returns 400 VALIDATION_ERROR for malformed JSON, invalid phone, and clinical term in generalNote", async () => {
      const start = localDateTimeToUtc(TEST_DATE, "13:00", TEST_TIMEZONE);
      const end = localDateTimeToUtc(TEST_DATE, "14:00", TEST_TIMEZONE);

      const malformedRes = await postBooking(
        buildPostRequest(tenantA.slug, "{invalid-json"),
        tenantContext(tenantA.slug)
      );
      expect(malformedRes.status).toBe(400);
      expect(
        apiErrorResponseSchema.parse(await malformedRes.json()).code
      ).toBe("VALIDATION_ERROR");

      const badPhoneRes = await postBooking(
        buildPostRequest(tenantA.slug, {
          serviceId: tenantA.oneToOneServiceId,
          resourceId: tenantA.activeResourceId,
          startAt: start.toISOString(),
          endAt: end.toISOString(),
          customerName: "Andrea Demo",
          customerPhone: "123"
        }),
        tenantContext(tenantA.slug)
      );
      expect(badPhoneRes.status).toBe(400);
      expect(
        apiErrorResponseSchema.parse(await badPhoneRes.json()).code
      ).toBe("VALIDATION_ERROR");

      const clinicalNoteRes = await postBooking(
        buildPostRequest(tenantA.slug, {
          serviceId: tenantA.oneToOneServiceId,
          resourceId: tenantA.activeResourceId,
          startAt: start.toISOString(),
          endAt: end.toISOString(),
          customerName: "Andrea Demo",
          customerPhone: "+525500005678",
          generalNote: "Traigo mi diagnostico previo"
        }),
        tenantContext(tenantA.slug)
      );
      expect(clinicalNoteRes.status).toBe(400);
      expect(
        apiErrorResponseSchema.parse(await clinicalNoteRes.json()).code
      ).toBe("VALIDATION_ERROR");
    });

    it("returns 400 INVALID_TIME_SLOT when duration does not match service.durationMinutes", async () => {
      const start = localDateTimeToUtc(TEST_DATE, "13:00", TEST_TIMEZONE);
      const end = localDateTimeToUtc(TEST_DATE, "13:30", TEST_TIMEZONE);

      const response = await postBooking(
        buildPostRequest(tenantA.slug, {
          serviceId: tenantA.oneToOneServiceId,
          resourceId: tenantA.activeResourceId,
          startAt: start.toISOString(),
          endAt: end.toISOString(),
          customerName: "Andrea Demo",
          customerPhone: "+525500005678"
        }),
        tenantContext(tenantA.slug)
      );

      expect(response.status).toBe(400);
      expect(
        apiErrorResponseSchema.parse(await response.json()).code
      ).toBe("INVALID_TIME_SLOT");
    });

    it("returns 201 and creates a group booking when service is group", async () => {
      const start = localDateTimeToUtc(TEST_DATE, "13:00", TEST_TIMEZONE);
      const end = localDateTimeToUtc(TEST_DATE, "14:00", TEST_TIMEZONE);

      const response = await postBooking(
        buildPostRequest(tenantA.slug, {
          serviceId: tenantA.groupServiceId,
          resourceId: tenantA.activeResourceId,
          startAt: start.toISOString(),
          endAt: end.toISOString(),
          customerName: "Andrea Demo",
          customerPhone: "+525500005678"
        }),
        tenantContext(tenantA.slug)
      );

      expect(response.status).toBe(201);
      const body = bookingResponseSchema.parse(await response.json());
      expect(body.mode).toBe("group");
      expect(body.status).toBe("pending");
      expect(body.serviceId).toBe(tenantA.groupServiceId);
    });

    it("ignores forged mode='group' for one_to_one service and rejects overlapping second booking with 409", async () => {
      const start = localDateTimeToUtc(TEST_DATE, "14:00", TEST_TIMEZONE);
      const end = localDateTimeToUtc(TEST_DATE, "15:00", TEST_TIMEZONE);

      const firstRes = await postBooking(
        buildPostRequest(tenantA.slug, {
          serviceId: tenantA.oneToOneServiceId,
          resourceId: tenantA.activeResourceId,
          mode: "group",
          startAt: start.toISOString(),
          endAt: end.toISOString(),
          customerName: "Primer Cliente",
          customerPhone: "+525500000001"
        }),
        tenantContext(tenantA.slug)
      );

      expect(firstRes.status).toBe(201);
      const firstBody = bookingResponseSchema.parse(await firstRes.json());
      expect(firstBody.mode).toBe("one_to_one");

      const secondRes = await postBooking(
        buildPostRequest(tenantA.slug, {
          serviceId: tenantA.oneToOneServiceId,
          resourceId: tenantA.activeResourceId,
          mode: "group",
          startAt: start.toISOString(),
          endAt: end.toISOString(),
          customerName: "Segundo Cliente",
          customerPhone: "+525500000002"
        }),
        tenantContext(tenantA.slug)
      );

      expect(secondRes.status).toBe(409);
      expect(
        apiErrorResponseSchema.parse(await secondRes.json()).code
      ).toBe("BOOKING_CONFLICT");
    });

    it("returns 404 NOT_FOUND for cross-tenant resourceId", async () => {
      const start = localDateTimeToUtc(TEST_DATE, "15:00", TEST_TIMEZONE);
      const end = localDateTimeToUtc(TEST_DATE, "16:00", TEST_TIMEZONE);

      const response = await postBooking(
        buildPostRequest(tenantA.slug, {
          serviceId: tenantA.oneToOneServiceId,
          resourceId: tenantB.activeResourceId,
          startAt: start.toISOString(),
          endAt: end.toISOString(),
          customerName: "Cross Tenant Attempt",
          customerPhone: "+525500000099"
        }),
        tenantContext(tenantA.slug)
      );

      expect(response.status).toBe(404);
      expect(
        apiErrorResponseSchema.parse(await response.json()).code
      ).toBe("NOT_FOUND");
    });

    it("handles 50-way concurrent HTTP POSTs: exactly 1 x 201, 49 x 409 BOOKING_CONFLICT, 0 x 500, and 1 DB row", async () => {
      const start = localDateTimeToUtc(TEST_DATE, "16:00", TEST_TIMEZONE);
      const end = localDateTimeToUtc(TEST_DATE, "17:00", TEST_TIMEZONE);

      const requests = Array.from({ length: 50 }, (_, index) =>
        postBooking(
          buildPostRequest(tenantA.slug, {
            serviceId: tenantA.oneToOneServiceId,
            resourceId: tenantA.activeResourceId,
            startAt: start.toISOString(),
            endAt: end.toISOString(),
            customerName: `Concurrent User ${index + 1}`,
            customerPhone: `+52550000${String(index).padStart(4, "0")}`
          }),
          tenantContext(tenantA.slug)
        )
      );

      const settled = await Promise.allSettled(requests);
      expect(settled.every((r) => r.status === "fulfilled")).toBe(true);

      let createdCount = 0;
      let conflictCount = 0;
      let serverErrorCount = 0;

      for (const result of settled) {
        if (result.status !== "fulfilled") {
          continue;
        }
        const res = result.value;
        if (res.status === 201) {
          bookingResponseSchema.parse(await res.json());
          createdCount += 1;
        } else if (res.status === 409) {
          const errBody = apiErrorResponseSchema.parse(await res.json());
          expect(errBody.code).toBe("BOOKING_CONFLICT");
          conflictCount += 1;
        } else if (res.status >= 500) {
          serverErrorCount += 1;
        }
      }

      expect(createdCount).toBe(1);
      expect(conflictCount).toBe(49);
      expect(serverErrorCount).toBe(0);

      const persisted = await withTenant(getWebDb(), tenantA.id, (tx) =>
        listBlockingBookingsForRange(tx, {
          tenantId: tenantA.id,
          resourceId: tenantA.activeResourceId,
          rangeStart: start,
          rangeEnd: end
        })
      );
      expect(persisted).toHaveLength(1);
    });
  });
});
