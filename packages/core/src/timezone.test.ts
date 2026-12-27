import { describe, expect, it } from "vitest";
import {
  DEFAULT_TIMEZONE,
  InvalidTimeSlotError,
  formatInTimeZone,
  getDayOfWeekInTimeZone,
  isValidIsoDate,
  localDateTimeToUtc,
} from "./index";

describe("timezone utilities", () => {
  describe("isValidIsoDate", () => {
    it("returns true for valid calendar dates including leap years", () => {
      expect(isValidIsoDate("2026-05-15")).toBe(true);
      expect(isValidIsoDate("2024-02-29")).toBe(true);
      expect(isValidIsoDate("2026-12-31")).toBe(true);
    });

    it("returns false for nonexistent calendar dates and malformed strings", () => {
      expect(isValidIsoDate("2026-02-30")).toBe(false);
      expect(isValidIsoDate("2026-02-29")).toBe(false);
      expect(isValidIsoDate("2026-04-31")).toBe(false);
      expect(isValidIsoDate("2026-13-01")).toBe(false);
      expect(isValidIsoDate("2026-00-10")).toBe(false);
      expect(isValidIsoDate("2026-5-1")).toBe(false);
      expect(isValidIsoDate("15-05-2026")).toBe(false);
      expect(isValidIsoDate("")).toBe(false);
    });
  });

  describe("localDateTimeToUtc & formatInTimeZone (America/Mexico_City)", () => {
    it("converts daytime CDMX local time to UTC and formats back identically", () => {
      const utc = localDateTimeToUtc("2026-05-15", "09:30", DEFAULT_TIMEZONE);
      expect(utc.toISOString()).toBe("2026-05-15T15:30:00.000Z");

      const formatted = formatInTimeZone(utc, DEFAULT_TIMEZONE);
      expect(formatted).toEqual({ date: "2026-05-15", time: "09:30" });
    });

    it("handles overnight UTC rollover for 18:00-23:59 CDMX", () => {
      const at18 = localDateTimeToUtc("2026-05-15", "18:00", DEFAULT_TIMEZONE);
      expect(at18.toISOString()).toBe("2026-05-16T00:00:00.000Z");
      expect(formatInTimeZone(at18, DEFAULT_TIMEZONE)).toEqual({
        date: "2026-05-15",
        time: "18:00",
      });

      const at2359 = localDateTimeToUtc("2026-05-15", "23:59", DEFAULT_TIMEZONE);
      expect(at2359.toISOString()).toBe("2026-05-16T05:59:00.000Z");
      expect(formatInTimeZone(at2359, DEFAULT_TIMEZONE)).toEqual({
        date: "2026-05-15",
        time: "23:59",
      });
    });

    it("handles midnight 00:00 CDMX cleanly", () => {
      const midnight = localDateTimeToUtc("2026-05-15", "00:00", DEFAULT_TIMEZONE);
      expect(midnight.toISOString()).toBe("2026-05-15T06:00:00.000Z");
      expect(formatInTimeZone(midnight, DEFAULT_TIMEZONE)).toEqual({
        date: "2026-05-15",
        time: "00:00",
      });
    });

    it("throws InvalidTimeSlotError for invalid calendar dates", () => {
      expect(() =>
        localDateTimeToUtc("2026-02-30", "10:00", DEFAULT_TIMEZONE),
      ).toThrow(InvalidTimeSlotError);
      expect(() =>
        localDateTimeToUtc("2026/05/15", "10:00", DEFAULT_TIMEZONE),
      ).toThrow(InvalidTimeSlotError);
    });

    it("throws InvalidTimeSlotError for invalid wall-clock times", () => {
      expect(() =>
        localDateTimeToUtc("2026-05-15", "25:00", DEFAULT_TIMEZONE),
      ).toThrow(InvalidTimeSlotError);
      expect(() =>
        localDateTimeToUtc("2026-05-15", "10:60", DEFAULT_TIMEZONE),
      ).toThrow(InvalidTimeSlotError);
      expect(() =>
        localDateTimeToUtc("2026-05-15", "9:00", DEFAULT_TIMEZONE),
      ).toThrow(InvalidTimeSlotError);
    });

    it("throws InvalidTimeSlotError for invalid or untrimmed timezones", () => {
      expect(() =>
        localDateTimeToUtc("2026-05-15", "10:00", "Invalid/Timezone"),
      ).toThrow(InvalidTimeSlotError);
      expect(() =>
        localDateTimeToUtc("2026-05-15", "10:00", ""),
      ).toThrow(InvalidTimeSlotError);
      expect(() =>
        localDateTimeToUtc("2026-05-15", "10:00", " America/Mexico_City "),
      ).toThrow(InvalidTimeSlotError);
    });

    it("throws InvalidTimeSlotError when formatInTimeZone receives an invalid Date or timezone", () => {
      expect(() =>
        formatInTimeZone(new Date("not-a-date"), DEFAULT_TIMEZONE),
      ).toThrow(InvalidTimeSlotError);
      expect(() =>
        formatInTimeZone(new Date("2026-05-15T15:00:00.000Z"), "Mars/Phobos"),
      ).toThrow(InvalidTimeSlotError);
    });
  });

  describe("getDayOfWeekInTimeZone", () => {
    it("returns 0 (Sunday) through 6 (Saturday) for valid ISO dates", () => {
      expect(getDayOfWeekInTimeZone("2026-05-17", DEFAULT_TIMEZONE)).toBe(0);
      expect(getDayOfWeekInTimeZone("2026-05-18", DEFAULT_TIMEZONE)).toBe(1);
      expect(getDayOfWeekInTimeZone("2026-05-19", DEFAULT_TIMEZONE)).toBe(2);
      expect(getDayOfWeekInTimeZone("2026-05-20", DEFAULT_TIMEZONE)).toBe(3);
      expect(getDayOfWeekInTimeZone("2026-05-21", DEFAULT_TIMEZONE)).toBe(4);
      expect(getDayOfWeekInTimeZone("2026-05-15", DEFAULT_TIMEZONE)).toBe(5);
      expect(getDayOfWeekInTimeZone("2026-05-16", DEFAULT_TIMEZONE)).toBe(6);
    });

    it("throws InvalidTimeSlotError for invalid calendar dates or invalid timezones", () => {
      expect(() =>
        getDayOfWeekInTimeZone("2026-02-30", DEFAULT_TIMEZONE),
      ).toThrow(InvalidTimeSlotError);
      expect(() =>
        getDayOfWeekInTimeZone("2026/05/15", DEFAULT_TIMEZONE),
      ).toThrow(InvalidTimeSlotError);
      expect(() =>
        getDayOfWeekInTimeZone("2026-05-15", "Invalid/Timezone"),
      ).toThrow(InvalidTimeSlotError);
      expect(() => getDayOfWeekInTimeZone("2026-05-15", "")).toThrow(
        InvalidTimeSlotError,
      );
    });
  });
});
