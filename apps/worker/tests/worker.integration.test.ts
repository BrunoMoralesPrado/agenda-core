import { randomUUID } from "node:crypto";
import {
  cancelBooking,
  createBooking,
  createDbClient,
  getBookingById,
  getTenantWhatsAppConfig,
  groupSessions,
  outboxEvents,
  requireDatabaseMigrationUrl,
  requireDatabaseUrl,
  resources,
  services,
  tenants,
  upsertTenantWhatsAppConfig,
  whatsappMessages,
  withTenant,
  type DbConnection,
  type OutboxEvent,
  type WhatsappMessage
} from "@agenda-core/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createAgendaWorker,
  type AgendaWorker,
  type WhatsAppTransport
} from "../src/index";

interface ExpirationTenantFixture {
  readonly tenantId: string;
  readonly slug: string;
  readonly specialistResourceId: string;
  readonly roomResourceId: string;
  readonly oneToOneServiceId: string;
  readonly groupServiceId: string;
}

interface MessagingTenantFixture {
  readonly tenantId: string;
  readonly slug: string;
  readonly resourceId: string;
  readonly serviceId: string;
}

interface CapturedTransportCall {
  readonly url: string;
  readonly method: string;
  readonly authHeader: string | undefined;
  readonly body: Record<string, unknown>;
}

async function waitFor<T>(
  check: () => Promise<T | null | undefined | false>,
  timeoutMs = 12_000,
  intervalMs = 100,
  describeTimeout?: () => Promise<string>
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown;

  while (Date.now() < deadline) {
    try {
      const value = await check();
      if (value) {
        return value;
      }
    } catch (error: unknown) {
      lastError = error;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, intervalMs));
  }

  if (lastError) {
    throw lastError;
  }

  let details = "";
  if (describeTimeout) {
    try {
      const extra = await describeTimeout();
      if (extra) {
        details = ` ${extra}`;
      }
    } catch (describeError: unknown) {
      details = ` (describeTimeout failed: ${
        describeError instanceof Error
          ? describeError.message
          : String(describeError)
      })`;
    }
  }

  throw new Error(`Condition did not resolve within ${timeoutMs}ms.${details}`);
}

async function runWithTenantClient<T>(
  pool: DbConnection["pool"],
  tenantId: string,
  fn: (
    query: (sqlText: string, values?: unknown[]) => Promise<number>
  ) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.tenant_id', $1, true)", [
      tenantId
    ]);
    const result = await fn(async (sqlText, values) => {
      const res = await client.query(sqlText, values);
      return res.rowCount ?? 0;
    });
    await client.query("COMMIT");
    return result;
  } catch (error: unknown) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

describe("Agenda worker real integration (pg-boss v10 + outbox + WhatsApp Cloud API)", () => {
  let appConn: DbConnection;
  let adminConn: DbConnection;
  let worker: AgendaWorker;

  let expTenant: ExpirationTenantFixture;
  let unverifiedTenant: MessagingTenantFixture;
  let verifiedTenant: MessagingTenantFixture;
  let verifiedPhoneNumberId: string;

  const transportCalls: CapturedTransportCall[] = [];
  const fixedAccessToken = "test-whatsapp-cloud-token-synthetic";

  beforeAll(async () => {
    const appDatabaseUrl = requireDatabaseUrl();
    const adminDatabaseUrl = requireDatabaseMigrationUrl();

    appConn = createDbClient(appDatabaseUrl, { max: 5 });
    adminConn = createDbClient(adminDatabaseUrl, { max: 5 });

    const suffix = randomUUID().slice(0, 8);
    verifiedPhoneNumberId = `9995500${suffix}`;

    expTenant = {
      tenantId: randomUUID(),
      slug: `test-worker-exp-${suffix}`,
      specialistResourceId: randomUUID(),
      roomResourceId: randomUUID(),
      oneToOneServiceId: randomUUID(),
      groupServiceId: randomUUID()
    };

    unverifiedTenant = {
      tenantId: randomUUID(),
      slug: `test-worker-unverified-${suffix}`,
      resourceId: randomUUID(),
      serviceId: randomUUID()
    };

    verifiedTenant = {
      tenantId: randomUUID(),
      slug: `test-worker-verified-${suffix}`,
      resourceId: randomUUID(),
      serviceId: randomUUID()
    };

    await adminConn.db.insert(tenants).values([
      {
        id: expTenant.tenantId,
        slug: expTenant.slug,
        name: `Estudio Expiracion Sintetico ${suffix}`,
        timezone: "America/Mexico_City",
        niche: "fitness"
      },
      {
        id: unverifiedTenant.tenantId,
        slug: unverifiedTenant.slug,
        name: `Consultorio Fallback Sintetico ${suffix}`,
        timezone: "America/Mexico_City",
        niche: "clinic"
      },
      {
        id: verifiedTenant.tenantId,
        slug: verifiedTenant.slug,
        name: `Centro Cloud Sintetico ${suffix}`,
        timezone: "America/Mexico_City",
        niche: "fitness"
      }
    ]);

    await adminConn.db.insert(resources).values([
      {
        id: expTenant.specialistResourceId,
        tenantId: expTenant.tenantId,
        name: "Entrenador Uno Sintetico",
        kind: "specialist",
        isActive: true
      },
      {
        id: expTenant.roomResourceId,
        tenantId: expTenant.tenantId,
        name: "Sala Grupal Sintetica",
        kind: "room",
        isActive: true
      },
      {
        id: unverifiedTenant.resourceId,
        tenantId: unverifiedTenant.tenantId,
        name: "Especialista Sintetico Fallback",
        kind: "specialist",
        isActive: true
      },
      {
        id: verifiedTenant.resourceId,
        tenantId: verifiedTenant.tenantId,
        name: "Coach Sintetico Cloud",
        kind: "specialist",
        isActive: true
      }
    ]);

    await adminConn.db.insert(services).values([
      {
        id: expTenant.oneToOneServiceId,
        tenantId: expTenant.tenantId,
        name: "Sesion Individual Sintetica",
        durationMinutes: 60,
        priceCents: 50_000,
        mode: "one_to_one",
        capacity: 1
      },
      {
        id: expTenant.groupServiceId,
        tenantId: expTenant.tenantId,
        name: "Clase Grupal Sintetica",
        durationMinutes: 60,
        priceCents: 25_000,
        mode: "group",
        capacity: 4
      },
      {
        id: unverifiedTenant.serviceId,
        tenantId: unverifiedTenant.tenantId,
        name: "Valoracion General Sintetica",
        durationMinutes: 60,
        priceCents: 60_000,
        mode: "one_to_one",
        capacity: 1
      },
      {
        id: verifiedTenant.serviceId,
        tenantId: verifiedTenant.tenantId,
        name: "Entrenamiento Personal Sintetico",
        durationMinutes: 60,
        priceCents: 55_000,
        mode: "one_to_one",
        capacity: 1
      }
    ]);

    await upsertTenantWhatsAppConfig(appConn.db, {
      tenantId: verifiedTenant.tenantId,
      phoneNumberId: verifiedPhoneNumberId,
      displayPhoneE164: "+525500009999",
      isVerified: true,
      dailyQuotaLimit: 1,
      dailySentCount: 0
    });

    const whatsappTransport: WhatsAppTransport = async (url, init) => {
      const headers = new Headers(init.headers);
      const rawBody = typeof init.body === "string" ? init.body : "{}";
      const parsedBody = JSON.parse(rawBody) as Record<string, unknown>;

      transportCalls.push({
        url,
        method: init.method ?? "GET",
        authHeader: headers.get("authorization") ?? undefined,
        body: parsedBody
      });

      const callNumber = transportCalls.length;
      return {
        ok: true,
        status: 200,
        async text() {
          return JSON.stringify({
            messaging_product: "whatsapp",
            contacts: [{ input: "525500005301", wa_id: "525500005301" }],
            messages: [{ id: `wamid.synthetic.${suffix}.${callNumber}` }]
          });
        }
      };
    };

    worker = createAgendaWorker({
      databaseUrl: appDatabaseUrl,
      bossSchema: "pgboss",
      pollIntervalMs: 30_000,
      jobPollingIntervalSeconds: 0.5,
      poolMax: 5,
      whatsappTransport,
      whatsappAccessToken: fixedAccessToken
    });

    await worker.start();
  });

  afterAll(async () => {
    await worker?.stop();

    if (adminConn && expTenant && unverifiedTenant && verifiedTenant) {
      const testTenantIds = [
        expTenant.tenantId,
        unverifiedTenant.tenantId,
        verifiedTenant.tenantId
      ];

      await adminConn.pool
        .query(
          "DELETE FROM pgboss.job WHERE (data->>'tenantId') = ANY($1::text[])",
          [testTenantIds]
        )
        .catch(() => undefined);
      await adminConn.pool
        .query(
          "DELETE FROM pgboss.archive WHERE (data->>'tenantId') = ANY($1::text[])",
          [testTenantIds]
        )
        .catch(() => undefined);

      await adminConn.pool.query(
        "DELETE FROM bookings WHERE tenant_id = ANY($1::uuid[])",
        [testTenantIds]
      );
      await adminConn.pool.query(
        "DELETE FROM group_sessions WHERE tenant_id = ANY($1::uuid[])",
        [testTenantIds]
      );
      await adminConn.pool.query(
        "DELETE FROM tenants WHERE id = ANY($1::uuid[])",
        [testTenantIds]
      );
    }

    await Promise.all([appConn?.pool.end(), adminConn?.pool.end()]);
  });

  it("rechaza nombres invalidos para bossSchema antes de abrir conexiones SQL dinamicas", () => {
    expect(() =>
      createAgendaWorker({
        databaseUrl: requireDatabaseUrl(),
        bossSchema: "pgboss; DROP SCHEMA public"
      })
    ).toThrow(/identificador PostgreSQL valido/);
  });

  it("Prueba 1: vence reservas pending (1:1 y grupal), libera cupo grupal a 0 y marca outbox_events como processed", async () => {
    const now = new Date();
    const slotStart = new Date(now.getTime() + 48 * 60 * 60_000);
    const slotEnd = new Date(slotStart.getTime() + 60 * 60_000);

    const oneToOneBooking = await createBooking(appConn.db, {
      tenantId: expTenant.tenantId,
      resourceId: expTenant.specialistResourceId,
      serviceId: expTenant.oneToOneServiceId,
      mode: "one_to_one",
      status: "pending",
      timeSlot: { start: slotStart, end: slotEnd },
      customerName: "Cliente Sintetico Uno",
      customerPhone: "+525500005101",
      now
    });

    const groupBooking = await createBooking(appConn.db, {
      tenantId: expTenant.tenantId,
      resourceId: expTenant.roomResourceId,
      serviceId: expTenant.groupServiceId,
      mode: "group",
      status: "pending",
      timeSlot: { start: slotStart, end: slotEnd },
      customerName: "Cliente Sintetico Grupal",
      customerPhone: "+525500005102",
      now
    });

    expect(oneToOneBooking.status).toBe("pending");
    expect(groupBooking.status).toBe("pending");
    expect(groupBooking.groupSessionId).not.toBeNull();

    const initialSession = await withTenant(
      appConn.db,
      expTenant.tenantId,
      async (tx) => {
        const allSessions = await tx.select().from(groupSessions);
        return (
          allSessions.find((item) => item.id === groupBooking.groupSessionId) ??
          null
        );
      }
    );
    expect(initialSession?.bookedCount).toBe(1);

    const initialExpirationEvents = await withTenant(
      appConn.db,
      expTenant.tenantId,
      async (tx) => {
        const allEvents = await tx.select().from(outboxEvents);
        return allEvents.filter(
          (item) =>
            item.eventType === "booking_expire_pending" &&
            (item.bookingId === oneToOneBooking.id ||
              item.bookingId === groupBooking.id)
        );
      }
    );
    expect(initialExpirationEvents).toHaveLength(2);
    expect(initialExpirationEvents.every((e) => e.status === "pending")).toBe(
      true
    );

    // Force expires_at and outbox run_at into the past under app_user RLS
    const pastInstant = new Date(Date.now() - 5 * 60_000);
    await runWithTenantClient(
      appConn.pool,
      expTenant.tenantId,
      async (query) => {
        await query(
          "UPDATE bookings SET expires_at = $1 WHERE id = ANY($2::uuid[])",
          [pastInstant.toISOString(), [oneToOneBooking.id, groupBooking.id]]
        );
        await query(
          "UPDATE outbox_events SET run_at = $1 WHERE event_type = 'booking_expire_pending' AND booking_id = ANY($2::uuid[])",
          [pastInstant.toISOString(), [oneToOneBooking.id, groupBooking.id]]
        );
      }
    );

    const relayResult = await worker.relayOnce();
    expect(relayResult.enqueuedCount).toBeGreaterThanOrEqual(2);

    const processedEvents = await waitFor<OutboxEvent[]>(
      async () => {
        const events = await withTenant(
          appConn.db,
          expTenant.tenantId,
          async (tx) => {
            const allEvents = await tx.select().from(outboxEvents);
            return allEvents.filter(
              (item) =>
                item.eventType === "booking_expire_pending" &&
                (item.bookingId === oneToOneBooking.id ||
                  item.bookingId === groupBooking.id)
            );
          }
        );
        return events.length === 2 &&
          events.every((e) => e.status === "processed")
          ? events
          : false;
      },
      12_000,
      100,
      async () => {
        const currentEvents = await withTenant(
          appConn.db,
          expTenant.tenantId,
          async (tx) => {
            const allEvents = await tx.select().from(outboxEvents);
            return allEvents
              .filter(
                (item) =>
                  item.bookingId === oneToOneBooking.id ||
                  item.bookingId === groupBooking.id
              )
              .map((item) => ({
                id: item.id,
                bookingId: item.bookingId,
                eventType: item.eventType,
                status: item.status,
                runAt: item.runAt.toISOString(),
                processedAt: item.processedAt?.toISOString() ?? null
              }));
          }
        );
        return `Current outbox_events for [oneToOne=${oneToOneBooking.id}, group=${groupBooking.id}]: ${JSON.stringify(currentEvents)}`;
      }
    );

    expect(processedEvents).toHaveLength(2);
    expect(processedEvents.every((e) => e.processedAt !== null)).toBe(true);

    const refreshedOneToOne = await getBookingById(appConn.db, {
      tenantId: expTenant.tenantId,
      bookingId: oneToOneBooking.id
    });
    const refreshedGroup = await getBookingById(appConn.db, {
      tenantId: expTenant.tenantId,
      bookingId: groupBooking.id
    });

    expect(refreshedOneToOne?.status).toBe("expired");
    expect(refreshedGroup?.status).toBe("expired");

    const updatedSession = await withTenant(
      appConn.db,
      expTenant.tenantId,
      async (tx) => {
        const allSessions = await tx.select().from(groupSessions);
        return (
          allSessions.find((item) => item.id === groupBooking.groupSessionId) ??
          null
        );
      }
    );
    expect(updatedSession?.bookedCount).toBe(0);
  });

  it("Prueba 2: procesa fallback wa.me, omite recordatorio en reserva cancelada y aplica Cloud API con cuota diaria = 1", async () => {
    const now = new Date();
    const slotStart = new Date(now.getTime() + 48 * 60 * 60_000);
    const slotEnd = new Date(slotStart.getTime() + 60 * 60_000);
    const pastInstant = new Date(now.getTime() - 60_000);

    // 2A. Unverified tenant -> confirmation delivers via wa_me_fallback, then cancelled booking skips reminder
    const unverifiedBooking = await createBooking(appConn.db, {
      tenantId: unverifiedTenant.tenantId,
      resourceId: unverifiedTenant.resourceId,
      serviceId: unverifiedTenant.serviceId,
      mode: "one_to_one",
      status: "pending",
      timeSlot: { start: slotStart, end: slotEnd },
      customerName: "Paciente Sintetico Fallback",
      customerPhone: "+525500005201",
      generalNote: "Primera visita administrativa",
      now
    });

    await worker.relayOnce();

    await waitFor(async () => {
      const confirmEvent = await withTenant(
        appConn.db,
        unverifiedTenant.tenantId,
        async (tx) => {
          const allEvents = await tx.select().from(outboxEvents);
          return (
            allEvents.find(
              (item) =>
                item.bookingId === unverifiedBooking.id &&
                item.eventType === "whatsapp_booking_confirmation"
            ) ?? null
          );
        }
      );
      return confirmEvent?.status === "processed" ? confirmEvent : false;
    });

    const unverifiedMessagesBeforeCancel = await withTenant(
      appConn.db,
      unverifiedTenant.tenantId,
      async (tx) => {
        const allMessages = await tx.select().from(whatsappMessages);
        return allMessages.filter(
          (item) => item.bookingId === unverifiedBooking.id
        );
      }
    );

    expect(unverifiedMessagesBeforeCancel).toHaveLength(1);
    expect(unverifiedMessagesBeforeCancel[0]?.direction).toBe("outbound");
    expect(unverifiedMessagesBeforeCancel[0]?.channel).toBe("wa_me_fallback");
    expect(unverifiedMessagesBeforeCancel[0]?.status).toBe("fallback");
    expect(unverifiedMessagesBeforeCancel[0]?.fallbackUrl).toContain(
      "https://wa.me/525500005201?text="
    );
    expect(unverifiedMessagesBeforeCancel[0]?.bodyPreview).not.toContain(
      "Primera visita administrativa"
    );

    // Cancel booking and trigger a due reminder -> handler must mark processed WITHOUT creating a new outbound row
    const cancelled = await cancelBooking(appConn.db, {
      tenantId: unverifiedTenant.tenantId,
      bookingId: unverifiedBooking.id
    });
    expect(cancelled?.status).toBe("cancelled");

    await runWithTenantClient(
      appConn.pool,
      unverifiedTenant.tenantId,
      async (query) => {
        await query(
          "UPDATE outbox_events SET status = 'pending', run_at = $1 WHERE booking_id = $2::uuid AND event_type = 'booking_reminder_24h'",
          [pastInstant.toISOString(), unverifiedBooking.id]
        );
      }
    );

    await worker.relayOnce();

    const skippedReminderEvent = await waitFor<OutboxEvent>(async () => {
      const reminderEvent = await withTenant(
        appConn.db,
        unverifiedTenant.tenantId,
        async (tx) => {
          const allEvents = await tx.select().from(outboxEvents);
          return (
            allEvents.find(
              (item) =>
                item.bookingId === unverifiedBooking.id &&
                item.eventType === "booking_reminder_24h"
            ) ?? null
          );
        }
      );
      return reminderEvent?.status === "processed" ? reminderEvent : false;
    });

    expect(skippedReminderEvent.status).toBe("processed");
    expect(skippedReminderEvent.processedAt).not.toBeNull();

    const unverifiedMessagesAfterReminder = await withTenant(
      appConn.db,
      unverifiedTenant.tenantId,
      async (tx) => {
        const allMessages = await tx.select().from(whatsappMessages);
        return allMessages.filter(
          (item) => item.bookingId === unverifiedBooking.id
        );
      }
    );
    expect(unverifiedMessagesAfterReminder).toHaveLength(1);

    // 2B. Verified tenant with dailyQuotaLimit = 1:
    // First outbound (confirmation) -> sent via whatsapp_cloud;
    // Second outbound (24h reminder) -> quota exhausted -> falls back automatically to wa_me_fallback.
    const callsBeforeVerified = transportCalls.length;

    const verifiedBooking = await createBooking(appConn.db, {
      tenantId: verifiedTenant.tenantId,
      resourceId: verifiedTenant.resourceId,
      serviceId: verifiedTenant.serviceId,
      mode: "one_to_one",
      status: "confirmed",
      timeSlot: { start: slotStart, end: slotEnd },
      customerName: "Cliente Sintetico Cloud",
      customerPhone: "+525500005301",
      now
    });

    await worker.relayOnce();

    await waitFor(async () => {
      const confirmEvent = await withTenant(
        appConn.db,
        verifiedTenant.tenantId,
        async (tx) => {
          const allEvents = await tx.select().from(outboxEvents);
          return (
            allEvents.find(
              (item) =>
                item.bookingId === verifiedBooking.id &&
                item.eventType === "whatsapp_booking_confirmation"
            ) ?? null
          );
        }
      );
      return confirmEvent?.status === "processed" ? confirmEvent : false;
    });

    expect(transportCalls.length).toBe(callsBeforeVerified + 1);
    const cloudCall = transportCalls[callsBeforeVerified];
    expect(cloudCall?.method).toBe("POST");
    expect(cloudCall?.url).toBe(
      `https://graph.facebook.com/v21.0/${verifiedPhoneNumberId}/messages`
    );
    expect(cloudCall?.authHeader).toBe(`Bearer ${fixedAccessToken}`);
    expect(cloudCall?.body["to"]).toBe("525500005301");

    const quotaAfterFirstSend = await getTenantWhatsAppConfig(
      appConn.db,
      verifiedTenant.tenantId
    );
    expect(quotaAfterFirstSend?.dailyQuotaLimit).toBe(1);
    expect(quotaAfterFirstSend?.dailySentCount).toBe(1);

    // Trigger second outbound (booking_reminder_24h) on the same day -> must fall back to wa_me_fallback
    await runWithTenantClient(
      appConn.pool,
      verifiedTenant.tenantId,
      async (query) => {
        await query(
          "UPDATE outbox_events SET run_at = $1 WHERE booking_id = $2::uuid AND event_type = 'booking_reminder_24h'",
          [pastInstant.toISOString(), verifiedBooking.id]
        );
      }
    );

    await worker.relayOnce();

    await waitFor(async () => {
      const reminderEvent = await withTenant(
        appConn.db,
        verifiedTenant.tenantId,
        async (tx) => {
          const allEvents = await tx.select().from(outboxEvents);
          return (
            allEvents.find(
              (item) =>
                item.bookingId === verifiedBooking.id &&
                item.eventType === "booking_reminder_24h"
            ) ?? null
          );
        }
      );
      return reminderEvent?.status === "processed" ? reminderEvent : false;
    });

    // Cloud API transport must NOT have been called a second time
    expect(transportCalls.length).toBe(callsBeforeVerified + 1);

    const verifiedMessages: WhatsappMessage[] = await withTenant(
      appConn.db,
      verifiedTenant.tenantId,
      async (tx) => {
        const allMessages = await tx.select().from(whatsappMessages);
        return allMessages
          .filter((item) => item.bookingId === verifiedBooking.id)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      }
    );

    expect(verifiedMessages).toHaveLength(2);

    const firstMsg = verifiedMessages[0];
    expect(firstMsg?.direction).toBe("outbound");
    expect(firstMsg?.channel).toBe("whatsapp_cloud");
    expect(firstMsg?.status).toBe("sent");
    expect(firstMsg?.wamid).toContain("wamid.synthetic.");
    expect(firstMsg?.fallbackUrl).toBeNull();

    const secondMsg = verifiedMessages[1];
    expect(secondMsg?.direction).toBe("outbound");
    expect(secondMsg?.channel).toBe("wa_me_fallback");
    expect(secondMsg?.status).toBe("fallback");
    expect(secondMsg?.wamid).toBeNull();
    expect(secondMsg?.fallbackUrl).toContain(
      "https://wa.me/525500005301?text="
    );
  });
});
