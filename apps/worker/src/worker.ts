import {
  createDbClient,
  getPgErrorCode,
  type DbClient,
  type DbConnection
} from "@agenda-core/db";
import PgBoss from "pg-boss";
import { createBookingExpirationHandler } from "./handlers/booking-expiration";
import { createBookingReminderHandler } from "./handlers/booking-reminder";
import {
  relayDueOutboxEvents,
  type RelayDueOutboxEventsResult
} from "./handlers/outbox-relay";
import { createWhatsAppOutboundHandler } from "./handlers/whatsapp-outbound";
import {
  BOOKING_EXPIRATIONS_QUEUE,
  BOOKING_REMINDERS_QUEUE,
  OUTBOX_RELAY_QUEUE,
  WHATSAPP_OUTBOUND_QUEUE,
  WORKER_QUEUES,
  type DomainQueueName,
  type OutboxJobPayload
} from "./queues";
import {
  createWhatsAppClient,
  type WhatsAppTransport
} from "./whatsapp-client";

const MIN_PGBOSS_POLLING_SECONDS = 0.5;
const POSTGRES_SCHEMA_IDENTIFIER_PATTERN = /^[a-z_][a-z0-9_]*$/i;
const CONCURRENT_INSTALL_PG_CODES = new Set(["42P07", "42710", "23505"]);

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isConcurrentPgBossInstallError(error: unknown): boolean {
  const code = getPgErrorCode(error);
  if (code && CONCURRENT_INSTALL_PG_CODES.has(code)) {
    return true;
  }
  const message =
    error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return /already exists/i.test(message);
}

/**
 * Installs pg-boss v10 tables inside an already-provisioned schema owned by `app_user`
 * without requiring `CREATE ON DATABASE` privilege (which PostgreSQL checks on
 * `CREATE SCHEMA IF NOT EXISTS <schema>` even when the schema already exists).
 */
async function ensurePgBossInstalledInExistingSchema(
  pool: DbConnection["pool"],
  bossSchema: string
): Promise<void> {
  const versionCheck = await pool.query<{ version_table: string | null }>(
    "SELECT to_regclass($1) AS version_table",
    [`${bossSchema}.version`]
  );
  const versionTable = versionCheck.rows[0]?.version_table ?? null;
  if (versionTable !== null) {
    return;
  }

  const schemaCheck = await pool.query<{ exists: number }>(
    "SELECT 1 AS exists FROM information_schema.schemata WHERE schema_name = $1 LIMIT 1",
    [bossSchema]
  );
  if (!schemaCheck.rowCount || schemaCheck.rowCount === 0) {
    return;
  }

  const rawPlans = PgBoss.getConstructionPlans(bossSchema);
  const escapedSchema = escapeRegExp(bossSchema);
  const createSchemaStatementPattern = new RegExp(
    `\\bCREATE\\s+SCHEMA\\s+IF\\s+NOT\\s+EXISTS\\s+${escapedSchema}\\s*;?`,
    "i"
  );

  if (!createSchemaStatementPattern.test(rawPlans)) {
    throw new Error(
      `PgBoss.getConstructionPlans("${bossSchema}") no contiene la sentencia esperada CREATE SCHEMA IF NOT EXISTS ${bossSchema}.`
    );
  }

  const adaptedPlans = rawPlans.replace(createSchemaStatementPattern, "");

  // `PgBoss.getConstructionPlans` wraps all DDL statements inside `plans.locked()`
  // (`BEGIN; SET LOCAL ...; SELECT pg_advisory_xact_lock(...); ...; COMMIT;`).
  // Run directly on a dedicated pool client without nesting another BEGIN/COMMIT.
  const client = await pool.connect();
  try {
    await client.query(adaptedPlans);
  } catch (installError: unknown) {
    await client.query("ROLLBACK").catch(() => undefined);

    if (!isConcurrentPgBossInstallError(installError)) {
      throw installError;
    }

    const verifyAfterRace = await client.query<{
      version_table: string | null;
    }>("SELECT to_regclass($1) AS version_table", [`${bossSchema}.version`]);

    if (!verifyAfterRace.rows[0]?.version_table) {
      throw installError;
    }
  } finally {
    client.release();
  }
}

export interface CreateAgendaWorkerOptions {
  readonly databaseUrl: string;
  readonly bossSchema?: string;
  readonly pollIntervalMs?: number;
  readonly jobPollingIntervalSeconds?: number;
  readonly poolMax?: number;
  readonly whatsappTransport?: WhatsAppTransport;
  readonly whatsappAccessToken?: string;
  readonly whatsappApiVersion?: string;
  readonly now?: () => Date;
}

export interface AgendaWorker {
  readonly db: DbClient;
  readonly boss: PgBoss;
  start(): Promise<void>;
  relayOnce(now?: Date): Promise<RelayDueOutboxEventsResult>;
  stop(): Promise<void>;
}

export function createAgendaWorker(
  options: CreateAgendaWorkerOptions
): AgendaWorker {
  const bossSchema = options.bossSchema ?? "pgboss";
  if (!POSTGRES_SCHEMA_IDENTIFIER_PATTERN.test(bossSchema)) {
    throw new Error(
      `El nombre de esquema de pg-boss "${bossSchema}" no es un identificador PostgreSQL valido.`
    );
  }
  const pollIntervalMs = options.pollIntervalMs ?? 5_000;
  const poolMax = options.poolMax ?? 5;
  const getNow = options.now ?? (() => new Date());

  const { db, pool } = createDbClient(options.databaseUrl, { max: poolMax });

  const pollingIntervalSeconds =
    options.jobPollingIntervalSeconds !== undefined
      ? Math.max(MIN_PGBOSS_POLLING_SECONDS, options.jobPollingIntervalSeconds)
      : Math.max(
          MIN_PGBOSS_POLLING_SECONDS,
          Math.min(2, pollIntervalMs / 1000)
        );

  const boss = new PgBoss({
    connectionString: options.databaseUrl,
    schema: bossSchema,
    max: poolMax,
    pollingIntervalSeconds
  });

  boss.on("error", (error: Error) => {
    console.error("[worker:pg-boss] Error interno:", error);
  });

  const whatsappClient = createWhatsAppClient({
    db,
    transport: options.whatsappTransport,
    accessToken: options.whatsappAccessToken,
    apiVersion: options.whatsappApiVersion,
    now: getNow
  });

  const expirationHandler = createBookingExpirationHandler({
    db,
    pool,
    now: getNow
  });
  const reminderHandler = createBookingReminderHandler({
    db,
    whatsappClient,
    now: getNow
  });
  const whatsappOutboundHandler = createWhatsAppOutboundHandler({
    db,
    whatsappClient,
    now: getNow
  });

  const domainWorkerIds = new Map<DomainQueueName, string>();
  let relayTimer: ReturnType<typeof setInterval> | null = null;
  let inFlightRelay: Promise<RelayDueOutboxEventsResult> | null = null;
  let started = false;
  let stopped = false;

  const runRelayOnce = async (
    explicitNow?: Date
  ): Promise<RelayDueOutboxEventsResult> => {
    if (inFlightRelay) {
      await inFlightRelay.catch(() => undefined);
    }

    const execution = relayDueOutboxEvents({
      db,
      boss,
      now: explicitNow ?? getNow(),
      onQueueEnqueued: (queueName) => {
        const workerId = domainWorkerIds.get(queueName);
        if (workerId) {
          boss.notifyWorker(workerId);
        }
      }
    });

    inFlightRelay = execution;
    try {
      return await execution;
    } finally {
      if (inFlightRelay === execution) {
        inFlightRelay = null;
      }
    }
  };

  return {
    db,
    boss,

    async start(): Promise<void> {
      if (started) {
        return;
      }
      if (stopped) {
        throw new Error(
          "No es posible reiniciar una instancia de AgendaWorker detenida."
        );
      }

      await ensurePgBossInstalledInExistingSchema(pool, bossSchema);
      await boss.start();

      // pg-boss v10 requires creating all queues explicitly before send/work.
      for (const queueName of WORKER_QUEUES) {
        await boss.createQueue(queueName);
      }

      const workOptions: PgBoss.WorkOptions = {
        batchSize: 10,
        pollingIntervalSeconds
      };

      await boss.work<Record<string, unknown>>(
        OUTBOX_RELAY_QUEUE,
        workOptions,
        async (jobs) => {
          if (jobs.length > 0) {
            await runRelayOnce();
          }
        }
      );

      const expirationWorkerId = await boss.work<OutboxJobPayload>(
        BOOKING_EXPIRATIONS_QUEUE,
        workOptions,
        expirationHandler
      );
      domainWorkerIds.set(BOOKING_EXPIRATIONS_QUEUE, expirationWorkerId);

      const reminderWorkerId = await boss.work<OutboxJobPayload>(
        BOOKING_REMINDERS_QUEUE,
        workOptions,
        reminderHandler
      );
      domainWorkerIds.set(BOOKING_REMINDERS_QUEUE, reminderWorkerId);

      const whatsappWorkerId = await boss.work<OutboxJobPayload>(
        WHATSAPP_OUTBOUND_QUEUE,
        workOptions,
        whatsappOutboundHandler
      );
      domainWorkerIds.set(WHATSAPP_OUTBOUND_QUEUE, whatsappWorkerId);

      started = true;

      const intervalMs = Math.max(250, pollIntervalMs);
      relayTimer = setInterval(() => {
        if (stopped) {
          return;
        }
        void runRelayOnce().catch((error: unknown) => {
          console.error("[worker:outbox-relay] Error al despachar outbox:", error);
        });
      }, intervalMs);
      relayTimer.unref();
    },

    async relayOnce(now?: Date): Promise<RelayDueOutboxEventsResult> {
      return runRelayOnce(now);
    },

    async stop(): Promise<void> {
      if (stopped) {
        return;
      }
      stopped = true;

      if (relayTimer) {
        clearInterval(relayTimer);
        relayTimer = null;
      }

      if (inFlightRelay) {
        await inFlightRelay.catch(() => undefined);
      }

      if (started) {
        await boss.stop({ graceful: true });
      }

      await pool.end();
    }
  };
}
