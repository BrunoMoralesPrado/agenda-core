import { loadRootEnvIfNeeded } from "@agenda-core/db";
import { createAgendaWorker, type AgendaWorker } from "./worker";

export {
  BOOKING_EXPIRATIONS_QUEUE,
  BOOKING_REMINDERS_QUEUE,
  OUTBOX_EVENT_QUEUE_MAP,
  OUTBOX_RELAY_QUEUE,
  outboxJobPayloadSchema,
  parseOutboxJobPayload,
  resolveQueueForEventType,
  WHATSAPP_OUTBOUND_QUEUE,
  WORKER_QUEUES,
  type DomainQueueName,
  type OutboxJobPayload,
  type WorkerQueueName
} from "./queues";
export {
  createWhatsAppClient,
  formatBookingWhatsAppMessage,
  loadTenantPresentationContext,
  type FormatBookingMessageParams,
  type OutboundTemplateKind,
  type SendWhatsAppTextParams,
  type SendWhatsAppTextResult,
  type TenantPresentationContext,
  type WhatsAppClient,
  type WhatsAppClientOptions,
  type WhatsAppHttpResponse,
  type WhatsAppTransport
} from "./whatsapp-client";
export {
  createAgendaWorker,
  type AgendaWorker,
  type CreateAgendaWorkerOptions
} from "./worker";

async function startWorkerProcess(): Promise<void> {
  loadRootEnvIfNeeded();

  const databaseUrl = process.env["DATABASE_URL"]?.trim();
  if (!databaseUrl) {
    console.warn(
      "[worker] DATABASE_URL no definida; worker en espera de configuracion."
    );
    return;
  }

  const worker: AgendaWorker = createAgendaWorker({
    databaseUrl,
    bossSchema: process.env["PGBOSS_SCHEMA"]?.trim() || "pgboss",
    pollIntervalMs: Number(process.env["WORKER_POLL_INTERVAL_MS"]) || 5_000,
    poolMax: Number(process.env["WORKER_DB_POOL_MAX"]) || 5
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.info(`[worker] Senal ${signal} recibida; cerrando conexiones...`);
    try {
      await worker.stop();
      console.info("[worker] Worker detenido limpiamente.");
      process.exit(0);
    } catch (error: unknown) {
      console.error("[worker] Error al detener worker:", error);
      process.exit(1);
    }
  };

  process.once("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.once("SIGTERM", () => {
    void shutdown("SIGTERM");
  });

  await worker.start();
  await worker.relayOnce();
  console.info("[worker] Colas pg-boss y relay outbox activos.");
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith("src/index.ts") ||
    process.argv[1].endsWith("src\\index.ts") ||
    process.argv[1].endsWith("dist/index.js") ||
    process.argv[1].endsWith("dist\\index.js"));

if (isEntrypoint) {
  startWorkerProcess().catch((error: unknown) => {
    console.error("[worker] Error fatal al iniciar:", error);
    process.exit(1);
  });
}
