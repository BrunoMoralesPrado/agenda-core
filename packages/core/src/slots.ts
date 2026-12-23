import { InvalidTimeSlotError } from "./errors";
import { localDateTimeToUtc } from "./timezone";
import type {
  BookingStatus,
  ExistingBookingInterval,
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
  readonly window: WorkingWindow;
  readonly durationMinutes: number;
  readonly stepMinutes?: number;
  readonly existingBookings: readonly ExistingBookingInterval[];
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
 * Generates available time slots within a tenant's local working window,
 * filtering out intervals occupied by active (`pending` or `confirmed`) bookings.
 */
export function calculateAvailableSlots(
  params: CalculateAvailableSlotsParams,
): TimeSlot[] {
  const {
    date,
    timeZone,
    window,
    durationMinutes,
    stepMinutes = durationMinutes,
    existingBookings,
  } = params;

  if (!Number.isInteger(durationMinutes) || durationMinutes <= 0) {
    throw new InvalidTimeSlotError(
      "La duración del servicio debe ser un número entero mayor a 0 minutos.",
    );
  }

  if (!Number.isInteger(stepMinutes) || stepMinutes <= 0) {
    throw new InvalidTimeSlotError(
      "El intervalo de salto entre horarios debe ser un número entero mayor a 0 minutos.",
    );
  }

  const windowStart = localDateTimeToUtc(date, window.startTime, timeZone);
  const windowEnd = localDateTimeToUtc(date, window.endTime, timeZone);

  if (windowStart.getTime() >= windowEnd.getTime()) {
    throw new InvalidTimeSlotError(
      "La hora de cierre de la ventana laboral debe ser posterior a la hora de apertura.",
    );
  }

  const blockingRanges: Array<{
    readonly startMs: number;
    readonly endMs: number;
  }> = [];

  for (const booking of existingBookings) {
    if (!isBlockingBookingStatus(booking.status)) {
      continue;
    }
    assertValidTimeSlot({ start: booking.start, end: booking.end });
    blockingRanges.push({
      startMs: booking.start.getTime(),
      endMs: booking.end.getTime(),
    });
  }

  blockingRanges.sort((a, b) => a.startMs - b.startMs);

  const durationMs = durationMinutes * MS_PER_MINUTE;
  const stepMs = stepMinutes * MS_PER_MINUTE;
  const windowEndMs = windowEnd.getTime();
  const availableSlots: TimeSlot[] = [];

  for (
    let cursorMs = windowStart.getTime();
    cursorMs + durationMs <= windowEndMs;
    cursorMs += stepMs
  ) {
    const candidateEndMs = cursorMs + durationMs;
    let isOccupied = false;

    for (const occupied of blockingRanges) {
      if (occupied.startMs >= candidateEndMs) {
        break;
      }
      if (cursorMs < occupied.endMs) {
        isOccupied = true;
        break;
      }
    }

    if (!isOccupied) {
      availableSlots.push({
        start: new Date(cursorMs),
        end: new Date(candidateEndMs),
      });
    }
  }

  return availableSlots;
}
