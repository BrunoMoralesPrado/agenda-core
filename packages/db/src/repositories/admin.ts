import {
  DomainError,
  formatInTimeZone,
  InvalidTimeSlotError,
  localDateTimeToUtc,
  ResourceNotFoundError,
  TenantContextMissingError,
  type BookingStatus,
  type ResourceKind,
  type ServiceMode
} from "@agenda-core/core";
import { and, asc, eq, isNull, or, sql } from "drizzle-orm";
import type { DbExecutor, DbTransaction } from "../client";
import {
  bookings,
  resources,
  scheduleBlocks,
  services,
  workingSchedules,
  type Booking,
  type Resource,
  type ScheduleBlock,
  type Service,
  type WorkingSchedule
} from "../schema";
import { isDbTransaction, isValidUuid, withTenant } from "../tenant";

export interface ListTenantBookingsForRangeParams {
  readonly tenantId: string;
  readonly rangeStart: Date;
  readonly rangeEnd: Date;
  readonly status?: BookingStatus;
  readonly resourceId?: string;
}

export interface AdminBookingListItem extends Booking {
  readonly resourceName: string;
  readonly serviceName: string;
  readonly serviceDurationMinutes: number;
}

export interface CreateTenantResourceInput {
  readonly id?: string;
  readonly tenantId: string;
  readonly name: string;
  readonly kind: ResourceKind;
  readonly isActive?: boolean;
}

export interface UpdateTenantResourceInput {
  readonly tenantId: string;
  readonly resourceId: string;
  readonly name?: string;
  readonly kind?: ResourceKind;
  readonly isActive?: boolean;
}

export interface CreateTenantServiceInput {
  readonly id?: string;
  readonly tenantId: string;
  readonly name: string;
  readonly durationMinutes: number;
  readonly priceCents: number;
  readonly mode: ServiceMode;
  readonly capacity: number;
}

export interface UpdateTenantServiceInput {
  readonly tenantId: string;
  readonly serviceId: string;
  readonly name?: string;
  readonly durationMinutes?: number;
  readonly priceCents?: number;
  readonly mode?: ServiceMode;
  readonly capacity?: number;
}

export interface ListAllWorkingSchedulesParams {
  readonly tenantId: string;
  readonly resourceId?: string | null;
}

export interface ReplaceWorkingScheduleItem {
  readonly id?: string;
  readonly dayOfWeek: number;
  readonly startTime: string;
  readonly endTime: string;
  readonly isActive?: boolean;
}

export interface ReplaceWorkingSchedulesInput {
  readonly tenantId: string;
  readonly resourceId?: string | null;
  readonly items: readonly ReplaceWorkingScheduleItem[];
}

export interface ListUpcomingScheduleBlocksParams {
  readonly tenantId: string;
  readonly resourceId?: string | null;
  readonly from?: Date;
}

export interface DeleteScheduleBlockInput {
  readonly tenantId: string;
  readonly blockId: string;
}

export interface ListTenantBookingsSummaryByYearParams {
  readonly tenantId: string;
  readonly year: number;
  readonly timeZone: string;
  readonly resourceId?: string;
}

export interface TenantBookingSummaryDay {
  readonly date: string;
  readonly totalCount: number;
  readonly confirmedCount: number;
  readonly pendingCount: number;
  readonly cancelledCount: number;
  readonly hasBlock: boolean;
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function parseIsoDateToUtcMidnightMs(dateIso: string): number {
  const [yearStr, monthStr, dayStr] = dateIso.split("-");
  const date = new Date(Date.UTC(2000, 0, 1, 0, 0, 0, 0));
  date.setUTCFullYear(Number(yearStr), Number(monthStr) - 1, Number(dayStr));
  return date.getTime();
}

function formatUtcMidnightMsToIsoDate(utcMs: number): string {
  const date = new Date(utcMs);
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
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

function assertValidServiceCapacity(mode: ServiceMode, capacity: number): void {
  const isValid =
    mode === "one_to_one"
      ? Number.isInteger(capacity) && capacity === 1
      : mode === "group" && Number.isInteger(capacity) && capacity > 1;

  if (!isValid) {
    throw new DomainError(
      mode === "one_to_one"
        ? "Los servicios 1:1 deben tener una capacidad exacta de 1."
        : "Los servicios grupales deben tener una capacidad mayor a 1.",
      "INVALID_SERVICE_CAPACITY",
      400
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

export async function listTenantBookingsForRange(
  executor: DbExecutor,
  params: ListTenantBookingsForRangeParams
): Promise<AdminBookingListItem[]> {
  assertValidDateRange(params.rangeStart, params.rangeEnd);

  return runInTenantScope(
    executor,
    params.tenantId,
    async (tx, normalizedTenantId) => {
      const normalizedResourceId =
        params.resourceId !== undefined
          ? normalizeString(params.resourceId)
          : undefined;

      if (
        normalizedResourceId !== undefined &&
        (normalizedResourceId.length === 0 ||
          !isValidUuid(normalizedResourceId))
      ) {
        return [];
      }

      const rows = await tx
        .select({
          id: bookings.id,
          tenantId: bookings.tenantId,
          resourceId: bookings.resourceId,
          serviceId: bookings.serviceId,
          mode: bookings.mode,
          timeSlot: bookings.timeSlot,
          status: bookings.status,
          customerName: bookings.customerName,
          customerPhone: bookings.customerPhone,
          generalNote: bookings.generalNote,
          expiresAt: bookings.expiresAt,
          groupSessionId: bookings.groupSessionId,
          createdAt: bookings.createdAt,
          resourceName: resources.name,
          serviceName: services.name,
          serviceDurationMinutes: services.durationMinutes
        })
        .from(bookings)
        .innerJoin(
          resources,
          and(
            eq(resources.tenantId, bookings.tenantId),
            eq(resources.id, bookings.resourceId)
          )
        )
        .innerJoin(
          services,
          and(
            eq(services.tenantId, bookings.tenantId),
            eq(services.id, bookings.serviceId)
          )
        )
        .where(
          and(
            eq(bookings.tenantId, normalizedTenantId),
            sql`${bookings.timeSlot} && tstzrange(${params.rangeStart.toISOString()}::timestamptz, ${params.rangeEnd.toISOString()}::timestamptz, '[)')`,
            ...(params.status !== undefined
              ? [eq(bookings.status, params.status)]
              : []),
            ...(normalizedResourceId !== undefined
              ? [eq(bookings.resourceId, normalizedResourceId)]
              : [])
          )
        )
        .orderBy(sql`lower(${bookings.timeSlot}) ASC`, asc(bookings.createdAt));

      return rows;
    }
  );
}

export async function createTenantResource(
  executor: DbExecutor,
  input: CreateTenantResourceInput
): Promise<Resource> {
  return runInTenantScope(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      const [created] = await tx
        .insert(resources)
        .values({
          ...(input.id ? { id: input.id } : {}),
          tenantId: normalizedTenantId,
          name: input.name.trim(),
          kind: input.kind,
          isActive: input.isActive ?? true
        })
        .returning();

      if (!created) {
        throw new Error("No se devolvió el recurso creado.");
      }

      return created;
    }
  );
}

export async function updateTenantResource(
  executor: DbExecutor,
  input: UpdateTenantResourceInput
): Promise<Resource | null> {
  const normalizedResourceId = normalizeString(input.resourceId);

  return runInTenantScope(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      if (
        normalizedResourceId.length === 0 ||
        !isValidUuid(normalizedResourceId)
      ) {
        return null;
      }

      const updates: Partial<{
        name: string;
        kind: ResourceKind;
        isActive: boolean;
      }> = {};

      if (input.name !== undefined) {
        updates.name = input.name.trim();
      }
      if (input.kind !== undefined) {
        updates.kind = input.kind;
      }
      if (input.isActive !== undefined) {
        updates.isActive = input.isActive;
      }

      if (Object.keys(updates).length === 0) {
        const [existing] = await tx
          .select()
          .from(resources)
          .where(
            and(
              eq(resources.tenantId, normalizedTenantId),
              eq(resources.id, normalizedResourceId)
            )
          )
          .limit(1);

        return existing ?? null;
      }

      const [updated] = await tx
        .update(resources)
        .set(updates)
        .where(
          and(
            eq(resources.tenantId, normalizedTenantId),
            eq(resources.id, normalizedResourceId)
          )
        )
        .returning();

      return updated ?? null;
    }
  );
}

export async function createTenantService(
  executor: DbExecutor,
  input: CreateTenantServiceInput
): Promise<Service> {
  assertValidServiceCapacity(input.mode, input.capacity);

  return runInTenantScope(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      const [created] = await tx
        .insert(services)
        .values({
          ...(input.id ? { id: input.id } : {}),
          tenantId: normalizedTenantId,
          name: input.name.trim(),
          durationMinutes: input.durationMinutes,
          priceCents: input.priceCents,
          mode: input.mode,
          capacity: input.capacity
        })
        .returning();

      if (!created) {
        throw new Error("No se devolvió el servicio creado.");
      }

      return created;
    }
  );
}

export async function updateTenantService(
  executor: DbExecutor,
  input: UpdateTenantServiceInput
): Promise<Service | null> {
  const normalizedServiceId = normalizeString(input.serviceId);

  return runInTenantScope(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      if (
        normalizedServiceId.length === 0 ||
        !isValidUuid(normalizedServiceId)
      ) {
        return null;
      }

      const [existing] = await tx
        .select()
        .from(services)
        .where(
          and(
            eq(services.tenantId, normalizedTenantId),
            eq(services.id, normalizedServiceId)
          )
        )
        .limit(1);

      if (!existing) {
        return null;
      }

      const effectiveMode: ServiceMode = input.mode ?? existing.mode;
      const effectiveCapacity: number = input.capacity ?? existing.capacity;
      assertValidServiceCapacity(effectiveMode, effectiveCapacity);

      const updates: Partial<{
        name: string;
        durationMinutes: number;
        priceCents: number;
        mode: ServiceMode;
        capacity: number;
      }> = {};

      if (input.name !== undefined) {
        updates.name = input.name.trim();
      }
      if (input.durationMinutes !== undefined) {
        updates.durationMinutes = input.durationMinutes;
      }
      if (input.priceCents !== undefined) {
        updates.priceCents = input.priceCents;
      }
      if (input.mode !== undefined) {
        updates.mode = input.mode;
      }
      if (input.capacity !== undefined) {
        updates.capacity = input.capacity;
      }

      if (Object.keys(updates).length === 0) {
        return existing;
      }

      const [updated] = await tx
        .update(services)
        .set(updates)
        .where(
          and(
            eq(services.tenantId, normalizedTenantId),
            eq(services.id, normalizedServiceId)
          )
        )
        .returning();

      return updated ?? null;
    }
  );
}

export async function listAllWorkingSchedules(
  executor: DbExecutor,
  params: ListAllWorkingSchedulesParams
): Promise<WorkingSchedule[]> {
  return runInTenantScope(
    executor,
    params.tenantId,
    async (tx, normalizedTenantId) => {
      let resourceCondition;
      if (params.resourceId === undefined) {
        resourceCondition = undefined;
      } else if (params.resourceId === null) {
        resourceCondition = isNull(workingSchedules.resourceId);
      } else {
        const normalizedResourceId = normalizeString(params.resourceId);
        if (
          normalizedResourceId.length === 0 ||
          !isValidUuid(normalizedResourceId)
        ) {
          return [];
        }
        resourceCondition = eq(
          workingSchedules.resourceId,
          normalizedResourceId
        );
      }

      return tx
        .select()
        .from(workingSchedules)
        .where(
          and(
            eq(workingSchedules.tenantId, normalizedTenantId),
            ...(resourceCondition ? [resourceCondition] : [])
          )
        )
        .orderBy(
          sql`${workingSchedules.resourceId} ASC NULLS FIRST`,
          asc(workingSchedules.dayOfWeek),
          asc(workingSchedules.startTime)
        );
    }
  );
}

export async function replaceWorkingSchedules(
  executor: DbExecutor,
  input: ReplaceWorkingSchedulesInput
): Promise<WorkingSchedule[]> {
  return runInTenantScope(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      let normalizedResourceId: string | null = null;
      if (input.resourceId !== undefined && input.resourceId !== null) {
        const trimmed = normalizeString(input.resourceId);
        if (trimmed.length === 0 || !isValidUuid(trimmed)) {
          throw new ResourceNotFoundError(
            "No encontramos el recurso solicitado."
          );
        }

        const [resource] = await tx
          .select({ id: resources.id })
          .from(resources)
          .where(
            and(
              eq(resources.tenantId, normalizedTenantId),
              eq(resources.id, trimmed)
            )
          )
          .limit(1);

        if (!resource) {
          throw new ResourceNotFoundError(
            "No encontramos el recurso solicitado."
          );
        }
        normalizedResourceId = trimmed;
      }

      await tx
        .delete(workingSchedules)
        .where(
          and(
            eq(workingSchedules.tenantId, normalizedTenantId),
            normalizedResourceId === null
              ? isNull(workingSchedules.resourceId)
              : eq(workingSchedules.resourceId, normalizedResourceId)
          )
        );

      if (input.items.length === 0) {
        return [];
      }

      const sortedItems = [...input.items].sort((a, b) => {
        if (a.dayOfWeek !== b.dayOfWeek) {
          return a.dayOfWeek - b.dayOfWeek;
        }
        return a.startTime.localeCompare(b.startTime);
      });

      const values = sortedItems.map((item) => ({
        ...(item.id ? { id: item.id } : {}),
        tenantId: normalizedTenantId,
        resourceId: normalizedResourceId,
        dayOfWeek: item.dayOfWeek,
        startTime: item.startTime.trim(),
        endTime: item.endTime.trim(),
        isActive: item.isActive ?? true
      }));

      return tx.insert(workingSchedules).values(values).returning();
    }
  );
}

export async function listUpcomingScheduleBlocks(
  executor: DbExecutor,
  params: ListUpcomingScheduleBlocksParams
): Promise<ScheduleBlock[]> {
  const effectiveFrom = params.from ?? new Date();
  if (
    !(effectiveFrom instanceof Date) ||
    Number.isNaN(effectiveFrom.getTime())
  ) {
    throw new InvalidTimeSlotError(
      "La fecha de corte para consultar bloqueos no es válida."
    );
  }

  return runInTenantScope(
    executor,
    params.tenantId,
    async (tx, normalizedTenantId) => {
      let resourceCondition;
      if (params.resourceId === undefined) {
        resourceCondition = undefined;
      } else if (params.resourceId === null) {
        resourceCondition = isNull(scheduleBlocks.resourceId);
      } else {
        const normalizedResourceId = normalizeString(params.resourceId);
        if (
          normalizedResourceId.length === 0 ||
          !isValidUuid(normalizedResourceId)
        ) {
          return [];
        }
        resourceCondition = eq(scheduleBlocks.resourceId, normalizedResourceId);
      }

      return tx
        .select()
        .from(scheduleBlocks)
        .where(
          and(
            eq(scheduleBlocks.tenantId, normalizedTenantId),
            ...(resourceCondition ? [resourceCondition] : []),
            sql`upper(${scheduleBlocks.blockSlot}) > ${effectiveFrom.toISOString()}::timestamptz`
          )
        )
        .orderBy(sql`lower(${scheduleBlocks.blockSlot}) ASC`);
    }
  );
}

export async function deleteScheduleBlock(
  executor: DbExecutor,
  input: DeleteScheduleBlockInput
): Promise<boolean> {
  const normalizedBlockId = normalizeString(input.blockId);

  return runInTenantScope(
    executor,
    input.tenantId,
    async (tx, normalizedTenantId) => {
      if (normalizedBlockId.length === 0 || !isValidUuid(normalizedBlockId)) {
        return false;
      }

      const deleted = await tx
        .delete(scheduleBlocks)
        .where(
          and(
            eq(scheduleBlocks.tenantId, normalizedTenantId),
            eq(scheduleBlocks.id, normalizedBlockId)
          )
        )
        .returning({ id: scheduleBlocks.id });

      return deleted.length > 0;
    }
  );
}

export async function listTenantBookingsSummaryByYear(
  executor: DbExecutor,
  params: ListTenantBookingsSummaryByYearParams
): Promise<TenantBookingSummaryDay[]> {
  if (
    !Number.isInteger(params.year) ||
    params.year < 1970 ||
    params.year > 2100
  ) {
    throw new InvalidTimeSlotError(
      "El año solicitado para el resumen anual de reservas no es válido."
    );
  }

  const yearPrefix = String(params.year).padStart(4, "0");
  const nextYearPrefix = String(params.year + 1).padStart(4, "0");
  const rangeStart = localDateTimeToUtc(
    `${yearPrefix}-01-01`,
    "00:00",
    params.timeZone
  );
  const rangeEnd = localDateTimeToUtc(
    `${nextYearPrefix}-01-01`,
    "00:00",
    params.timeZone
  );

  return runInTenantScope(
    executor,
    params.tenantId,
    async (tx, normalizedTenantId) => {
      const normalizedResourceId =
        params.resourceId !== undefined
          ? normalizeString(params.resourceId)
          : undefined;

      if (
        normalizedResourceId !== undefined &&
        (normalizedResourceId.length === 0 ||
          !isValidUuid(normalizedResourceId))
      ) {
        return [];
      }

      const bookingRows = await tx
        .select({
          timeSlot: bookings.timeSlot,
          status: bookings.status
        })
        .from(bookings)
        .where(
          and(
            eq(bookings.tenantId, normalizedTenantId),
            sql`lower(${bookings.timeSlot}) >= ${rangeStart.toISOString()}::timestamptz AND lower(${bookings.timeSlot}) < ${rangeEnd.toISOString()}::timestamptz`,
            ...(normalizedResourceId !== undefined
              ? [eq(bookings.resourceId, normalizedResourceId)]
              : [])
          )
        );

      const blockRows = await tx
        .select({
          blockSlot: scheduleBlocks.blockSlot
        })
        .from(scheduleBlocks)
        .where(
          and(
            eq(scheduleBlocks.tenantId, normalizedTenantId),
            sql`${scheduleBlocks.blockSlot} && tstzrange(${rangeStart.toISOString()}::timestamptz, ${rangeEnd.toISOString()}::timestamptz, '[)')`,
            ...(normalizedResourceId !== undefined
              ? [
                  or(
                    isNull(scheduleBlocks.resourceId),
                    eq(scheduleBlocks.resourceId, normalizedResourceId)
                  )
                ]
              : [])
          )
        );

      interface MutableDaySummary {
        totalCount: number;
        confirmedCount: number;
        pendingCount: number;
        cancelledCount: number;
        hasBlock: boolean;
      }

      const summaryMap = new Map<string, MutableDaySummary>();

      const getOrCreateDay = (dateIso: string): MutableDaySummary => {
        let entry = summaryMap.get(dateIso);
        if (!entry) {
          entry = {
            totalCount: 0,
            confirmedCount: 0,
            pendingCount: 0,
            cancelledCount: 0,
            hasBlock: false
          };
          summaryMap.set(dateIso, entry);
        }
        return entry;
      };

      for (const row of bookingRows) {
        const localDate = formatInTimeZone(
          row.timeSlot.start,
          params.timeZone
        ).date;
        if (!localDate.startsWith(`${yearPrefix}-`)) {
          continue;
        }

        const day = getOrCreateDay(localDate);
        day.totalCount += 1;
        if (row.status === "confirmed") {
          day.confirmedCount += 1;
        } else if (row.status === "pending") {
          day.pendingCount += 1;
        } else if (row.status === "cancelled") {
          day.cancelledCount += 1;
        }
      }

      const rangeStartMs = rangeStart.getTime();
      const rangeEndMs = rangeEnd.getTime();

      for (const row of blockRows) {
        const clampedStartMs = Math.max(
          row.blockSlot.start.getTime(),
          rangeStartMs
        );
        const clampedEndMs = Math.min(row.blockSlot.end.getTime(), rangeEndMs);
        if (clampedStartMs >= clampedEndMs) {
          continue;
        }

        const startLocalDate = formatInTimeZone(
          new Date(clampedStartMs),
          params.timeZone
        ).date;
        const inclusiveEndLocalDate = formatInTimeZone(
          new Date(clampedEndMs - 1),
          params.timeZone
        ).date;

        const startUtcMidnightMs = parseIsoDateToUtcMidnightMs(startLocalDate);
        const endUtcMidnightMs = parseIsoDateToUtcMidnightMs(
          inclusiveEndLocalDate
        );

        for (
          let currentUtcMs = startUtcMidnightMs;
          currentUtcMs <= endUtcMidnightMs;
          currentUtcMs += ONE_DAY_MS
        ) {
          const dateIso = formatUtcMidnightMsToIsoDate(currentUtcMs);
          if (!dateIso.startsWith(`${yearPrefix}-`)) {
            continue;
          }
          const day = getOrCreateDay(dateIso);
          day.hasBlock = true;
        }
      }

      return Array.from(summaryMap.entries())
        .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
        .map(([date, summary]) => ({
          date,
          totalCount: summary.totalCount,
          confirmedCount: summary.confirmedCount,
          pendingCount: summary.pendingCount,
          cancelledCount: summary.cancelledCount,
          hasBlock: summary.hasBlock
        }));
    }
  );
}
