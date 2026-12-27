import { TenantContextMissingError } from "@agenda-core/core";
import { and, eq, sql } from "drizzle-orm";
import type { DbExecutor, DbTransaction } from "../client";
import {
  outboxEvents,
  type OutboxEvent,
  type OutboxEventStatus,
  type OutboxEventType
} from "../schema";
import { isDbTransaction, isValidUuid, withTenant } from "../tenant";

export interface ClaimDueOutboxEventsParams {
  readonly tenantId: string;
  readonly limit?: number;
  readonly now?: Date;
}

export interface MarkOutboxEventProcessedParams {
  readonly tenantId: string;
  readonly eventId: string;
  readonly processedAt?: Date;
}

export interface MarkOutboxEventFailedParams {
  readonly tenantId: string;
  readonly eventId: string;
  readonly errorMessage: string;
  readonly retryAt?: Date | null;
}

interface RawOutboxEventRow {
  readonly id: string;
  readonly tenant_id: string;
  readonly booking_id: string | null;
  readonly event_type: OutboxEventType;
  readonly payload: Record<string, unknown> | string | null;
  readonly status: OutboxEventStatus;
  readonly run_at: Date | string;
  readonly attempts: number | string;
  readonly last_error: string | null;
  readonly dispatched_at: Date | string | null;
  readonly processed_at: Date | string | null;
  readonly created_at: Date | string;
}

function assertValidTenantId(tenantId: string): string {
  const normalized = typeof tenantId === "string" ? tenantId.trim() : "";
  if (normalized.length === 0 || !isValidUuid(normalized)) {
    throw new TenantContextMissingError(
      "Se requiere un tenantId UUID válido para ejecutar consultas con aislamiento multi-tenant."
    );
  }
  return normalized;
}

async function runInTenantScope<T>(
  executor: DbExecutor,
  tenantId: string,
  fn: (tx: DbTransaction, normalizedTenantId: string) => Promise<T>
): Promise<T> {
  const normalizedTenantId = assertValidTenantId(tenantId);
  if (isDbTransaction(executor)) {
    return fn(executor, normalizedTenantId);
  }
  return withTenant(executor, normalizedTenantId, (tx) =>
    fn(tx, normalizedTenantId)
  );
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function parsePayload(
  raw: Record<string, unknown> | string | null
): Record<string, unknown> {
  if (!raw) {
    return {};
  }
  if (typeof raw === "string") {
    return JSON.parse(raw) as Record<string, unknown>;
  }
  return raw;
}

function mapRawOutboxEventRow(row: RawOutboxEventRow): OutboxEvent {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    bookingId: row.booking_id ?? null,
    eventType: row.event_type,
    payload: parsePayload(row.payload),
    status: row.status,
    runAt: toDate(row.run_at),
    attempts: Number(row.attempts),
    lastError: row.last_error ?? null,
    dispatchedAt: row.dispatched_at ? toDate(row.dispatched_at) : null,
    processedAt: row.processed_at ? toDate(row.processed_at) : null,
    createdAt: toDate(row.created_at)
  };
}

export async function claimDueOutboxEvents(
  executor: DbExecutor,
  params: ClaimDueOutboxEventsParams
): Promise<OutboxEvent[]> {
  const requestedLimit = params.limit ?? 25;
  if (requestedLimit <= 0) {
    assertValidTenantId(params.tenantId);
    return [];
  }
  const effectiveLimit = Math.min(Math.max(Math.trunc(requestedLimit), 1), 500);
  const now = params.now ?? new Date();
  const nowIso = now.toISOString();

  return runInTenantScope(
    executor,
    params.tenantId,
    async (tx, normalizedTenantId) => {
      const result = await tx.execute(sql`
        WITH cte AS (
          SELECT id
          FROM outbox_events
          WHERE tenant_id = ${normalizedTenantId}::uuid
            AND status = 'pending'
            AND run_at <= ${nowIso}::timestamptz
          ORDER BY run_at ASC, created_at ASC
          LIMIT ${effectiveLimit}
          FOR UPDATE SKIP LOCKED
        )
        UPDATE outbox_events
        SET status = 'dispatched',
            dispatched_at = ${nowIso}::timestamptz,
            attempts = attempts + 1
        FROM cte
        WHERE outbox_events.id = cte.id
        RETURNING outbox_events.*
      `);

      const mapped = (result.rows as unknown as RawOutboxEventRow[]).map(
        mapRawOutboxEventRow
      );
      mapped.sort((a, b) => a.runAt.getTime() - b.runAt.getTime());
      return mapped;
    }
  );
}

export async function markOutboxEventProcessed(
  executor: DbExecutor,
  params: MarkOutboxEventProcessedParams
): Promise<OutboxEvent | null> {
  const eventId = params.eventId.trim();
  const processedAt = params.processedAt ?? new Date();

  return runInTenantScope(
    executor,
    params.tenantId,
    async (tx, normalizedTenantId) => {
      if (!isValidUuid(eventId)) {
        return null;
      }

      const [updated] = await tx
        .update(outboxEvents)
        .set({
          status: "processed",
          processedAt,
          lastError: null
        })
        .where(
          and(
            eq(outboxEvents.tenantId, normalizedTenantId),
            eq(outboxEvents.id, eventId)
          )
        )
        .returning();

      return updated ?? null;
    }
  );
}

export async function markOutboxEventFailed(
  executor: DbExecutor,
  params: MarkOutboxEventFailedParams
): Promise<OutboxEvent | null> {
  const eventId = params.eventId.trim();

  return runInTenantScope(
    executor,
    params.tenantId,
    async (tx, normalizedTenantId) => {
      if (!isValidUuid(eventId)) {
        return null;
      }

      const [updated] = await tx
        .update(outboxEvents)
        .set(
          params.retryAt
            ? {
                status: "pending",
                runAt: params.retryAt,
                lastError: params.errorMessage
              }
            : {
                status: "failed",
                lastError: params.errorMessage
              }
        )
        .where(
          and(
            eq(outboxEvents.tenantId, normalizedTenantId),
            eq(outboxEvents.id, eventId)
          )
        )
        .returning();

      return updated ?? null;
    }
  );
}
