import { InvalidTimeSlotError } from "./errors";

export const DEFAULT_TIMEZONE = "America/Mexico_City";

const DATE_ISO_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_HM_PATTERN = /^(\d{2}):(\d{2})$/;
const THIRTY_SIX_HOURS_MS = 36 * 60 * 60 * 1000;

const formatterCache = new Map<string, Intl.DateTimeFormat>();

interface ZonedDateTimeParts {
  readonly year: string;
  readonly month: string;
  readonly day: string;
  readonly hour: string;
  readonly minute: string;
  readonly second: string;
}

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  if (timeZone.length === 0 || timeZone !== timeZone.trim()) {
    throw new InvalidTimeSlotError("La zona horaria indicada no es válida.");
  }

  const cached = formatterCache.get(timeZone);
  if (cached) {
    return cached;
  }

  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    formatterCache.set(timeZone, formatter);
    return formatter;
  } catch {
    throw new InvalidTimeSlotError(
      `La zona horaria "${timeZone}" no es reconocida.`,
    );
  }
}

function tryParseIsoDate(dateIso: string): {
  readonly year: number;
  readonly month: number;
  readonly day: number;
} | null {
  const match = DATE_ISO_PATTERN.exec(dateIso);
  if (!match || !match[1] || !match[2] || !match[3]) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const probe = new Date(Date.UTC(2000, 0, 1));
  probe.setUTCFullYear(year, month - 1, day);

  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/**
 * Checks whether a string is a valid `YYYY-MM-DD` date that exists on the calendar.
 */
export function isValidIsoDate(dateIso: string): boolean {
  return tryParseIsoDate(dateIso) !== null;
}

function parseDateIso(dateIso: string): {
  readonly year: number;
  readonly month: number;
  readonly day: number;
} {
  if (!DATE_ISO_PATTERN.test(dateIso)) {
    throw new InvalidTimeSlotError(
      `La fecha "${dateIso}" debe tener el formato YYYY-MM-DD.`,
    );
  }

  const parsed = tryParseIsoDate(dateIso);
  if (!parsed) {
    throw new InvalidTimeSlotError(
      `La fecha "${dateIso}" no existe en el calendario.`,
    );
  }

  return parsed;
}

function parseTimeHm(timeHm: string): {
  readonly hour: number;
  readonly minute: number;
} {
  const match = TIME_HM_PATTERN.exec(timeHm);
  if (!match || !match[1] || !match[2]) {
    throw new InvalidTimeSlotError(
      `La hora "${timeHm}" debe tener el formato HH:mm.`,
    );
  }

  const hour = Number(match[1]);
  const minute = Number(match[2]);

  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw new InvalidTimeSlotError(`La hora "${timeHm}" está fuera de rango.`);
  }

  return { hour, minute };
}

function buildUtcTimestamp(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second = 0,
): number {
  const date = new Date(Date.UTC(2000, 0, 1, hour, minute, second, 0));
  date.setUTCFullYear(year, month - 1, day);
  return date.getTime();
}

function extractZonedParts(date: Date, timeZone: string): ZonedDateTimeParts {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new InvalidTimeSlotError("El instante de fecha proporcionado no es válido.");
  }

  const parts = getFormatter(timeZone).formatToParts(date);
  let year = "";
  let month = "";
  let day = "";
  let hour = "";
  let minute = "";
  let second = "";

  for (const part of parts) {
    switch (part.type) {
      case "year":
        year = part.value;
        break;
      case "month":
        month = part.value;
        break;
      case "day":
        day = part.value;
        break;
      case "hour":
        hour = part.value === "24" ? "00" : part.value;
        break;
      case "minute":
        minute = part.value;
        break;
      case "second":
        second = part.value;
        break;
    }
  }

  return { year, month, day, hour, minute, second };
}

function getTimeZoneOffsetMs(utcMs: number, timeZone: string): number {
  const truncatedUtcMs = Math.trunc(utcMs / 1000) * 1000;
  const parts = extractZonedParts(new Date(truncatedUtcMs), timeZone);
  const zonedAsUtcMs = buildUtcTimestamp(
    Number(parts.year),
    Number(parts.month),
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return zonedAsUtcMs - truncatedUtcMs;
}

/**
 * Returns the day of the week (`0` = Sunday .. `6` = Saturday) for a local
 * calendar date (`YYYY-MM-DD`) validated against the specified IANA timezone.
 */
export function getDayOfWeekInTimeZone(
  dateIso: string,
  timeZone: string,
): number {
  const { year, month, day } = parseDateIso(dateIso);
  getFormatter(timeZone);

  return new Date(buildUtcTimestamp(year, month, day, 12, 0, 0)).getUTCDay();
}

/**
 * Formats a UTC `Date` into local `YYYY-MM-DD` and `HH:mm` strings for the given IANA timezone.
 */
export function formatInTimeZone(
  date: Date,
  timeZone: string,
): { date: string; time: string } {
  const parts = extractZonedParts(date, timeZone);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

/**
 * Converts a local calendar date (`YYYY-MM-DD`) and wall-clock time (`HH:mm`)
 * in the specified IANA timezone into its exact UTC `Date`.
 */
export function localDateTimeToUtc(
  dateIso: string,
  timeHm: string,
  timeZone: string,
): Date {
  const { year, month, day } = parseDateIso(dateIso);
  const { hour, minute } = parseTimeHm(timeHm);
  getFormatter(timeZone);

  const targetAsUtcMs = buildUtcTimestamp(year, month, day, hour, minute, 0);

  const candidateBefore =
    targetAsUtcMs -
    getTimeZoneOffsetMs(targetAsUtcMs - THIRTY_SIX_HOURS_MS, timeZone);
  const candidateRefined =
    targetAsUtcMs - getTimeZoneOffsetMs(candidateBefore, timeZone);
  const candidateAfter =
    targetAsUtcMs -
    getTimeZoneOffsetMs(targetAsUtcMs + THIRTY_SIX_HOURS_MS, timeZone);

  const candidates = Array.from(
    new Set([candidateBefore, candidateRefined, candidateAfter]),
  ).sort((a, b) => a - b);

  for (const candidateMs of candidates) {
    const candidateDate = new Date(candidateMs);
    const formatted = formatInTimeZone(candidateDate, timeZone);
    if (formatted.date === dateIso && formatted.time === timeHm) {
      return candidateDate;
    }
  }

  throw new InvalidTimeSlotError(
    `El horario local "${dateIso} ${timeHm}" no existe en la zona horaria "${timeZone}".`,
  );
}
