import type { AvailableSlot } from "@agenda-core/api";
import {
  calculateAvailableGroupSlots,
  calculateAvailableSlots,
  DEFAULT_WORKING_WINDOW,
  formatInTimeZone,
  getDayOfWeekInTimeZone,
  localDateTimeToUtc,
  type ServiceMode,
  type TimeSlot,
  type WorkingWindow
} from "@agenda-core/core";
import {
  getTenantServiceAndResource,
  isDbTransaction,
  listBlockingBookingsForRange,
  listGroupOccupanciesForRange,
  listOneToOneBlockingBookingsForRange,
  listScheduleBlocksForRange,
  listWorkingSchedulesForDay,
  withTenant,
  type DbClient,
  type DbExecutor,
  type Resource,
  type Service
} from "@agenda-core/db";

export interface ResolveEffectiveWorkingWindowsParams {
  readonly tenantId: string;
  readonly resourceId?: string | null;
  readonly date: string;
  readonly timeZone: string;
}

export interface AvailabilityTenantContext {
  readonly id: string;
  readonly timezone: string;
}

export interface AvailabilityServiceContext {
  readonly id: string;
  readonly durationMinutes: number;
  readonly mode: ServiceMode;
  readonly capacity: number;
}

export interface AvailabilityResourceContext {
  readonly id: string;
}

export interface GetAvailabilityForDateParams {
  readonly tenant: AvailabilityTenantContext;
  readonly service: AvailabilityServiceContext;
  readonly resource: AvailabilityResourceContext;
  readonly date: string;
}

export interface GetAvailabilityForDateResult {
  readonly slots: AvailableSlot[];
}

export interface ResolveServiceResourceAndAvailabilityParams {
  readonly tenant: AvailabilityTenantContext;
  readonly serviceId: string;
  readonly resourceId?: string;
  readonly date: string;
}

export interface ResolveServiceResourceAndAvailabilityResult {
  readonly service: Service;
  readonly resource: Resource;
  readonly slots: AvailableSlot[];
}

export async function resolveEffectiveWorkingWindows(
  tx: DbExecutor,
  params: ResolveEffectiveWorkingWindowsParams
): Promise<WorkingWindow[]> {
  const dayOfWeek = getDayOfWeekInTimeZone(params.date, params.timeZone);
  const schedules = await listWorkingSchedulesForDay(tx, {
    tenantId: params.tenantId,
    resourceId: params.resourceId,
    dayOfWeek
  });

  if (schedules === null) {
    return [DEFAULT_WORKING_WINDOW];
  }

  if (schedules.length === 0) {
    return [];
  }

  return schedules.map((window) => ({
    startTime: window.startTime,
    endTime: window.endTime
  }));
}

function mapSlotToAvailableSlot(
  slot: TimeSlot & {
    readonly remainingSpots?: number;
    readonly capacity?: number;
  },
  timeZone: string
): AvailableSlot {
  return {
    startAt: slot.start.toISOString(),
    endAt: slot.end.toISOString(),
    localStart: formatInTimeZone(slot.start, timeZone).time,
    localEnd: formatInTimeZone(slot.end, timeZone).time,
    ...(slot.remainingSpots !== undefined
      ? {
          remainingSpots: slot.remainingSpots,
          capacity: slot.capacity
        }
      : {})
  };
}

async function computeAvailabilityInTx(
  tx: DbExecutor,
  params: GetAvailabilityForDateParams
): Promise<GetAvailabilityForDateResult> {
  const { tenant, service, resource, date } = params;

  const effectiveWindows = await resolveEffectiveWorkingWindows(tx, {
    tenantId: tenant.id,
    resourceId: resource.id,
    date,
    timeZone: tenant.timezone
  });

  if (effectiveWindows.length === 0) {
    return { slots: [] };
  }

  let minStartMs = Number.POSITIVE_INFINITY;
  let maxEndMs = Number.NEGATIVE_INFINITY;

  for (const window of effectiveWindows) {
    const startMs = localDateTimeToUtc(
      date,
      window.startTime,
      tenant.timezone
    ).getTime();
    const endMs = localDateTimeToUtc(
      date,
      window.endTime,
      tenant.timezone
    ).getTime();

    if (startMs < minStartMs) {
      minStartMs = startMs;
    }
    if (endMs > maxEndMs) {
      maxEndMs = endMs;
    }
  }

  const rangeStart = new Date(minStartMs);
  const rangeEnd = new Date(maxEndMs);

  const scheduleBlocks = await listScheduleBlocksForRange(tx, {
    tenantId: tenant.id,
    resourceId: resource.id,
    rangeStart,
    rangeEnd
  });

  const scheduleBlockRanges: TimeSlot[] = scheduleBlocks.map((block) => ({
    start: block.start,
    end: block.end
  }));

  if (service.mode === "one_to_one") {
    const [existingBookings, groupOccupancies] = await Promise.all([
      listBlockingBookingsForRange(tx, {
        tenantId: tenant.id,
        resourceId: resource.id,
        rangeStart,
        rangeEnd
      }),
      listGroupOccupanciesForRange(tx, {
        tenantId: tenant.id,
        resourceId: resource.id,
        rangeStart,
        rangeEnd
      })
    ]);

    const blockedRanges: TimeSlot[] = [
      ...scheduleBlockRanges,
      ...groupOccupancies.map((occupancy) => ({
        start: occupancy.start,
        end: occupancy.end
      }))
    ];

    const availableSlots = calculateAvailableSlots({
      date,
      timeZone: tenant.timezone,
      windows: effectiveWindows,
      durationMinutes: service.durationMinutes,
      existingBookings,
      blockedRanges
    });

    return {
      slots: availableSlots.map((slot) =>
        mapSlotToAvailableSlot(slot, tenant.timezone)
      )
    };
  }

  const [existingOneToOneBookings, allGroupOccupancies] = await Promise.all([
    listOneToOneBlockingBookingsForRange(tx, {
      tenantId: tenant.id,
      resourceId: resource.id,
      rangeStart,
      rangeEnd
    }),
    listGroupOccupanciesForRange(tx, {
      tenantId: tenant.id,
      resourceId: resource.id,
      rangeStart,
      rangeEnd
    })
  ]);

  const sameServiceOccupancies = allGroupOccupancies
    .filter((occupancy) => occupancy.serviceId === service.id)
    .map((occupancy) => ({
      start: occupancy.start,
      end: occupancy.end,
      bookedCount: occupancy.bookedCount,
      capacity: occupancy.capacity
    }));

  const otherGroupBlockedRanges: TimeSlot[] = allGroupOccupancies
    .filter((occupancy) => occupancy.serviceId !== service.id)
    .map((occupancy) => ({
      start: occupancy.start,
      end: occupancy.end
    }));

  const availableGroupSlots = calculateAvailableGroupSlots({
    date,
    timeZone: tenant.timezone,
    windows: effectiveWindows,
    durationMinutes: service.durationMinutes,
    capacity: service.capacity,
    existingOneToOneBookings,
    existingGroupOccupancies: sameServiceOccupancies,
    blockedRanges: [...scheduleBlockRanges, ...otherGroupBlockedRanges]
  });

  return {
    slots: availableGroupSlots.map((slot) =>
      mapSlotToAvailableSlot(slot, tenant.timezone)
    )
  };
}

export async function getAvailabilityForDate(
  executor: DbExecutor,
  params: GetAvailabilityForDateParams
): Promise<GetAvailabilityForDateResult> {
  if (isDbTransaction(executor)) {
    return computeAvailabilityInTx(executor, params);
  }

  return withTenant(executor, params.tenant.id, (tx) =>
    computeAvailabilityInTx(tx, params)
  );
}

export async function resolveServiceResourceAndAvailability(
  db: DbClient,
  params: ResolveServiceResourceAndAvailabilityParams
): Promise<ResolveServiceResourceAndAvailabilityResult> {
  return withTenant(db, params.tenant.id, async (tx) => {
    const { service, resource } = await getTenantServiceAndResource(tx, {
      tenantId: params.tenant.id,
      serviceId: params.serviceId,
      resourceId: params.resourceId
    });

    const { slots } = await computeAvailabilityInTx(tx, {
      tenant: params.tenant,
      service,
      resource,
      date: params.date
    });

    return {
      service,
      resource,
      slots
    };
  });
}
