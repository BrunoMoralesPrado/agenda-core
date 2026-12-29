import { InvalidTimeSlotError } from "./errors";
import {
  formatInTimeZone,
  getDayOfWeekInTimeZone,
  localDateTimeToUtc,
} from "./timezone";
import type {
  BookingStatus,
  ExistingBookingInterval,
  ExistingGroupOccupancy,
  GroupTimeSlot,
  TimeSlot,
  WorkingWindow,
} from "./types";

const MS_PER_MINUTE = 60_000;

export const DEFAULT_WORKING_WINDOW: WorkingWindow = {
  startTime: "09:00",
  endTime: "19:00",
};

export interface CalculateAvailableSlotsParams {
  readonly date: string;
  readonly timeZone: string;
  readonly window?: WorkingWindow;
  readonly windows?: readonly WorkingWindow[];
  readonly durationMinutes: number;
  readonly stepMinutes?: number;
  readonly existingBookings: readonly ExistingBookingInterval[];
  readonly blockedRanges?: readonly TimeSlot[];
}

export interface CalculateAvailableGroupSlotsParams {
  readonly date: string;
  readonly timeZone: string;
  readonly window?: WorkingWindow;
  readonly windows?: readonly WorkingWindow[];
  readonly durationMinutes: number;
  readonly stepMinutes?: number;
  readonly capacity: number;
  readonly existingOneToOneBookings: readonly ExistingBookingInterval[];
  readonly existingGroupOccupancies: readonly ExistingGroupOccupancy[];
  readonly blockedRanges?: readonly TimeSlot[];
}

interface MsInterval {
  readonly startMs: number;
  readonly endMs: number;
}

function assertValidTimeSlot(slot: TimeSlot): void {
  if (
    !(slot.start instanceof Date) ||
    !(slot.end instanceof Date) ||
    Number.isNaN(slot.start.getTime()) ||
    Number.isNaN(slot.end.getTime()) ||
    slot.start.getTime() >= slot.end.getTime()
  ) {
    throw new InvalidTimeSlotError(
      "El intervalo de horario debe tener una fecha de inicio anterior a la fecha de fin.",
    );
  }
}

function isBlockingBookingStatus(status: BookingStatus): boolean {
  return status === "pending" || status === "confirmed";
}

function assertPositiveIntegerMinutes(value: number, message: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new InvalidTimeSlotError(message);
  }
}

function resolveUtcWorkingWindows(
  date: string,
  timeZone: string,
  window: WorkingWindow | undefined,
  windows: readonly WorkingWindow[] | undefined,
): MsInterval[] {
  // Always validate date and timezone even when windows is explicitly empty.
  getDayOfWeekInTimeZone(date, timeZone);

  let rawWindows: readonly WorkingWindow[];
  if (windows !== undefined) {
    rawWindows = windows;
  } else if (window !== undefined) {
    rawWindows = [window];
  } else {
    throw new InvalidTimeSlotError(
      "Se debe indicar una ventana laboral (window o windows).",
    );
  }

  if (rawWindows.length === 0) {
    return [];
  }

  const seenWindowKeys = new Set<string>();
  const resolved: MsInterval[] = [];

  for (const current of rawWindows) {
    const windowStart = localDateTimeToUtc(date, current.startTime, timeZone);
    const windowEnd = localDateTimeToUtc(date, current.endTime, timeZone);
    const startMs = windowStart.getTime();
    const endMs = windowEnd.getTime();

    if (startMs >= endMs) {
      throw new InvalidTimeSlotError(
        "La hora de cierre de la ventana laboral debe ser posterior a la hora de apertura.",
      );
    }

    const key = `${startMs}:${endMs}`;
    if (!seenWindowKeys.has(key)) {
      seenWindowKeys.add(key);
      resolved.push({ startMs, endMs });
    }
  }

  resolved.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  return resolved;
}

function buildHardBlockingRanges(
  existingBookings: readonly ExistingBookingInterval[],
  blockedRanges: readonly TimeSlot[] | undefined,
): MsInterval[] {
  const ranges: MsInterval[] = [];

  for (const booking of existingBookings) {
    if (!isBlockingBookingStatus(booking.status)) {
      continue;
    }
    assertValidTimeSlot({ start: booking.start, end: booking.end });
    ranges.push({
      startMs: booking.start.getTime(),
      endMs: booking.end.getTime(),
    });
  }

  if (blockedRanges) {
    for (const block of blockedRanges) {
      assertValidTimeSlot(block);
      ranges.push({
        startMs: block.start.getTime(),
        endMs: block.end.getTime(),
      });
    }
  }

  ranges.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  return ranges;
}

function isRangeOverlappingSorted(
  startMs: number,
  endMs: number,
  sortedRanges: readonly MsInterval[],
): boolean {
  for (const range of sortedRanges) {
    if (range.startMs >= endMs) {
      break;
    }
    if (startMs < range.endMs) {
      return true;
    }
  }
  return false;
}

function generateCandidateIntervals(
  windows: readonly MsInterval[],
  durationMs: number,
  stepMs: number,
): MsInterval[] {
  const seenKeys = new Set<string>();
  const candidates: MsInterval[] = [];

  for (const win of windows) {
    for (
      let cursorMs = win.startMs;
      cursorMs + durationMs <= win.endMs;
      cursorMs += stepMs
    ) {
      const candidateEndMs = cursorMs + durationMs;
      const key = `${cursorMs}:${candidateEndMs}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        candidates.push({ startMs: cursorMs, endMs: candidateEndMs });
      }
    }
  }

  candidates.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  return candidates;
}

/**
 * Evaluates whether two half-open intervals `[start, end)` overlap.
 * Adjacent intervals such as `[10:00, 11:00)` and `[11:00, 12:00)` do not overlap.
 */
export function slotsOverlap(a: TimeSlot, b: TimeSlot): boolean {
  assertValidTimeSlot(a);
  assertValidTimeSlot(b);
  return a.start < b.end && b.start < a.end;
}

/**
 * Generates available 1:1 time slots within a tenant's local working window(s),
 * filtering out intervals occupied by active (`pending` or `confirmed`) bookings
 * and explicit `blockedRanges`.
 */
export function calculateAvailableSlots(
  params: CalculateAvailableSlotsParams,
): TimeSlot[] {
  const {
    date,
    timeZone,
    window,
    windows,
    durationMinutes,
    stepMinutes = durationMinutes,
    existingBookings,
    blockedRanges,
  } = params;

  assertPositiveIntegerMinutes(
    durationMinutes,
    "La duración del servicio debe ser un número entero mayor a 0 minutos.",
  );
  assertPositiveIntegerMinutes(
    stepMinutes,
    "El intervalo de salto entre horarios debe ser un número entero mayor a 0 minutos.",
  );

  const blockingRanges = buildHardBlockingRanges(existingBookings, blockedRanges);
  const utcWindows = resolveUtcWorkingWindows(date, timeZone, window, windows);

  if (utcWindows.length === 0) {
    return [];
  }

  const durationMs = durationMinutes * MS_PER_MINUTE;
  const stepMs = stepMinutes * MS_PER_MINUTE;
  const candidates = generateCandidateIntervals(utcWindows, durationMs, stepMs);
  const availableSlots: TimeSlot[] = [];

  for (const candidate of candidates) {
    if (
      !isRangeOverlappingSorted(
        candidate.startMs,
        candidate.endMs,
        blockingRanges,
      )
    ) {
      availableSlots.push({
        start: new Date(candidate.startMs),
        end: new Date(candidate.endMs),
      });
    }
  }

  return availableSlots;
}

/**
 * Generates available group session slots with remaining spot counts,
 * filtering out schedule blocks, active 1:1 bookings, and full group sessions.
 */
export function calculateAvailableGroupSlots(
  params: CalculateAvailableGroupSlotsParams,
): GroupTimeSlot[] {
  const {
    date,
    timeZone,
    window,
    windows,
    durationMinutes,
    stepMinutes = durationMinutes,
    capacity,
    existingOneToOneBookings,
    existingGroupOccupancies,
    blockedRanges,
  } = params;

  assertPositiveIntegerMinutes(
    durationMinutes,
    "La duración del servicio debe ser un número entero mayor a 0 minutos.",
  );
  assertPositiveIntegerMinutes(
    stepMinutes,
    "El intervalo de salto entre horarios debe ser un número entero mayor a 0 minutos.",
  );

  if (!Number.isInteger(capacity) || capacity <= 1) {
    throw new InvalidTimeSlotError(
      "La capacidad de una sesión grupal debe ser un número entero mayor a 1.",
    );
  }

  const hardBlockingRanges = buildHardBlockingRanges(
    existingOneToOneBookings,
    blockedRanges,
  );

  const groupOccupancies: Array<{
    readonly startMs: number;
    readonly endMs: number;
    readonly bookedCount: number;
    readonly capacity: number | undefined;
  }> = [];

  for (const occupancy of existingGroupOccupancies) {
    assertValidTimeSlot({ start: occupancy.start, end: occupancy.end });
    if (!Number.isInteger(occupancy.bookedCount) || occupancy.bookedCount < 0) {
      throw new InvalidTimeSlotError(
        "El conteo de lugares ocupados en una sesión grupal debe ser un entero mayor o igual a 0.",
      );
    }
    if (
      occupancy.capacity !== undefined &&
      (!Number.isInteger(occupancy.capacity) || occupancy.capacity <= 0)
    ) {
      throw new InvalidTimeSlotError(
        "La capacidad de ocupación grupal existente debe ser un entero mayor a 0.",
      );
    }
    if (occupancy.bookedCount > 0) {
      groupOccupancies.push({
        startMs: occupancy.start.getTime(),
        endMs: occupancy.end.getTime(),
        bookedCount: occupancy.bookedCount,
        capacity: occupancy.capacity,
      });
    }
  }

  groupOccupancies.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);

  const utcWindows = resolveUtcWorkingWindows(date, timeZone, window, windows);
  if (utcWindows.length === 0) {
    return [];
  }

  const durationMs = durationMinutes * MS_PER_MINUTE;
  const stepMs = stepMinutes * MS_PER_MINUTE;
  const candidates = generateCandidateIntervals(utcWindows, durationMs, stepMs);
  const availableGroupSlots: GroupTimeSlot[] = [];

  for (const candidate of candidates) {
    if (
      isRangeOverlappingSorted(
        candidate.startMs,
        candidate.endMs,
        hardBlockingRanges,
      )
    ) {
      continue;
    }

    let maxBookedCount = 0;
    let isFullOnOverlappingSession = false;

    for (const occupancy of groupOccupancies) {
      if (occupancy.startMs >= candidate.endMs) {
        break;
      }
      if (candidate.startMs < occupancy.endMs) {
        if (
          occupancy.capacity !== undefined &&
          occupancy.bookedCount >= occupancy.capacity
        ) {
          isFullOnOverlappingSession = true;
          break;
        }
        if (occupancy.bookedCount > maxBookedCount) {
          maxBookedCount = occupancy.bookedCount;
        }
      }
    }

    if (isFullOnOverlappingSession || maxBookedCount >= capacity) {
      continue;
    }

    availableGroupSlots.push({
      start: new Date(candidate.startMs),
      end: new Date(candidate.endMs),
      remainingSpots: capacity - maxBookedCount,
      capacity,
    });
  }

  return availableGroupSlots;
}

/**
 * Validates that a candidate booking `slot` falls completely within at least one
 * active local working window on the same local calendar day and does not overlap
 * any schedule block in `blockedRanges`.
 */
export function isTimeSlotWithinWorkingWindows(
  slot: TimeSlot,
  timeZone: string,
  windows: readonly WorkingWindow[],
  blockedRanges?: readonly TimeSlot[],
): boolean {
  assertValidTimeSlot(slot);

  const startLocal = formatInTimeZone(slot.start, timeZone);
  const endLocal = formatInTimeZone(slot.end, timeZone);

  if (blockedRanges) {
    for (const block of blockedRanges) {
      assertValidTimeSlot(block);
    }
  }

  const utcWindows = resolveUtcWorkingWindows(
    startLocal.date,
    timeZone,
    undefined,
    windows,
  );

  if (utcWindows.length === 0 || startLocal.date !== endLocal.date) {
    return false;
  }

  const slotStartMs = slot.start.getTime();
  const slotEndMs = slot.end.getTime();

  const fitsInAnyWindow = utcWindows.some(
    (win) => slotStartMs >= win.startMs && slotEndMs <= win.endMs,
  );

  if (!fitsInAnyWindow) {
    return false;
  }

  if (blockedRanges) {
    for (const block of blockedRanges) {
      if (slotsOverlap(slot, block)) {
        return false;
      }
    }
  }

  return true;
}
