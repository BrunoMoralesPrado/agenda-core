import { apiErrorResponseSchema } from "@agenda-core/api";
import {
  formatInTimeZone,
  getDayOfWeekInTimeZone,
  localDateTimeToUtc,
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
}

export const ORDERED_WEEKDAYS: readonly WeekdayDefinition[] = [
  { dayOfWeek: 1, label: "Lunes", shortLabel: "Lun" },
  { dayOfWeek: 2, label: "Martes", shortLabel: "Mar" },
  { dayOfWeek: 3, label: "Miércoles", shortLabel: "Mié" },
  { dayOfWeek: 4, label: "Jueves", shortLabel: "Jue" },
  { dayOfWeek: 5, label: "Viernes", shortLabel: "Vie" },
  { dayOfWeek: 6, label: "Sábado", shortLabel: "Sáb" },
  { dayOfWeek: 0, label: "Domingo", shortLabel: "Dom" }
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
