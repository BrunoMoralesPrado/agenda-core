import { describe, expect, it } from "vitest";
import {
  DEFAULT_TIMEZONE,
  InvalidTimeSlotError,
  calculateAvailableGroupSlots,
  calculateAvailableSlots,
  formatInTimeZone,
  isTimeSlotWithinWorkingWindows,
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
    expect(
      slots.map((s) => formatInTimeZone(s.start, DEFAULT_TIMEZONE).time),
    ).toEqual(["09:00", "10:00"]);
    expect(
      slots.map((s) => formatInTimeZone(s.end, DEFAULT_TIMEZONE).time),
    ).toEqual(["10:00", "11:00"]);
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
    expect(
      slots.map((s) => formatInTimeZone(s.start, DEFAULT_TIMEZONE).time),
    ).toEqual(["09:00", "09:30"]);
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

    expect(
      slots.map((s) => formatInTimeZone(s.start, DEFAULT_TIMEZONE).time),
    ).toEqual(["11:00", "12:00"]);
  });

  it("supports split shifts via windows (sorting and deduplicating) and returns [] for closed days", () => {
    const date = "2026-05-15";
    const splitSlots = calculateAvailableSlots({
      date,
      timeZone: DEFAULT_TIMEZONE,
      windows: [
        { startTime: "15:00", endTime: "17:00" },
        { startTime: "09:00", endTime: "11:00" },
        { startTime: "09:00", endTime: "11:00" },
      ],
      durationMinutes: 60,
      existingBookings: [],
    });

    expect(
      splitSlots.map((s) => formatInTimeZone(s.start, DEFAULT_TIMEZONE).time),
    ).toEqual(["09:00", "10:00", "15:00", "16:00"]);

    const closedSlots = calculateAvailableSlots({
      date,
      timeZone: DEFAULT_TIMEZONE,
      windows: [],
      durationMinutes: 60,
      existingBookings: [],
    });
    expect(closedSlots).toEqual([]);
  });

  it("excludes blockedRanges [start, end) while preserving adjacent intervals", () => {
    const date = "2026-05-15";
    const slots = calculateAvailableSlots({
      date,
      timeZone: DEFAULT_TIMEZONE,
      windows: [{ startTime: "09:00", endTime: "13:00" }],
      durationMinutes: 60,
      existingBookings: [],
      blockedRanges: [
        {
          start: localDateTimeToUtc(date, "10:00", DEFAULT_TIMEZONE),
          end: localDateTimeToUtc(date, "11:30", DEFAULT_TIMEZONE),
        },
      ],
    });

    expect(
      slots.map((s) => formatInTimeZone(s.start, DEFAULT_TIMEZONE).time),
    ).toEqual(["09:00", "12:00"]);
  });

  it("throws InvalidTimeSlotError when neither window nor windows is provided or parameters are invalid", () => {
    expect(() =>
      calculateAvailableSlots({
        date: "2026-05-15",
        timeZone: DEFAULT_TIMEZONE,
        durationMinutes: 60,
        existingBookings: [],
      }),
    ).toThrow(InvalidTimeSlotError);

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

describe("calculateAvailableGroupSlots", () => {
  const date = "2026-05-15";

  it("calculates remainingSpots and excludes full sessions, 1:1 bookings, and blockedRanges", () => {
    const slots = calculateAvailableGroupSlots({
      date,
      timeZone: DEFAULT_TIMEZONE,
      windows: [{ startTime: "09:00", endTime: "14:00" }],
      durationMinutes: 60,
      capacity: 8,
      existingOneToOneBookings: [
        {
          start: localDateTimeToUtc(date, "10:00", DEFAULT_TIMEZONE),
          end: localDateTimeToUtc(date, "11:00", DEFAULT_TIMEZONE),
          status: "confirmed",
        },
        {
          start: localDateTimeToUtc(date, "13:00", DEFAULT_TIMEZONE),
          end: localDateTimeToUtc(date, "14:00", DEFAULT_TIMEZONE),
          status: "cancelled",
        },
      ],
      existingGroupOccupancies: [
        {
          start: localDateTimeToUtc(date, "09:00", DEFAULT_TIMEZONE),
          end: localDateTimeToUtc(date, "10:00", DEFAULT_TIMEZONE),
          bookedCount: 3,
          capacity: 8,
        },
        {
          start: localDateTimeToUtc(date, "11:00", DEFAULT_TIMEZONE),
          end: localDateTimeToUtc(date, "12:00", DEFAULT_TIMEZONE),
          bookedCount: 8,
          capacity: 8,
        },
      ],
      blockedRanges: [
        {
          start: localDateTimeToUtc(date, "12:00", DEFAULT_TIMEZONE),
          end: localDateTimeToUtc(date, "13:00", DEFAULT_TIMEZONE),
        },
      ],
    });

    expect(
      slots.map((s) => ({
        time: formatInTimeZone(s.start, DEFAULT_TIMEZONE).time,
        remainingSpots: s.remainingSpots,
        capacity: s.capacity,
      })),
    ).toEqual([
      { time: "09:00", remainingSpots: 5, capacity: 8 },
      { time: "13:00", remainingSpots: 8, capacity: 8 },
    ]);
  });

  it("uses maximum overlapping bookedCount so available spots are never overestimated", () => {
    const slots = calculateAvailableGroupSlots({
      date,
      timeZone: DEFAULT_TIMEZONE,
      window: { startTime: "09:00", endTime: "10:00" },
      durationMinutes: 60,
      capacity: 10,
      existingOneToOneBookings: [],
      existingGroupOccupancies: [
        {
          start: localDateTimeToUtc(date, "09:00", DEFAULT_TIMEZONE),
          end: localDateTimeToUtc(date, "09:30", DEFAULT_TIMEZONE),
          bookedCount: 2,
        },
        {
          start: localDateTimeToUtc(date, "09:30", DEFAULT_TIMEZONE),
          end: localDateTimeToUtc(date, "10:00", DEFAULT_TIMEZONE),
          bookedCount: 6,
        },
      ],
    });

    expect(slots).toHaveLength(1);
    expect(slots[0]?.remainingSpots).toBe(4);
    expect(slots[0]?.capacity).toBe(10);
  });

  it("returns [] on closed days and throws InvalidTimeSlotError when capacity <= 1", () => {
    expect(
      calculateAvailableGroupSlots({
        date,
        timeZone: DEFAULT_TIMEZONE,
        windows: [],
        durationMinutes: 60,
        capacity: 10,
        existingOneToOneBookings: [],
        existingGroupOccupancies: [],
      }),
    ).toEqual([]);

    expect(() =>
      calculateAvailableGroupSlots({
        date,
        timeZone: DEFAULT_TIMEZONE,
        window: { startTime: "09:00", endTime: "11:00" },
        durationMinutes: 60,
        capacity: 1,
        existingOneToOneBookings: [],
        existingGroupOccupancies: [],
      }),
    ).toThrow(InvalidTimeSlotError);
  });
});

describe("isTimeSlotWithinWorkingWindows", () => {
  const date = "2026-05-15";
  const splitWindows = [
    { startTime: "09:00", endTime: "13:00" },
    { startTime: "15:00", endTime: "19:00" },
  ];

  it("accepts slots completely inside an active local window and rejects out-of-window or lunch-gap slots", () => {
    const morningSlot = {
      start: localDateTimeToUtc(date, "09:00", DEFAULT_TIMEZONE),
      end: localDateTimeToUtc(date, "10:00", DEFAULT_TIMEZONE),
    };
    const afternoonBoundarySlot = {
      start: localDateTimeToUtc(date, "15:00", DEFAULT_TIMEZONE),
      end: localDateTimeToUtc(date, "19:00", DEFAULT_TIMEZONE),
    };
    const lunchBridgeSlot = {
      start: localDateTimeToUtc(date, "12:30", DEFAULT_TIMEZONE),
      end: localDateTimeToUtc(date, "15:30", DEFAULT_TIMEZONE),
    };
    const afterHoursSlot = {
      start: localDateTimeToUtc(date, "18:30", DEFAULT_TIMEZONE),
      end: localDateTimeToUtc(date, "19:30", DEFAULT_TIMEZONE),
    };

    expect(
      isTimeSlotWithinWorkingWindows(morningSlot, DEFAULT_TIMEZONE, splitWindows),
    ).toBe(true);
    expect(
      isTimeSlotWithinWorkingWindows(
        afternoonBoundarySlot,
        DEFAULT_TIMEZONE,
        splitWindows,
      ),
    ).toBe(true);
    expect(
      isTimeSlotWithinWorkingWindows(
        lunchBridgeSlot,
        DEFAULT_TIMEZONE,
        splitWindows,
      ),
    ).toBe(false);
    expect(
      isTimeSlotWithinWorkingWindows(
        afterHoursSlot,
        DEFAULT_TIMEZONE,
        splitWindows,
      ),
    ).toBe(false);
    expect(
      isTimeSlotWithinWorkingWindows(morningSlot, DEFAULT_TIMEZONE, []),
    ).toBe(false);
  });

  it("rejects slots overlapping blockedRanges or crossing local midnight", () => {
    const slot = {
      start: localDateTimeToUtc(date, "10:00", DEFAULT_TIMEZONE),
      end: localDateTimeToUtc(date, "11:00", DEFAULT_TIMEZONE),
    };
    const block = {
      start: localDateTimeToUtc(date, "10:30", DEFAULT_TIMEZONE),
      end: localDateTimeToUtc(date, "11:30", DEFAULT_TIMEZONE),
    };
    const nonOverlappingBlock = {
      start: localDateTimeToUtc(date, "11:00", DEFAULT_TIMEZONE),
      end: localDateTimeToUtc(date, "12:00", DEFAULT_TIMEZONE),
    };

    expect(
      isTimeSlotWithinWorkingWindows(slot, DEFAULT_TIMEZONE, splitWindows, [
        block,
      ]),
    ).toBe(false);
    expect(
      isTimeSlotWithinWorkingWindows(slot, DEFAULT_TIMEZONE, splitWindows, [
        nonOverlappingBlock,
      ]),
    ).toBe(true);

    const crossDaySlot = {
      start: localDateTimeToUtc("2026-05-15", "22:00", DEFAULT_TIMEZONE),
      end: localDateTimeToUtc("2026-05-16", "01:00", DEFAULT_TIMEZONE),
    };
    expect(
      isTimeSlotWithinWorkingWindows(crossDaySlot, DEFAULT_TIMEZONE, [
        { startTime: "00:00", endTime: "23:59" },
      ]),
    ).toBe(false);
  });
});
