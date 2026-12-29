import {
  InvalidTimeSlotError,
  TenantContextMissingError,
  type TimeSlot
} from "@agenda-core/core";
import { and, asc, eq, isNull, or, sql } from "drizzle-orm";
import type { DbExecutor, DbTransaction } from "../client";
import {
  groupSessions,
  scheduleBlocks,
  workingSchedules,
  type GroupSession,
  type ScheduleBlock,
  type WorkingSchedule
} from "../schema";
import { isDbTransaction, isValidUuid, withTenant } from "../tenant";
import { serializeTstzRange } from "../types/tstzrange";

export interface WorkingScheduleWindow {
  readonly startTime: string;
  readonly endTime: string;
}

export interface ListWorkingSchedulesForDayParams {
  readonly tenantId: string;
  readonly resourceId?: string | null;
  readonly dayOfWeek: number;
}

export interface ListScheduleBlocksForRangeParams {
  readonly tenantId: string;
  readonly resourceId?: string | null;
  readonly rangeStart: Date;
  readonly rangeEnd: Date;
}

export interface ScheduleBlockRangeItem extends ScheduleBlock {
  readonly start: Date;
  readonly end: Date;
}

export interface ListGroupOccupanciesForRangeParams {
  readonly tenantId: string;
  readonly resourceId: string;
  readonly serviceId?: string;
  readonly rangeStart: Date;
  readonly rangeEnd: Date;
}

export interface GroupOccupancyRangeItem extends GroupSession {
  readonly start: Date;
  readonly end: Date;
}

export interface UpsertWorkingScheduleItem {
  readonly id?: string;
  readonly resourceId?: string | null;
  readonly dayOfWeek: number;
  readonly startTime: string;
  readonly endTime: string;
  readonly isActive?: boolean;
}

export interface CreateScheduleBlockInput {
  readonly id?: string;
  readonly tenantId: string;
  readonly resourceId?: string | null;
  readonly blockSlot: TimeSlot;
  readonly reason?: string | null;
}

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function assertValidTenantId(tenantId: string): string {
  const normalizedTenantId = normalizeString(tenantId);
  if (normalizedTenantId.length === 0 || !isValidUuid(normalizedTenantId)) {
    throw new TenantContextMissingError(
      "Se requiere un tenantId UUID válido para ejecutar consultas con aislamiento multi-tenant."
    );
  }
  return normalizedTenantId;
}

function assertValidDateRange(rangeStart: Date, rangeEnd: Date): void {
  if (
    !(rangeStart instanceof Date) ||
    !(rangeEnd instanceof Date) ||
    Number.isNaN(rangeStart.getTime()) ||
    Number.isNaN(rangeEnd.getTime()) ||
    rangeStart.getTime() >= rangeEnd.getTime()
  ) {
    throw new InvalidTimeSlotError(
      "El rango de consulta debe tener una fecha de inicio anterior a la fecha de fin."
    );
  }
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

export async function listWorkingSchedulesForDay(
  executor: DbExecutor,
  params: ListWorkingSchedulesForDayParams
): Promise<WorkingScheduleWindow[] | null> {
  if (
    !Number.isInteger(params.dayOfWeek) ||
    params.dayOfWeek < 0 ||
    params.dayOfWeek > 6
  ) {
    throw new InvalidTimeSlotError(
      "El día de la semana (dayOfWeek) debe ser un entero entre 0 y 6."
    );
  }

  return runInTenantScope(
    executor,
    params.tenantId,
    async (tx, normalizedTenantId) => {
      const normalizedResourceId =
        params.resourceId !== undefined && params.resourceId !== null
          ? normalizeString(params.resourceId)
          : "";

      if (normalizedResourceId.length > 0 && isValidUuid(normalizedResourceId)) {
        const resourceSchedules = await tx
          .select()
          .from(workingSchedules)
          .where(
            and(
              eq(workingSchedules.tenantId, normalizedTenantId),
              eq(workingSchedules.resourceId, normalizedResourceId)
            )
          )
          .orderBy(asc(workingSchedules.startTime));

        if (resourceSchedules.length > 0) {
          return resourceSchedules
            .filter(
              (row) => row.dayOfWeek === params.dayOfWeek && row.isActive
            )
            .map((row) => ({
              startTime: row.startTime,
              endTime: row.endTime
            }));
        }
      }

      const globalSchedules = await tx
        .select()
        .from(workingSchedules)
        .where(
          and(
            eq(workingSchedules.tenantId, normalizedTenantId),
            isNull(workingSchedules.resourceId)
          )
        )
        .orderBy(asc(workingSchedules.startTime));

      if (globalSchedules.length > 0) {
        return globalSchedules
          .filter((row) => row.dayOfWeek === params.dayOfWeek && row.isActive)
          .map((row) => ({
            startTime: row.startTime,
            endTime: row.endTime
          }));
      }

      return null;
    }
  );
}

export async function listScheduleBlocksForRange(
  executor: DbExecutor,
  params: ListScheduleBlocksForRangeParams
): Promise<ScheduleBlockRangeItem[]> {
  assertValidDateRange(params.rangeStart, params.rangeEnd);

  return runInTenantScope(
    executor,
    params.tenantId,
    async (tx, normalizedTenantId) => {
      const normalizedResourceId =
        params.resourceId !== undefined && params.resourceId !== null
          ? normalizeString(params.resourceId)
          : "";

      const resourceFilter =
        normalizedResourceId.length > 0 && isValidUuid(normalizedResourceId)
          ? or(
              isNull(scheduleBlocks.resourceId),
              eq(scheduleBlocks.resourceId, normalizedResourceId)
            )
          : isNull(scheduleBlocks.resourceId);

      const rows = await tx
        .select()
        .from(scheduleBlocks)
        .where(
          and(
            eq(scheduleBlocks.tenantId, normalizedTenantId),
            resourceFilter,
            sql`${scheduleBlocks.blockSlot} && tstzrange(${params.rangeStart.toISOString()}::timestamptz, ${params.rangeEnd.toISOString()}::timestamptz, '[)')`
          )
        )
        .orderBy(sql`lower(${scheduleBlocks.blockSlot}) asc`);

      return rows.map((row) => ({
        ...row,
        start: row.blockSlot.start,
        end: row.blockSlot.end
      }));
    }
  );
}

export async function listGroupOccupanciesForRange(
  executor: DbExecutor,
  params: ListGroupOccupanciesForRangeParams
): Promise<GroupOccupancyRangeItem[]> {
  assertValidDateRange(params.rangeStart, params.rangeEnd);

  return runInTenantScope(
    executor,
    params.tenantId,
    async (tx, normalizedTenantId) => {
      const normalizedResourceId = normalizeString(params.resourceId);
      if (
        normalizedResourceId.length === 0 ||
        !isValidUuid(normalizedResourceId)
      ) {
        return [];
      }

      const normalizedServiceId =
        params.serviceId !== undefined
          ? normalizeString(params.serviceId)
          : undefined;

      if (
        normalizedServiceId !== undefined &&
        (normalizedServiceId.length === 0 || !isValidUuid(normalizedServiceId))
      ) {
        return [];
      }

      const rows = await tx
        .select()
        .from(groupSessions)
        .where(
          and(
            eq(groupSessions.tenantId, normalizedTenantId),
            eq(groupSessions.resourceId, normalizedResourceId),
            ...(normalizedServiceId
              ? [eq(groupSessions.serviceId, normalizedServiceId)]
              : []),
            sql`${groupSessions.bookedCount} > 0`,
            sql`${groupSessions.timeSlot} && tstzrange(${params.rangeStart.toISOString()}::timestamptz, ${params.rangeEnd.toISOString()}::timestamptz, '[)')`
          )
        )
        .orderBy(sql`lower(${groupSessions.timeSlot}) asc`);

      return rows.map((row) => ({
        ...row,
        start: row.timeSlot.start,
        end: row.timeSlot.end
      }));
    }
  );
}

export async function upsertWorkingSchedules(
  executor: DbExecutor,
  tenantId: string,
  items: readonly UpsertWorkingScheduleItem[]
): Promise<WorkingSchedule[]> {
  if (items.length === 0) {
    assertValidTenantId(tenantId);
    return [];
  }

  return runInTenantScope(
    executor,
    tenantId,
    async (tx, normalizedTenantId) => {
      const seenScopes = new Set<string>();

      for (const item of items) {
        const rawResourceId =
          item.resourceId !== undefined && item.resourceId !== null
            ? normalizeString(item.resourceId)
            : "";
        const normalizedResourceId =
          rawResourceId.length > 0 ? rawResourceId : null;
        const scopeKey = `${normalizedResourceId ?? "global"}:${item.dayOfWeek}`;

        if (seenScopes.has(scopeKey)) {
          continue;
        }
        seenScopes.add(scopeKey);

        await tx
          .delete(workingSchedules)
          .where(
            and(
              eq(workingSchedules.tenantId, normalizedTenantId),
              normalizedResourceId !== null
                ? eq(workingSchedules.resourceId, normalizedResourceId)
                : isNull(workingSchedules.resourceId),
              eq(workingSchedules.dayOfWeek, item.dayOfWeek)
            )
          );
      }

      const values = items.map((item) => {
        const rawResourceId =
          item.resourceId !== undefined && item.resourceId !== null
            ? normalizeString(item.resourceId)
            : "";
        const normalizedResourceId =
          rawResourceId.length > 0 ? rawResourceId : null;

        return {
          ...(item.id ? { id: item.id } : {}),
          tenantId: normalizedTenantId,
          resourceId: normalizedResourceId,
          dayOfWeek: item.dayOfWeek,
          startTime: item.startTime.trim(),
          endTime: item.endTime.trim(),
          isActive: item.isActive ?? true
        };
      });

      return tx.insert(workingSchedules).values(values).returning();
    }
  );
}

export async function createScheduleBlock(
  executor: DbExecutor,
  input: CreateScheduleBlockInput
): Promise<ScheduleBlock> {
  serializeTstzRange(input.blockSlot);

  return runInTenantScope(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      const normalizedResourceId =
        input.resourceId !== undefined && input.resourceId !== null
          ? normalizeString(input.resourceId)
          : null;

      const [created] = await tx
        .insert(scheduleBlocks)
        .values({
          ...(input.id ? { id: input.id } : {}),
          tenantId: normalizedTenantId,
          resourceId:
            normalizedResourceId && normalizedResourceId.length > 0
              ? normalizedResourceId
              : null,
          blockSlot: input.blockSlot,
          reason: input.reason ?? null
        })
        .returning();

      if (!created) {
        throw new Error("No se devolvió el bloqueo de horario creado.");
      }

      return created;
    }
  );
}
