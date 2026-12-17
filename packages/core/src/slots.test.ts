import { describe, expect, it } from "vitest";
import {
  DEFAULT_TIMEZONE,
  InvalidTimeSlotError,
  calculateAvailableSlots,
  formatInTimeZone,
  localDateTimeToUtc,
  slotsOverlap,
} from "./index";

function utc(iso: string): Date {
  return new Date(iso);
}

describe("slotsOverlap", () => {
  it("does not overlap for contiguous half-open intervals [10:00, 11:00) and [11:00, 12:00)", () => {
    const first = {
      start: utc("2026-05-15T16:00:00.000Z"),
      end: utc("2026-05-15T17:00:00.000Z"),
    };
    const second = {
      start: utc("2026-05-15T17:00:00.000Z"),
      end: utc("2026-05-15T18:00:00.000Z"),
    };

    expect(slotsOverlap(first, second)).toBe(false);
    expect(slotsOverlap(second, first)).toBe(false);
  });

  it("detects partial, full, and containment overlaps", () => {
    const base = {
      start: utc("2026-05-15T16:00:00.000Z"),
      end: utc("2026-05-15T17:00:00.000Z"),
    };
    const partial = {
      start: utc("2026-05-15T16:30:00.000Z"),
      end: utc("2026-05-15T17:30:00.000Z"),
    };
    const identical = {
      start: utc("2026-05-15T16:00:00.000Z"),
      end: utc("2026-05-15T17:00:00.000Z"),
    };
    const inner = {
      start: utc("2026-05-15T16:15:00.000Z"),
      end: utc("2026-05-15T16:45:00.000Z"),
    };

    expect(slotsOverlap(base, partial)).toBe(true);
    expect(slotsOverlap(partial, base)).toBe(true);
    expect(slotsOverlap(base, identical)).toBe(true);
    expect(slotsOverlap(base, inner)).toBe(true);
    expect(slotsOverlap(inner, base)).toBe(true);
  });

  it("throws InvalidTimeSlotError when start >= end or dates are invalid", () => {
    const valid = {
      start: utc("2026-05-15T16:00:00.000Z"),
      end: utc("2026-05-15T17:00:00.000Z"),
    };
    const zeroLength = {
      start: utc("2026-05-15T16:00:00.000Z"),
      end: utc("2026-05-15T16:00:00.000Z"),
    };
    const inverted = {
      start: utc("2026-05-15T18:00:00.000Z"),
      end: utc("2026-05-15T17:00:00.000Z"),
    };

    expect(() => slotsOverlap(zeroLength, valid)).toThrow(InvalidTimeSlotError);
    expect(() => slotsOverlap(valid, inverted)).toThrow(InvalidTimeSlotError);
  });
});

describe("calculateAvailableSlots", () => {
  it("generates slots with default step equal to durationMinutes", () => {
    const slots = calculateAvailableSlots({
      date: "2026-05-15",
      timeZone: DEFAULT_TIMEZONE,
      window: { startTime: "09:00", endTime: "11:00" },
      durationMinutes: 60,
      existingBookings: [],
    });

    expect(slots).toHaveLength(2);
    expect(slots.map((s) => formatInTimeZone(s.start, DEFAULT_TIMEZONE).time)).toEqual([
      "09:00",
      "10:00",
    ]);
    expect(slots.map((s) => formatInTimeZone(s.end, DEFAULT_TIMEZONE).time)).toEqual([
      "10:00",
      "11:00",
    ]);
  });

  it("supports custom stepMinutes smaller than durationMinutes", () => {
    const slots = calculateAvailableSlots({
      date: "2026-05-15",
      timeZone: DEFAULT_TIMEZONE,
      window: { startTime: "09:00", endTime: "10:30" },
      durationMinutes: 60,
      stepMinutes: 30,
      existingBookings: [],
    });

    expect(slots).toHaveLength(2);
    expect(slots.map((s) => formatInTimeZone(s.start, DEFAULT_TIMEZONE).time)).toEqual([
      "09:00",
      "09:30",
    ]);
  });

  it("blocks pending and confirmed bookings, while cancelled and expired do not block", () => {
    const date = "2026-05-15";
    const slots = calculateAvailableSlots({
      date,
      timeZone: DEFAULT_TIMEZONE,
      window: { startTime: "09:00", endTime: "13:00" },
      durationMinutes: 60,
      existingBookings: [
        {
          start: localDateTimeToUtc(date, "09:00", DEFAULT_TIMEZONE),
          end: localDateTimeToUtc(date, "10:00", DEFAULT_TIMEZONE),
          status: "pending",
        },
        {
          start: localDateTimeToUtc(date, "10:00", DEFAULT_TIMEZONE),
          end: localDateTimeToUtc(date, "11:00", DEFAULT_TIMEZONE),
          status: "confirmed",
        },
        {
          start: localDateTimeToUtc(date, "11:00", DEFAULT_TIMEZONE),
          end: localDateTimeToUtc(date, "12:00", DEFAULT_TIMEZONE),
          status: "cancelled",
        },
        {
          start: localDateTimeToUtc(date, "12:00", DEFAULT_TIMEZONE),
          end: localDateTimeToUtc(date, "13:00", DEFAULT_TIMEZONE),
          status: "expired",
        },
      ],
    });

    expect(slots.map((s) => formatInTimeZone(s.start, DEFAULT_TIMEZONE).time)).toEqual([
      "11:00",
      "12:00",
    ]);
  });

  it("throws InvalidTimeSlotError for invalid duration, step, or inverted working window", () => {
    expect(() =>
      calculateAvailableSlots({
        date: "2026-05-15",
        timeZone: DEFAULT_TIMEZONE,
        window: { startTime: "09:00", endTime: "12:00" },
        durationMinutes: 0,
        existingBookings: [],
      }),
    ).toThrow(InvalidTimeSlotError);

    expect(() =>
      calculateAvailableSlots({
        date: "2026-05-15",
        timeZone: DEFAULT_TIMEZONE,
        window: { startTime: "09:00", endTime: "12:00" },
        durationMinutes: 30,
        stepMinutes: -15,
        existingBookings: [],
      }),
    ).toThrow(InvalidTimeSlotError);

    expect(() =>
      calculateAvailableSlots({
        date: "2026-05-15",
        timeZone: DEFAULT_TIMEZONE,
        window: { startTime: "14:00", endTime: "14:00" },
        durationMinutes: 30,
        existingBookings: [],
      }),
    ).toThrow(InvalidTimeSlotError);

    expect(() =>
      calculateAvailableSlots({
        date: "2026-05-15",
        timeZone: DEFAULT_TIMEZONE,
        window: { startTime: "18:00", endTime: "09:00" },
        durationMinutes: 30,
        existingBookings: [],
      }),
    ).toThrow(InvalidTimeSlotError);
  });
});
