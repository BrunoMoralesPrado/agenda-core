import { apiErrorResponseSchema, type AdminScheduleBlock } from "@agenda-core/api";
import {
  formatInTimeZone,
  getDayOfWeekInTimeZone,
  localDateTimeToUtc,
  slotsOverlap,
  type AdminUserRole,
  type BookingStatus,
  type ResourceKind,
  type ServiceMode
} from "@agenda-core/core";
import {
  addDaysToIsoDate,
  formatLocalDateLabel,
  formatPriceMxn
} from "../../lib/booking-format";

export { addDaysToIsoDate, formatLocalDateLabel, formatPriceMxn };

export interface WeekdayDefinition {
  readonly dayOfWeek: number;
  readonly label: string;
  readonly shortLabel: string;
  readonly narrowLabel: string;
}

export const ORDERED_WEEKDAYS: readonly WeekdayDefinition[] = [
  { dayOfWeek: 1, label: "Lunes", shortLabel: "Lun", narrowLabel: "L" },
  { dayOfWeek: 2, label: "Martes", shortLabel: "Mar", narrowLabel: "M" },
  { dayOfWeek: 3, label: "Miércoles", shortLabel: "Mié", narrowLabel: "X" },
  { dayOfWeek: 4, label: "Jueves", shortLabel: "Jue", narrowLabel: "J" },
  { dayOfWeek: 5, label: "Viernes", shortLabel: "Vie", narrowLabel: "V" },
  { dayOfWeek: 6, label: "Sábado", shortLabel: "Sáb", narrowLabel: "S" },
  { dayOfWeek: 0, label: "Domingo", shortLabel: "Dom", narrowLabel: "D" }
];

export const MONTH_NAMES_ES: readonly string[] = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre"
];

export function parseApiErrorMessage(
  rawJson: unknown,
  fallbackMessage: string
): string {
  const parsed = apiErrorResponseSchema.safeParse(rawJson);
  if (parsed.success) {
    return parsed.data.message;
  }
  return fallbackMessage;
}

export function parseIsoDateParts(isoDate: string): {
  readonly year: number;
  readonly month: number;
  readonly day: number;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(isoDate);
  if (!match || !match[1] || !match[2] || !match[3]) {
    return { year: 2026, month: 1, day: 1 };
  }
  return {
    year: Number.parseInt(match[1], 10),
    month: Number.parseInt(match[2], 10),
    day: Number.parseInt(match[3], 10)
  };
}

export function getDaysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

export function formatIsoDateParts(
  year: number,
  month1To12: number,
  day: number
): string {
  const y = String(year).padStart(4, "0");
  const m = String(month1To12).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getMonthBoundsFromDate(isoDate: string): {
  readonly firstDay: string;
  readonly lastDay: string;
  readonly year: number;
  readonly month: number;
  readonly daysInMonth: number;
} {
  const { year, month } = parseIsoDateParts(isoDate);
  const daysInMonth = getDaysInMonth(year, month);
  return {
    firstDay: formatIsoDateParts(year, month, 1),
    lastDay: formatIsoDateParts(year, month, daysInMonth),
    year,
    month,
    daysInMonth
  };
}

export function addMonthsToIsoDate(
  isoDate: string,
  offsetMonths: number
): string {
  const { year, month, day } = parseIsoDateParts(isoDate);
  const totalMonths = year * 12 + (month - 1) + offsetMonths;
  const targetYear = Math.min(2100, Math.max(2020, Math.floor(totalMonths / 12)));
  const rawMonthIndex = ((totalMonths % 12) + 12) % 12;
  const targetMonth = rawMonthIndex + 1;
  const maxDay = getDaysInMonth(targetYear, targetMonth);
  const clampedDay = Math.min(day, maxDay);
  return formatIsoDateParts(targetYear, targetMonth, clampedDay);
}

export function addYearsToIsoDate(
  isoDate: string,
  offsetYears: number
): string {
  const { year, month, day } = parseIsoDateParts(isoDate);
  const targetYear = Math.min(2100, Math.max(2020, year + offsetYears));
  const maxDay = getDaysInMonth(targetYear, month);
  return formatIsoDateParts(targetYear, month, Math.min(day, maxDay));
}

export interface MonthCalendarCell {
  readonly key: string;
  readonly isoDate: string | null;
  readonly dayNumber: number | null;
}

/**
 * Builds a Monday-first calendar grid (weeks of 7 cells) for a given year & month (1..12).
 */
export function buildMonthCalendarCells(
  year: number,
  month1To12: number,
  timeZone: string
): MonthCalendarCell[] {
  const firstDayIso = formatIsoDateParts(year, month1To12, 1);
  const daysInMonth = getDaysInMonth(year, month1To12);
  const firstDow = getDayOfWeekInTimeZone(firstDayIso, timeZone); // 0=Sun..6=Sat
  const leadingBlanks = firstDow === 0 ? 6 : firstDow - 1;

  const cells: MonthCalendarCell[] = [];
  for (let i = 0; i < leadingBlanks; i += 1) {
    cells.push({
      key: `lead-${year}-${month1To12}-${i}`,
      isoDate: null,
      dayNumber: null
    });
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const isoDate = formatIsoDateParts(year, month1To12, day);
    cells.push({
      key: isoDate,
      isoDate,
      dayNumber: day
    });
  }

  const remainder = cells.length % 7;
  if (remainder !== 0) {
    const trailing = 7 - remainder;
    for (let i = 0; i < trailing; i += 1) {
      cells.push({
        key: `trail-${year}-${month1To12}-${i}`,
        isoDate: null,
        dayNumber: null
      });
    }
  }

  return cells;
}

export function getWeekBoundsFromDate(
  isoDate: string,
  timeZone: string
): { readonly monday: string; readonly sunday: string } {
  const dayOfWeek = getDayOfWeekInTimeZone(isoDate, timeZone);
  const offsetToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = addDaysToIsoDate(isoDate, offsetToMonday);
  const sunday = addDaysToIsoDate(monday, 6);
  return { monday, sunday };
}

function capitalizeFirst(value: string): string {
  if (value.length === 0) {
    return value;
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function formatShortDateLabel(
  isoDate: string,
  timeZone: string
): string {
  const noonUtc = localDateTimeToUtc(isoDate, "12:00", timeZone);
  const formatted = new Intl.DateTimeFormat("es-MX", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short"
  }).format(noonUtc);
  return capitalizeFirst(formatted.replace(/\.+$/u, ""));
}

export function formatMonthYearHeading(isoDate: string): string {
  const { year, month } = parseIsoDateParts(isoDate);
  const monthLabel = MONTH_NAMES_ES[month - 1] ?? "Mes";
  return `${monthLabel} ${year}`;
}

export function formatDaySheetHeading(
  isoDate: string,
  timeZone: string
): string {
  const noonUtc = localDateTimeToUtc(isoDate, "12:00", timeZone);
  const formatted = new Intl.DateTimeFormat("es-MX", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(noonUtc);
  return capitalizeFirst(formatted);
}

export function formatRangeHeading(
  fromIso: string,
  toIso: string,
  timeZone: string
): string {
  if (fromIso === toIso) {
    return formatLocalDateLabel(fromIso, timeZone);
  }

  const startNoon = localDateTimeToUtc(fromIso, "12:00", timeZone);
  const endNoon = localDateTimeToUtc(toIso, "12:00", timeZone);

  const dayMonthFormatter = new Intl.DateTimeFormat("es-MX", {
    timeZone,
    day: "numeric",
    month: "short"
  });

  const startText = dayMonthFormatter.format(startNoon).replace(/\.+$/u, "");
  const endText = dayMonthFormatter.format(endNoon).replace(/\.+$/u, "");
  return `${startText} – ${endText}`;
}

export function formatBlockIntervalInTz(
  startAtIso: string,
  endAtIso: string,
  timeZone: string
): { readonly dateSummary: string; readonly timeSummary: string } {
  const startDate = new Date(startAtIso);
  const endDate = new Date(endAtIso);

  const startParts = formatInTimeZone(startDate, timeZone);
  const endParts = formatInTimeZone(endDate, timeZone);

  if (startParts.date === endParts.date) {
    return {
      dateSummary: formatShortDateLabel(startParts.date, timeZone),
      timeSummary: `${startParts.time} – ${endParts.time}`
    };
  }

  return {
    dateSummary: `${formatShortDateLabel(startParts.date, timeZone)} al ${formatShortDateLabel(endParts.date, timeZone)}`,
    timeSummary: `${startParts.time} a ${endParts.time}`
  };
}

export function getBlocksForLocalDate(
  blocks: readonly AdminScheduleBlock[],
  isoDate: string,
  timeZone: string,
  resourceFilter: string
): AdminScheduleBlock[] {
  let dayStart: Date;
  let dayEnd: Date;
  try {
    dayStart = localDateTimeToUtc(isoDate, "00:00", timeZone);
    dayEnd = localDateTimeToUtc(addDaysToIsoDate(isoDate, 1), "00:00", timeZone);
  } catch {
    return [];
  }

  const dayInterval = { start: dayStart, end: dayEnd };

  return blocks.filter((block) => {
    if (
      resourceFilter !== "all" &&
      block.resourceId !== null &&
      block.resourceId !== resourceFilter
    ) {
      return false;
    }

    const blockStart = new Date(block.startAt);
    const blockEnd = new Date(block.endAt);
    if (
      Number.isNaN(blockStart.getTime()) ||
      Number.isNaN(blockEnd.getTime()) ||
      blockEnd.getTime() <= blockStart.getTime()
    ) {
      return false;
    }

    return slotsOverlap({ start: blockStart, end: blockEnd }, dayInterval);
  });
}

export function formatHourLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

export function parseHourFromLocalTime(localTime: string): number {
  const [hourStr = "9"] = localTime.split(":");
  const parsed = Number.parseInt(hourStr, 10);
  if (Number.isNaN(parsed)) {
    return 9;
  }
  return Math.min(23, Math.max(0, parsed));
}

export function formatBookingStatusLabel(status: BookingStatus): string {
  switch (status) {
    case "pending":
      return "Pendiente";
    case "confirmed":
      return "Confirmada";
    case "cancelled":
      return "Cancelada";
    case "expired":
      return "Vencida";
  }
}

export function getBookingStatusBadgeClass(status: BookingStatus): string {
  switch (status) {
    case "confirmed":
      return "border-state-success-border bg-state-success-bg text-state-success";
    case "pending":
      return "border-strong bg-subtle text-primary";
    case "cancelled":
      return "border-state-conflict-border bg-state-conflict-bg text-state-conflict";
    case "expired":
      return "border-subtle bg-subtle text-muted";
  }
}

export function formatAdminRoleLabel(role: AdminUserRole): string {
  return role === "owner" ? "Titular" : "Equipo";
}

export function formatResourceKindLabel(kind: ResourceKind): string {
  return kind === "specialist" ? "Especialista" : "Espacio o sala";
}

export function formatServiceModeLabel(
  mode: ServiceMode,
  capacity: number
): string {
  if (mode === "one_to_one") {
    return "Individual · 1 persona";
  }
  return `Grupal · hasta ${capacity} personas`;
}

export function parseMxnPesosToCents(rawInput: string): number | null {
  const trimmed = rawInput.trim().replace(/,/gu, ".");
  if (!/^\d+(?:\.\d{1,2})?$/u.test(trimmed)) {
    return null;
  }

  const [wholePart = "0", decimalPart = ""] = trimmed.split(".");
  const whole = Number.parseInt(wholePart, 10);
  const paddedDecimal = decimalPart.padEnd(2, "0");
  const cents = Number.parseInt(paddedDecimal, 10);

  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(cents)) {
    return null;
  }

  const totalCents = whole * 100 + cents;
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    return null;
  }

  return totalCents;
}

export function formatCentsToPesosInput(priceCents: number): string {
  if (priceCents % 100 === 0) {
    return String(priceCents / 100);
  }
  return (priceCents / 100).toFixed(2);
}
