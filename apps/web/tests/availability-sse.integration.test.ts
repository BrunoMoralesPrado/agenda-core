import { randomUUID } from "node:crypto";
import {
  apiErrorResponseSchema,
  availabilityEventSchema,
  bookingResponseSchema
} from "@agenda-core/api";
import { localDateTimeToUtc } from "@agenda-core/core";
import { hashIpAddress } from "@agenda-core/core/auth-server";
import {
  createDbClient,
  loadRootEnvIfNeeded,
  requireDatabaseMigrationUrl,
  resources,
  services,
  tenants,
  withTenant,
  type DbConnection
} from "@agenda-core/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as getAvailabilityStream } from "../src/app/api/tenants/[slug]/availability/stream/route";
import { POST as postBooking } from "../src/app/api/tenants/[slug]/bookings/route";
import { getSubscriberCount } from "../src/lib/availability-events";
import { closeWebDb } from "../src/lib/db";
import { resolveRateLimitSalt } from "../src/lib/rate-limit";

loadRootEnvIfNeeded();
process.env.DB_POOL_MAX = "50";

const TEST_TIMEZONE = "America/Mexico_City";
const TEST_DATE = "2026-07-16";
const TEST_CLIENT_IP = `test-sse-api-${randomUUID()}`;

function tenantContext(slug: string) {
  return { params: Promise.resolve({ slug }) };
}

async function readUntil(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  predicate: (buffer: string) => boolean
): Promise<string> {
  const decoder = new TextDecoder();
  let buffer = "";

  while (!predicate(buffer)) {
    const chunk = await reader.read();
    if (chunk.done) {
      break;
    }
    buffer += decoder.decode(chunk.value, { stream: true });
  }

  return buffer;
}

describe("Availability SSE integration (PostgreSQL app_user)", () => {
  let adminConn: DbConnection;
  let tenantId: string;
  let tenantSlug: string;
  let resourceId: string;
  let serviceId: string;

  beforeAll(async () => {
    adminConn = createDbClient(requireDatabaseMigrationUrl(), { max: 2 });

    const suffix = randomUUID().slice(0, 8);
    tenantId = randomUUID();
    tenantSlug = `qa-sse-${suffix}`;
    resourceId = randomUUID();
    serviceId = randomUUID();

    await adminConn.db.insert(tenants).values({
      id: tenantId,
      slug: tenantSlug,
      name: "Estudio QA SSE",
      timezone: TEST_TIMEZONE,
      niche: "fitness"
    });

    await withTenant(adminConn.db, tenantId, async (tx) => {
      await tx.insert(resources).values({
        id: resourceId,
        tenantId,
        name: "Coach SSE",
        kind: "specialist",
        isActive: true
      });
      await tx.insert(services).values({
        id: serviceId,
        tenantId,
        name: "Sesión SSE",
        durationMinutes: 60,
        priceCents: 40000,
        mode: "one_to_one",
        capacity: 1
      });
    });
  });

  afterAll(async () => {
    try {
      await adminConn.pool.query("DELETE FROM bookings WHERE tenant_id = $1", [
        tenantId
      ]);
      await adminConn.pool.query("DELETE FROM tenants WHERE id = $1", [
        tenantId
      ]);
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

  it("returns 404 NOT_FOUND for a non-existent tenant slug", async () => {
    const response = await getAvailabilityStream(
      new Request(
        "http://localhost:3000/api/tenants/slug-sse-inexistente/availability/stream"
      ),
      tenantContext("slug-sse-inexistente")
    );

    expect(response.status).toBe(404);
    const body = apiErrorResponseSchema.parse(await response.json());
    expect(body.code).toBe("NOT_FOUND");
  });

  it("streams slot_occupied event on real booking POST and cleans up subscriber on abort", async () => {
    const abortController = new AbortController();
    const streamResponse = await getAvailabilityStream(
      new Request(
        `http://localhost:3000/api/tenants/${tenantSlug}/availability/stream`,
        { signal: abortController.signal }
      ),
      tenantContext(tenantSlug)
    );

    expect(streamResponse.status).toBe(200);
    expect(streamResponse.headers.get("content-type")).toContain(
      "text/event-stream"
    );
    expect(streamResponse.body).not.toBeNull();

    const reader = streamResponse.body!.getReader();

    const initialChunk = await readUntil(reader, (buf) =>
      buf.includes(": connected\n\n")
    );
    expect(initialChunk).toContain(": connected\n\n");
    expect(getSubscriberCount(tenantSlug)).toBe(1);

    const start = localDateTimeToUtc(TEST_DATE, "10:00", TEST_TIMEZONE);
    const end = localDateTimeToUtc(TEST_DATE, "11:00", TEST_TIMEZONE);

    const bookingResponse = await postBooking(
      new Request(`http://localhost:3000/api/tenants/${tenantSlug}/bookings`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": TEST_CLIENT_IP
        },
        body: JSON.stringify({
          serviceId,
          resourceId,
          startAt: start.toISOString(),
          endAt: end.toISOString(),
          customerName: "Cliente SSE Demo",
          customerPhone: "+525500007766"
        })
      }),
      tenantContext(tenantSlug)
    );

    expect(bookingResponse.status).toBe(201);
    bookingResponseSchema.parse(await bookingResponse.json());

    const eventChunk = await readUntil(reader, (buf) =>
      buf.includes("event: availability\n") && buf.includes("\n\n")
    );

    const dataMatch = /event: availability\ndata: (.+)\n\n/.exec(eventChunk);
    expect(dataMatch).not.toBeNull();

    const parsedEvent = availabilityEventSchema.parse(
      JSON.parse(dataMatch![1]!)
    );
    expect(parsedEvent.type).toBe("slot_occupied");
    expect(parsedEvent.tenantSlug).toBe(tenantSlug);
    expect(parsedEvent.resourceId).toBe(resourceId);
    expect(parsedEvent.serviceId).toBe(serviceId);
    expect(parsedEvent.startAt).toBe(start.toISOString());
    expect(parsedEvent.endAt).toBe(end.toISOString());

    abortController.abort();
    await reader.cancel();
    expect(getSubscriberCount(tenantSlug)).toBe(0);
  });
});
