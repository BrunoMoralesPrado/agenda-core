import { randomUUID } from "node:crypto";
import {
  adminBookingsResponseSchema,
  adminResourceSchema,
  adminScheduleBlockSchema,
  adminSchedulesResponseSchema,
  adminServiceSchema,
  adminSessionResponseSchema,
  apiErrorResponseSchema,
  availabilityResponseSchema,
  bookingResponseSchema,
  type AvailabilityEvent
} from "@agenda-core/api";
import { localDateTimeToUtc } from "@agenda-core/core";
import { hashIpAddress, hashPassword } from "@agenda-core/core/auth-server";
import {
  createBooking,
  createDbClient,
  createTenantUser,
  loadRootEnvIfNeeded,
  requireDatabaseMigrationUrl,
  resources,
  services,
  tenants,
  withTenant,
  type DbConnection
} from "@agenda-core/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as postAdminLogin } from "../src/app/api/admin/auth/login/route";
import { POST as postAdminLogout } from "../src/app/api/admin/auth/logout/route";
import { GET as getAdminMe } from "../src/app/api/admin/auth/me/route";
import { POST as postCancelBooking } from "../src/app/api/admin/tenants/[slug]/bookings/[bookingId]/cancel/route";
import { POST as postConfirmBooking } from "../src/app/api/admin/tenants/[slug]/bookings/[bookingId]/confirm/route";
import { GET as getAdminBookings } from "../src/app/api/admin/tenants/[slug]/bookings/route";
import { PATCH as patchAdminResource } from "../src/app/api/admin/tenants/[slug]/resources/[resourceId]/route";
import {
  GET as getAdminResources,
  POST as postAdminResource
} from "../src/app/api/admin/tenants/[slug]/resources/route";
import { DELETE as deleteAdminScheduleBlock } from "../src/app/api/admin/tenants/[slug]/schedule-blocks/[blockId]/route";
import { POST as postAdminScheduleBlock } from "../src/app/api/admin/tenants/[slug]/schedule-blocks/route";
import {
  GET as getAdminSchedules,
  PUT as putAdminSchedules
} from "../src/app/api/admin/tenants/[slug]/schedules/route";
import { PATCH as patchAdminService } from "../src/app/api/admin/tenants/[slug]/services/[serviceId]/route";
import {
  GET as getAdminServices,
  POST as postAdminService
} from "../src/app/api/admin/tenants/[slug]/services/route";
import { GET as getPublicAvailability } from "../src/app/api/tenants/[slug]/availability/route";
import { ADMIN_SESSION_COOKIE_NAME } from "../src/lib/admin-auth";
import { subscribeAvailabilityEvents } from "../src/lib/availability-events";
import { closeWebDb } from "../src/lib/db";
import { resolveRateLimitSalt } from "../src/lib/rate-limit";

loadRootEnvIfNeeded();
process.env.DB_POOL_MAX = "5";

const TEST_TIMEZONE = "America/Mexico_City";
// 2026-07-15 is a Wednesday (dayOfWeek = 3)
const TEST_DATE = "2026-07-15";
const TEST_WEEK_FROM = "2026-07-13";
const TEST_WEEK_TO = "2026-07-19";
const ADMIN_PASSWORD = "DemoAdminPassword2026!";
const TEST_CLIENT_IP = `test-admin-api-${randomUUID()}`;

interface AdminTenantFixture {
  id: string;
  slug: string;
  adminEmail: string;
  resourceId: string;
  serviceId: string;
  pendingBookingId: string;
}

function tenantContext(slug: string) {
  return { params: Promise.resolve({ slug }) };
}

function bookingContext(slug: string, bookingId: string) {
  return { params: Promise.resolve({ slug, bookingId }) };
}

function resourceContext(slug: string, resourceId: string) {
  return { params: Promise.resolve({ slug, resourceId }) };
}

function serviceContext(slug: string, serviceId: string) {
  return { params: Promise.resolve({ slug, serviceId }) };
}

function blockContext(slug: string, blockId: string) {
  return { params: Promise.resolve({ slug, blockId }) };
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
  path: string,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  options: {
    cookie?: string;
    body?: unknown;
    origin?: string;
  } = {}
): Request {
  const headers = new Headers();
  headers.set("x-forwarded-for", TEST_CLIENT_IP);
  if (options.cookie) {
    headers.set("Cookie", options.cookie);
  }
  if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  if (options.origin) {
    headers.set("Origin", options.origin);
  }

  return new Request(`http://localhost:3000${path}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
}

describe("Admin HTTP API integration (PostgreSQL 16 + RLS)", () => {
  let adminConn: DbConnection;
  let tenantA: AdminTenantFixture;
  let tenantB: AdminTenantFixture;
  let sessionCookieA = "";
  const createdTenantIds: string[] = [];

  beforeAll(async () => {
    adminConn = createDbClient(requireDatabaseMigrationUrl(), { max: 5 });

    const suffix = randomUUID().slice(0, 8);
    const tenantAId = randomUUID();
    const tenantBId = randomUUID();
    const tenantASlug = `qa-admin-a-${suffix}`;
    const tenantBSlug = `qa-admin-b-${suffix}`;

    const aResourceId = randomUUID();
    const aServiceId = randomUUID();
    const bResourceId = randomUUID();
    const bServiceId = randomUUID();

    const adminEmailA = `admin-a-${suffix}@demo.example`;
    const adminEmailB = `admin-b-${suffix}@demo.example`;

    await adminConn.db.insert(tenants).values([
      {
        id: tenantAId,
        slug: tenantASlug,
        name: "Estudio Admin QA A",
        timezone: TEST_TIMEZONE,
        niche: "fitness"
      },
      {
        id: tenantBId,
        slug: tenantBSlug,
        name: "Consultorio Admin QA B",
        timezone: TEST_TIMEZONE,
        niche: "clinic"
      }
    ]);
    createdTenantIds.push(tenantAId, tenantBId);

    const passwordHash = hashPassword(ADMIN_PASSWORD);

    const pendingBookingAId = await withTenant(
      adminConn.db,
      tenantAId,
      async (tx) => {
        await createTenantUser(tx, {
          tenantId: tenantAId,
          email: adminEmailA,
          displayName: "Admin A Demo",
          passwordHash,
          role: "owner"
        });

        await tx.insert(resources).values({
          id: aResourceId,
          tenantId: tenantAId,
          name: "Coach QA A",
          kind: "specialist",
          isActive: true
        });

        await tx.insert(services).values({
          id: aServiceId,
          tenantId: tenantAId,
          name: "Entrenamiento 1 a 1 QA",
          durationMinutes: 60,
          priceCents: 45000,
          mode: "one_to_one",
          capacity: 1
        });

        const booking = await createBooking(tx, {
          tenantId: tenantAId,
          resourceId: aResourceId,
          serviceId: aServiceId,
          timeSlot: {
            start: localDateTimeToUtc(TEST_DATE, "10:00", TEST_TIMEZONE),
            end: localDateTimeToUtc(TEST_DATE, "11:00", TEST_TIMEZONE)
          },
          customerName: "Cliente Demo A",
          customerPhone: "+525500001001",
          generalNote: "Reserva inicial pendiente",
          status: "pending",
          expiresAt: new Date(Date.now() + 60 * 60 * 1000)
        });

        return booking.id;
      }
    );

    const pendingBookingBId = await withTenant(
      adminConn.db,
      tenantBId,
      async (tx) => {
        await createTenantUser(tx, {
          tenantId: tenantBId,
          email: adminEmailB,
          displayName: "Admin B Demo",
          passwordHash,
          role: "owner"
        });

        await tx.insert(resources).values({
          id: bResourceId,
          tenantId: tenantBId,
          name: "Especialista QA B",
          kind: "specialist",
          isActive: true
        });

        await tx.insert(services).values({
          id: bServiceId,
          tenantId: tenantBId,
          name: "Consulta QA B",
          durationMinutes: 60,
          priceCents: 60000,
          mode: "one_to_one",
          capacity: 1
        });

        const booking = await createBooking(tx, {
          tenantId: tenantBId,
          resourceId: bResourceId,
          serviceId: bServiceId,
          timeSlot: {
            start: localDateTimeToUtc(TEST_DATE, "12:00", TEST_TIMEZONE),
            end: localDateTimeToUtc(TEST_DATE, "13:00", TEST_TIMEZONE)
          },
          customerName: "Cliente Demo B",
          customerPhone: "+525500001002",
          status: "pending",
          expiresAt: new Date(Date.now() + 60 * 60 * 1000)
        });

        return booking.id;
      }
    );

    tenantA = {
      id: tenantAId,
      slug: tenantASlug,
      adminEmail: adminEmailA,
      resourceId: aResourceId,
      serviceId: aServiceId,
      pendingBookingId: pendingBookingAId
    };

    tenantB = {
      id: tenantBId,
      slug: tenantBSlug,
      adminEmail: adminEmailB,
      resourceId: bResourceId,
      serviceId: bServiceId,
      pendingBookingId: pendingBookingBId
    };
  });

  afterAll(async () => {
    try {
      if (createdTenantIds.length > 0 && adminConn) {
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
      if (adminConn) {
        const ipHash = hashIpAddress(TEST_CLIENT_IP, resolveRateLimitSalt());
        await adminConn.pool.query(
          "DELETE FROM rate_limit_buckets WHERE bucket_key LIKE $1",
          [`%:${ipHash}%`]
        );
      }
    } finally {
      await closeWebDb();
      if (adminConn) {
        await adminConn.pool.end();
      }
    }
  });

  it("POST /api/admin/auth/login devuelve 401 genérico ante credenciales inválidas y 200 con cookie HttpOnly + SameSite=Lax al iniciar sesión", async () => {
    const wrongPasswordRes = await postAdminLogin(
      buildJsonRequest("/api/admin/auth/login", "POST", {
        body: {
          tenantSlug: tenantA.slug,
          email: tenantA.adminEmail,
          password: "WrongPassword999!"
        }
      })
    );
    expect(wrongPasswordRes.status).toBe(401);
    const wrongPasswordBody = apiErrorResponseSchema.parse(
      await wrongPasswordRes.json()
    );

    const wrongEmailRes = await postAdminLogin(
      buildJsonRequest("/api/admin/auth/login", "POST", {
        body: {
          tenantSlug: tenantA.slug,
          email: "no-existe@demo.example",
          password: ADMIN_PASSWORD
        }
      })
    );
    expect(wrongEmailRes.status).toBe(401);
    const wrongEmailBody = apiErrorResponseSchema.parse(
      await wrongEmailRes.json()
    );

    const wrongSlugRes = await postAdminLogin(
      buildJsonRequest("/api/admin/auth/login", "POST", {
        body: {
          tenantSlug: "negocio-inexistente-qa",
          email: tenantA.adminEmail,
          password: ADMIN_PASSWORD
        }
      })
    );
    expect(wrongSlugRes.status).toBe(401);
    const wrongSlugBody = apiErrorResponseSchema.parse(
      await wrongSlugRes.json()
    );

    expect(wrongPasswordBody.message).toBe(wrongEmailBody.message);
    expect(wrongEmailBody.message).toBe(wrongSlugBody.message);

    const loginRes = await postAdminLogin(
      buildJsonRequest("/api/admin/auth/login", "POST", {
        body: {
          tenantSlug: tenantA.slug,
          email: tenantA.adminEmail,
          password: ADMIN_PASSWORD
        }
      })
    );
    expect(loginRes.status).toBe(200);

    const setCookie = loginRes.headers.get("set-cookie");
    expect(setCookie).toBeTruthy();
    expect(setCookie).toContain(`${ADMIN_SESSION_COOKIE_NAME}=`);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");

    const loginBody = adminSessionResponseSchema.parse(await loginRes.json());
    expect(loginBody.tenant.slug).toBe(tenantA.slug);
    expect(loginBody.user.email).toBe(tenantA.adminEmail);

    sessionCookieA = extractCookiePair(setCookie);
  });

  it("GET /api/admin/auth/me devuelve 401 sin cookie y 200 con cookie válida", async () => {
    const unauthRes = await getAdminMe(
      buildJsonRequest("/api/admin/auth/me", "GET")
    );
    expect(unauthRes.status).toBe(401);

    const authRes = await getAdminMe(
      buildJsonRequest("/api/admin/auth/me", "GET", { cookie: sessionCookieA })
    );
    expect(authRes.status).toBe(200);
    const payload = adminSessionResponseSchema.parse(await authRes.json());
    expect(payload.tenant.slug).toBe(tenantA.slug);
  });

  it("bloquea acceso cross-tenant (sesión de Tenant A sobre Tenant B) con 403 FORBIDDEN en todos los endpoints", async () => {
    const crossChecks = await Promise.all([
      getAdminBookings(
        buildJsonRequest(
          `/api/admin/tenants/${tenantB.slug}/bookings?from=${TEST_DATE}&to=${TEST_DATE}`,
          "GET",
          { cookie: sessionCookieA }
        ),
        tenantContext(tenantB.slug)
      ),
      postConfirmBooking(
        buildJsonRequest(
          `/api/admin/tenants/${tenantB.slug}/bookings/${tenantB.pendingBookingId}/confirm`,
          "POST",
          { cookie: sessionCookieA }
        ),
        bookingContext(tenantB.slug, tenantB.pendingBookingId)
      ),
      postCancelBooking(
        buildJsonRequest(
          `/api/admin/tenants/${tenantB.slug}/bookings/${tenantB.pendingBookingId}/cancel`,
          "POST",
          { cookie: sessionCookieA }
        ),
        bookingContext(tenantB.slug, tenantB.pendingBookingId)
      ),
      getAdminResources(
        buildJsonRequest(
          `/api/admin/tenants/${tenantB.slug}/resources`,
          "GET",
          { cookie: sessionCookieA }
        ),
        tenantContext(tenantB.slug)
      ),
      postAdminResource(
        buildJsonRequest(
          `/api/admin/tenants/${tenantB.slug}/resources`,
          "POST",
          {
            cookie: sessionCookieA,
            body: { name: "Recurso Intruso", kind: "room", isActive: true }
          }
        ),
        tenantContext(tenantB.slug)
      ),
      getAdminServices(
        buildJsonRequest(
          `/api/admin/tenants/${tenantB.slug}/services`,
          "GET",
          { cookie: sessionCookieA }
        ),
        tenantContext(tenantB.slug)
      ),
      postAdminService(
        buildJsonRequest(
          `/api/admin/tenants/${tenantB.slug}/services`,
          "POST",
          {
            cookie: sessionCookieA,
            body: {
              name: "Servicio Intruso",
              durationMinutes: 45,
              priceCents: 30000,
              mode: "one_to_one",
              capacity: 1
            }
          }
        ),
        tenantContext(tenantB.slug)
      ),
      getAdminSchedules(
        buildJsonRequest(
          `/api/admin/tenants/${tenantB.slug}/schedules`,
          "GET",
          { cookie: sessionCookieA }
        ),
        tenantContext(tenantB.slug)
      ),
      putAdminSchedules(
        buildJsonRequest(
          `/api/admin/tenants/${tenantB.slug}/schedules`,
          "PUT",
          {
            cookie: sessionCookieA,
            body: {
              resourceId: null,
              items: [
                {
                  dayOfWeek: 3,
                  startTime: "09:00",
                  endTime: "14:00",
                  isActive: true
                }
              ]
            }
          }
        ),
        tenantContext(tenantB.slug)
      ),
      postAdminScheduleBlock(
        buildJsonRequest(
          `/api/admin/tenants/${tenantB.slug}/schedule-blocks`,
          "POST",
          {
            cookie: sessionCookieA,
            body: {
              resourceId: null,
              startAt: localDateTimeToUtc(
                TEST_DATE,
                "14:00",
                TEST_TIMEZONE
              ).toISOString(),
              endAt: localDateTimeToUtc(
                TEST_DATE,
                "15:00",
                TEST_TIMEZONE
              ).toISOString(),
              reason: "Intento cross-tenant"
            }
          }
        ),
        tenantContext(tenantB.slug)
      )
    ]);

    for (const res of crossChecks) {
      expect(res.status).toBe(403);
      const body = apiErrorResponseSchema.parse(await res.json());
      expect(body.code).toBe("FORBIDDEN");
    }
  });

  it("rechaza mutaciones con Origin cruzado (https://evil.example) con 403 FORBIDDEN", async () => {
    const res = await postAdminResource(
      buildJsonRequest(
        `/api/admin/tenants/${tenantA.slug}/resources`,
        "POST",
        {
          cookie: sessionCookieA,
          origin: "https://evil.example",
          body: { name: "Recurso Bloqueado", kind: "room", isActive: true }
        }
      ),
      tenantContext(tenantA.slug)
    );

    expect(res.status).toBe(403);
    const body = apiErrorResponseSchema.parse(await res.json());
    expect(body.code).toBe("FORBIDDEN");
  });

  it("GET /bookings soporta vista diaria y semanal, POST /confirm emite SSE booking_confirmed y POST /cancel emite SSE slot_released", async () => {
    const dayRes = await getAdminBookings(
      buildJsonRequest(
        `/api/admin/tenants/${tenantA.slug}/bookings?from=${TEST_DATE}&to=${TEST_DATE}`,
        "GET",
        { cookie: sessionCookieA }
      ),
      tenantContext(tenantA.slug)
    );
    expect(dayRes.status).toBe(200);
    const dayPayload = adminBookingsResponseSchema.parse(await dayRes.json());
    expect(dayPayload.bookings.some((b) => b.id === tenantA.pendingBookingId)).toBe(
      true
    );

    const weekRes = await getAdminBookings(
      buildJsonRequest(
        `/api/admin/tenants/${tenantA.slug}/bookings?from=${TEST_WEEK_FROM}&to=${TEST_WEEK_TO}`,
        "GET",
        { cookie: sessionCookieA }
      ),
      tenantContext(tenantA.slug)
    );
    expect(weekRes.status).toBe(200);
    const weekPayload = adminBookingsResponseSchema.parse(await weekRes.json());
    expect(
      weekPayload.bookings.some((b) => b.id === tenantA.pendingBookingId)
    ).toBe(true);

    const events: AvailabilityEvent[] = [];
    const unsubscribe = subscribeAvailabilityEvents(tenantA.slug, (event) => {
      events.push(event);
    });

    try {
      const confirmRes = await postConfirmBooking(
        buildJsonRequest(
          `/api/admin/tenants/${tenantA.slug}/bookings/${tenantA.pendingBookingId}/confirm`,
          "POST",
          { cookie: sessionCookieA }
        ),
        bookingContext(tenantA.slug, tenantA.pendingBookingId)
      );
      expect(confirmRes.status).toBe(200);
      const confirmed = bookingResponseSchema.parse(await confirmRes.json());
      expect(confirmed.status).toBe("confirmed");
      expect(events.some((ev) => ev.type === "booking_confirmed")).toBe(true);

      const cancelRes = await postCancelBooking(
        buildJsonRequest(
          `/api/admin/tenants/${tenantA.slug}/bookings/${tenantA.pendingBookingId}/cancel`,
          "POST",
          { cookie: sessionCookieA }
        ),
        bookingContext(tenantA.slug, tenantA.pendingBookingId)
      );
      expect(cancelRes.status).toBe(200);
      const cancelled = bookingResponseSchema.parse(await cancelRes.json());
      expect(cancelled.status).toBe("cancelled");
      expect(events.some((ev) => ev.type === "slot_released")).toBe(true);
    } finally {
      unsubscribe();
    }

    // Verify 10:00 slot is available again after cancellation
    const availRes = await getPublicAvailability(
      new Request(
        `http://localhost:3000/api/tenants/${tenantA.slug}/availability?serviceId=${tenantA.serviceId}&resourceId=${tenantA.resourceId}&date=${TEST_DATE}`
      ),
      tenantContext(tenantA.slug)
    );
    expect(availRes.status).toBe(200);
    const availPayload = availabilityResponseSchema.parse(await availRes.json());
    expect(availPayload.slots.some((slot) => slot.localStart === "10:00")).toBe(
      true
    );
  });

  it("permite CRUD de resources, services, PUT /schedules (reflejado en disponibilidad pública) y POST/DELETE /schedule-blocks", async () => {
    // 1. Resources POST & PATCH
    const createRes = await postAdminResource(
      buildJsonRequest(
        `/api/admin/tenants/${tenantA.slug}/resources`,
        "POST",
        {
          cookie: sessionCookieA,
          body: { name: "Sala Funcional QA", kind: "room", isActive: true }
        }
      ),
      tenantContext(tenantA.slug)
    );
    expect(createRes.status).toBe(201);
    const createdResource = adminResourceSchema.parse(await createRes.json());
    expect(createdResource.name).toBe("Sala Funcional QA");

    const patchRes = await patchAdminResource(
      buildJsonRequest(
        `/api/admin/tenants/${tenantA.slug}/resources/${createdResource.id}`,
        "PATCH",
        {
          cookie: sessionCookieA,
          body: { name: "Sala Funcional Renovada", isActive: false }
        }
      ),
      resourceContext(tenantA.slug, createdResource.id)
    );
    expect(patchRes.status).toBe(200);
    const updatedResource = adminResourceSchema.parse(await patchRes.json());
    expect(updatedResource.name).toBe("Sala Funcional Renovada");
    expect(updatedResource.isActive).toBe(false);

    // 2. Services POST & PATCH
    const createSvcRes = await postAdminService(
      buildJsonRequest(
        `/api/admin/tenants/${tenantA.slug}/services`,
        "POST",
        {
          cookie: sessionCookieA,
          body: {
            name: "Evaluación Inicial QA",
            durationMinutes: 45,
            priceCents: 35000,
            mode: "one_to_one",
            capacity: 1
          }
        }
      ),
      tenantContext(tenantA.slug)
    );
    expect(createSvcRes.status).toBe(201);
    const createdService = adminServiceSchema.parse(await createSvcRes.json());
    expect(createdService.name).toBe("Evaluación Inicial QA");

    const patchSvcRes = await patchAdminService(
      buildJsonRequest(
        `/api/admin/tenants/${tenantA.slug}/services/${createdService.id}`,
        "PATCH",
        {
          cookie: sessionCookieA,
          body: { name: "Evaluación Completa QA", priceCents: 40000 }
        }
      ),
      serviceContext(tenantA.slug, createdService.id)
    );
    expect(patchSvcRes.status).toBe(200);
    const updatedService = adminServiceSchema.parse(await patchSvcRes.json());
    expect(updatedService.name).toBe("Evaluación Completa QA");
    expect(updatedService.priceCents).toBe(40000);

    // 3. PUT /schedules (Wednesday 13:00-15:00) reflected in public availability
    const putSchedRes = await putAdminSchedules(
      buildJsonRequest(
        `/api/admin/tenants/${tenantA.slug}/schedules`,
        "PUT",
        {
          cookie: sessionCookieA,
          body: {
            resourceId: null,
            items: [
              {
                dayOfWeek: 3,
                startTime: "13:00",
                endTime: "15:00",
                isActive: true
              }
            ]
          }
        }
      ),
      tenantContext(tenantA.slug)
    );
    expect(putSchedRes.status).toBe(200);
    const schedPayload = adminSchedulesResponseSchema.parse(
      await putSchedRes.json()
    );
    expect(schedPayload.schedules).toHaveLength(1);
    expect(schedPayload.schedules[0]?.startTime).toBe("13:00");

    const availAfterSchedRes = await getPublicAvailability(
      new Request(
        `http://localhost:3000/api/tenants/${tenantA.slug}/availability?serviceId=${tenantA.serviceId}&resourceId=${tenantA.resourceId}&date=${TEST_DATE}`
      ),
      tenantContext(tenantA.slug)
    );
    expect(availAfterSchedRes.status).toBe(200);
    const availAfterSched = availabilityResponseSchema.parse(
      await availAfterSchedRes.json()
    );
    expect(availAfterSched.slots.map((s) => s.localStart)).toEqual([
      "13:00",
      "14:00"
    ]);

    // 4. POST & DELETE /schedule-blocks
    const createBlockRes = await postAdminScheduleBlock(
      buildJsonRequest(
        `/api/admin/tenants/${tenantA.slug}/schedule-blocks`,
        "POST",
        {
          cookie: sessionCookieA,
          body: {
            resourceId: tenantA.resourceId,
            startAt: localDateTimeToUtc(
              TEST_DATE,
              "13:00",
              TEST_TIMEZONE
            ).toISOString(),
            endAt: localDateTimeToUtc(
              TEST_DATE,
              "14:00",
              TEST_TIMEZONE
            ).toISOString(),
            reason: "Mantenimiento QA"
          }
        }
      ),
      tenantContext(tenantA.slug)
    );
    expect(createBlockRes.status).toBe(201);
    const createdBlock = adminScheduleBlockSchema.parse(
      await createBlockRes.json()
    );
    expect(createdBlock.reason).toBe("Mantenimiento QA");

    const deleteBlockRes = await deleteAdminScheduleBlock(
      buildJsonRequest(
        `/api/admin/tenants/${tenantA.slug}/schedule-blocks/${createdBlock.id}`,
        "DELETE",
        { cookie: sessionCookieA }
      ),
      blockContext(tenantA.slug, createdBlock.id)
    );
    expect(deleteBlockRes.status).toBe(200);
    const deleteBody = (await deleteBlockRes.json()) as { deleted: boolean };
    expect(deleteBody.deleted).toBe(true);
  });

  it("POST /api/admin/auth/logout revoca la sesión en BD y la misma cookie devuelve 401 en /api/admin/auth/me", async () => {
    const logoutRes = await postAdminLogout(
      buildJsonRequest("/api/admin/auth/logout", "POST", {
        cookie: sessionCookieA
      })
    );
    expect(logoutRes.status).toBe(200);

    const meAfterLogoutRes = await getAdminMe(
      buildJsonRequest("/api/admin/auth/me", "GET", { cookie: sessionCookieA })
    );
    expect(meAfterLogoutRes.status).toBe(401);
  });
});
