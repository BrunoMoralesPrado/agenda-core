import { createHmac, randomUUID } from "node:crypto";
import {
  apiErrorResponseSchema,
  type AvailabilityEvent
} from "@agenda-core/api";
import { localDateTimeToUtc } from "@agenda-core/core";
import {
  createBooking,
  createDbClient,
  listBlockingBookingsForRange,
  loadRootEnvIfNeeded,
  requireDatabaseMigrationUrl,
  resources,
  services,
  tenants,
  tenantWhatsappConfigs,
  withTenant,
  type DbConnection
} from "@agenda-core/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  GET as getWhatsappWebhook,
  POST as postWhatsappWebhook
} from "../src/app/api/webhooks/whatsapp/route";
import { subscribeAvailabilityEvents } from "../src/lib/availability-events";
import { closeWebDb } from "../src/lib/db";

loadRootEnvIfNeeded();
process.env.DB_POOL_MAX = "5";

const TEST_TIMEZONE = "America/Mexico_City";
const TEST_DATE = "2026-07-20";
const TEST_APP_SECRET = "qa-synthetic-whatsapp-app-secret-001";
const TEST_VERIFY_TOKEN = "qa-synthetic-whatsapp-verify-token-001";

function signWebhookPayload(rawBody: string, secret: string): string {
  const digest = createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex");
  return `sha256=${digest}`;
}

function buildWebhookPayload(params: {
  phoneNumberId: string;
  wamid: string;
  from: string;
  bodyText: string;
}) {
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "waba-qa-synthetic-001",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: {
                display_phone_number: "+525500009999",
                phone_number_id: params.phoneNumberId
              },
              messages: [
                {
                  id: params.wamid,
                  from: params.from,
                  timestamp: "1753000000",
                  type: "text",
                  text: {
                    body: params.bodyText
                  }
                }
              ]
            }
          }
        ]
      }
    ]
  };
}

function buildSignedPostRequest(
  payload: unknown,
  signatureHeader?: string
): Request {
  const rawBody = JSON.stringify(payload);
  const headers: Record<string, string> = {
    "Content-Type": "application/json"
  };

  if (signatureHeader !== undefined) {
    headers["x-hub-signature-256"] = signatureHeader;
  }

  return new Request("http://localhost:3000/api/webhooks/whatsapp", {
    method: "POST",
    headers,
    body: rawBody
  });
}

describe("WhatsApp Webhook HTTP API integration", () => {
  let adminConn: DbConnection;
  const createdTenantIds: string[] = [];

  let prevAppSecret: string | undefined;
  let prevVerifyToken: string | undefined;

  let tenantId: string;
  let tenantSlug: string;
  let resourceId: string;
  let serviceId: string;
  let phoneNumberId: string;
  let bookingId: string;
  const customerPhone = "+525500007701";
  const confirmWamid = `wamid.qa.confirm.${randomUUID()}`;
  const cancelWamid = `wamid.qa.cancel.${randomUUID()}`;

  beforeAll(async () => {
    prevAppSecret = process.env.WHATSAPP_APP_SECRET;
    prevVerifyToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
    process.env.WHATSAPP_APP_SECRET = TEST_APP_SECRET;
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = TEST_VERIFY_TOKEN;

    adminConn = createDbClient(requireDatabaseMigrationUrl(), { max: 5 });

    const suffix = randomUUID().slice(0, 8);
    tenantId = randomUUID();
    tenantSlug = `qa-wa-${suffix}`;
    resourceId = randomUUID();
    serviceId = randomUUID();
    phoneNumberId = `pnid-qa-${suffix}`;

    await adminConn.db.insert(tenants).values({
      id: tenantId,
      slug: tenantSlug,
      name: "Clinica QA WhatsApp",
      timezone: TEST_TIMEZONE,
      niche: "clinic"
    });
    createdTenantIds.push(tenantId);

    await withTenant(adminConn.db, tenantId, async (tx) => {
      await tx.insert(resources).values({
        id: resourceId,
        tenantId,
        name: "Especialista QA",
        kind: "specialist",
        isActive: true
      });

      await tx.insert(services).values({
        id: serviceId,
        tenantId,
        name: "Consulta General QA",
        durationMinutes: 60,
        priceCents: 50000,
        mode: "one_to_one",
        capacity: 1
      });

      await tx.insert(tenantWhatsappConfigs).values({
        tenantId,
        phoneNumberId,
        displayPhoneE164: "+525500009999",
        isVerified: true
      });

      const created = await createBooking(tx, {
        tenantId,
        resourceId,
        serviceId,
        mode: "one_to_one",
        timeSlot: {
          start: localDateTimeToUtc(TEST_DATE, "10:00", TEST_TIMEZONE),
          end: localDateTimeToUtc(TEST_DATE, "11:00", TEST_TIMEZONE)
        },
        customerName: "Paciente Sintetico",
        customerPhone,
        generalNote: null
      });

      bookingId = created.id;
    });
  });

  afterAll(async () => {
    if (prevAppSecret === undefined) {
      delete process.env.WHATSAPP_APP_SECRET;
    } else {
      process.env.WHATSAPP_APP_SECRET = prevAppSecret;
    }

    if (prevVerifyToken === undefined) {
      delete process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
    } else {
      process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = prevVerifyToken;
    }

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
    } finally {
      await closeWebDb();
      await adminConn.pool.end();
    }
  });

  describe("GET /api/webhooks/whatsapp", () => {
    it("returns 200 text/plain with hub.challenge when verify token is valid", async () => {
      const challenge = "challenge-qa-123456";
      const url = new URL("http://localhost:3000/api/webhooks/whatsapp");
      url.searchParams.set("hub.mode", "subscribe");
      url.searchParams.set("hub.verify_token", TEST_VERIFY_TOKEN);
      url.searchParams.set("hub.challenge", challenge);

      const response = await getWhatsappWebhook(new Request(url.toString()));

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("text/plain");
      expect(await response.text()).toBe(challenge);
    });

    it("returns 403 when verify token is invalid", async () => {
      const url = new URL("http://localhost:3000/api/webhooks/whatsapp");
      url.searchParams.set("hub.mode", "subscribe");
      url.searchParams.set("hub.verify_token", "invalid-token-qa");
      url.searchParams.set("hub.challenge", "challenge-qa-invalid");

      const response = await getWhatsappWebhook(new Request(url.toString()));

      expect(response.status).toBe(403);
      expect(
        apiErrorResponseSchema.parse(await response.json()).code
      ).toBe("WEBHOOK_VERIFICATION_FAILED");
    });
  });

  describe("POST /api/webhooks/whatsapp", () => {
    it("returns 401 when signature header is missing or invalid", async () => {
      const payload = buildWebhookPayload({
        phoneNumberId,
        wamid: `wamid.qa.unsigned.${randomUUID()}`,
        from: customerPhone,
        bodyText: "CONFIRMAR"
      });

      const missingSigRes = await postWhatsappWebhook(
        buildSignedPostRequest(payload)
      );
      expect(missingSigRes.status).toBe(401);
      expect(
        apiErrorResponseSchema.parse(await missingSigRes.json()).code
      ).toBe("INVALID_WEBHOOK_SIGNATURE");

      const invalidSigRes = await postWhatsappWebhook(
        buildSignedPostRequest(
          payload,
          signWebhookPayload(JSON.stringify(payload), "wrong-secret-qa")
        )
      );
      expect(invalidSigRes.status).toBe(401);
      expect(
        apiErrorResponseSchema.parse(await invalidSigRes.json()).code
      ).toBe("INVALID_WEBHOOK_SIGNATURE");
    });

    it("confirms pending booking on CONFIRMAR, emits booking_confirmed SSE, and is idempotent on duplicate wamid", async () => {
      const payload = buildWebhookPayload({
        phoneNumberId,
        wamid: confirmWamid,
        from: customerPhone,
        bodyText: "CONFIRMAR"
      });
      const rawBody = JSON.stringify(payload);
      const signature = signWebhookPayload(rawBody, TEST_APP_SECRET);

      const receivedEvents: AvailabilityEvent[] = [];
      const unsubscribe = subscribeAvailabilityEvents(tenantSlug, (event) => {
        receivedEvents.push(event);
      });

      try {
        const firstRes = await postWhatsappWebhook(
          buildSignedPostRequest(payload, signature)
        );
        expect(firstRes.status).toBe(200);
        const firstBody = await firstRes.json();
        expect(firstBody).toEqual({
          received: true,
          processed: 1,
          duplicates: 0,
          ignored: 0
        });

        const updatedResult = await adminConn.pool.query<{ status: string }>(
          "SELECT status FROM bookings WHERE id = $1",
          [bookingId]
        );
        expect(updatedResult.rows[0]?.status).toBe("confirmed");
        expect(receivedEvents).toHaveLength(1);
        expect(receivedEvents[0]?.type).toBe("booking_confirmed");
        expect(receivedEvents[0]?.tenantSlug).toBe(tenantSlug);
        expect(receivedEvents[0]?.resourceId).toBe(resourceId);

        const duplicateRes = await postWhatsappWebhook(
          buildSignedPostRequest(payload, signature)
        );
        expect(duplicateRes.status).toBe(200);
        const duplicateBody = await duplicateRes.json();
        expect(duplicateBody).toEqual({
          received: true,
          processed: 0,
          duplicates: 1,
          ignored: 0
        });
        expect(receivedEvents).toHaveLength(1);
      } finally {
        unsubscribe();
      }
    });

    it("cancels booking on CANCELAR, releases the time slot, and emits slot_released SSE", async () => {
      const payload = buildWebhookPayload({
        phoneNumberId,
        wamid: cancelWamid,
        from: customerPhone,
        bodyText: "CANCELAR"
      });
      const rawBody = JSON.stringify(payload);
      const signature = signWebhookPayload(rawBody, TEST_APP_SECRET);

      const receivedEvents: AvailabilityEvent[] = [];
      const unsubscribe = subscribeAvailabilityEvents(tenantSlug, (event) => {
        receivedEvents.push(event);
      });

      try {
        const response = await postWhatsappWebhook(
          buildSignedPostRequest(payload, signature)
        );
        expect(response.status).toBe(200);
        const body = await response.json();
        expect(body).toEqual({
          received: true,
          processed: 1,
          duplicates: 0,
          ignored: 0
        });

        const updatedResult = await adminConn.pool.query<{ status: string }>(
          "SELECT status FROM bookings WHERE id = $1",
          [bookingId]
        );
        expect(updatedResult.rows[0]?.status).toBe("cancelled");

        const blocking = await withTenant(adminConn.db, tenantId, async (tx) =>
          listBlockingBookingsForRange(tx, {
            tenantId,
            resourceId,
            rangeStart: localDateTimeToUtc(TEST_DATE, "09:00", TEST_TIMEZONE),
            rangeEnd: localDateTimeToUtc(TEST_DATE, "12:00", TEST_TIMEZONE)
          })
        );
        expect(blocking).toHaveLength(0);

        expect(receivedEvents).toHaveLength(1);
        expect(receivedEvents[0]?.type).toBe("slot_released");
        expect(receivedEvents[0]?.tenantSlug).toBe(tenantSlug);
        expect(receivedEvents[0]?.resourceId).toBe(resourceId);
      } finally {
        unsubscribe();
      }
    });
  });
});
