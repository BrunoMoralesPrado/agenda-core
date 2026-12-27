import {
  claimDueOutboxEvents,
  listPublicTenants,
  markOutboxEventFailed,
  withTenant,
  type DbClient
} from "@agenda-core/db";
import type PgBoss from "pg-boss";
import {
  outboxJobPayloadSchema,
  resolveQueueForEventType,
  type DomainQueueName
} from "../queues";

const DEFAULT_CLAIM_LIMIT = 50;
const DEFAULT_RETRY_DELAY_MS = 30_000;

export interface RelayDueOutboxEventsParams {
  readonly db: DbClient;
  readonly boss: Pick<PgBoss, "send">;
  readonly now?: Date;
  readonly claimLimitPerTenant?: number;
  readonly retryDelayMs?: number;
  readonly onQueueEnqueued?: (queueName: DomainQueueName) => void;
}

export interface RelayDueOutboxEventsResult {
  readonly tenantsScanned: number;
  readonly claimedCount: number;
  readonly enqueuedCount: number;
  readonly failedCount: number;
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

export async function relayDueOutboxEvents(
  params: RelayDueOutboxEventsParams
): Promise<RelayDueOutboxEventsResult> {
  const effectiveNow = params.now ?? new Date();
  const claimLimit = params.claimLimitPerTenant ?? DEFAULT_CLAIM_LIMIT;
  const retryDelayMs = params.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;

  const publicTenants = await listPublicTenants(params.db);

  let claimedCount = 0;
  let enqueuedCount = 0;
  let failedCount = 0;
  const touchedQueues = new Set<DomainQueueName>();

  for (const tenant of publicTenants) {
    const dueEvents = await withTenant(params.db, tenant.id, (tx) =>
      claimDueOutboxEvents(tx, {
        tenantId: tenant.id,
        limit: claimLimit,
        now: effectiveNow
      })
    );

    claimedCount += dueEvents.length;

    for (const event of dueEvents) {
      const parsed = outboxJobPayloadSchema.safeParse({
        eventId: event.id,
        tenantId: event.tenantId,
        bookingId: event.bookingId,
        eventType: event.eventType,
        payload: event.payload
      });

      if (!parsed.success) {
        failedCount += 1;
        await markOutboxEventFailed(params.db, {
          tenantId: event.tenantId,
          eventId: event.id,
          errorMessage: parsed.error.issues
            .map((issue) => issue.message)
            .join("; "),
          retryAt: null
        });
        continue;
      }

      const jobPayload = parsed.data;
      const queueName = resolveQueueForEventType(jobPayload.eventType);

      try {
        await params.boss.send(queueName, jobPayload, {
          singletonKey: event.id
        });
        enqueuedCount += 1;
        touchedQueues.add(queueName);
      } catch (enqueueError: unknown) {
        failedCount += 1;
        const retryAt = new Date(effectiveNow.getTime() + retryDelayMs);
        await markOutboxEventFailed(params.db, {
          tenantId: event.tenantId,
          eventId: event.id,
          errorMessage: toErrorMessage(enqueueError),
          retryAt
        });
      }
    }
  }

  if (params.onQueueEnqueued) {
    for (const queueName of touchedQueues) {
      params.onQueueEnqueued(queueName);
    }
  }

  return {
    tenantsScanned: publicTenants.length,
    claimedCount,
    enqueuedCount,
    failedCount
  };
}
