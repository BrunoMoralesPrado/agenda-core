import type { AvailabilityEvent, AvailableSlot } from "@agenda-core/api";
import {
  formatInTimeZone,
  localDateTimeToUtc,
  slotsOverlap
} from "@agenda-core/core";

export interface UpcomingDateOption {
  readonly isoDate: string;
  readonly relativeLabel: string | null;
  readonly weekdayLabel: string;
  readonly dayNumber: string;
  readonly monthLabel: string;
  readonly fullLabel: string;
}

export interface ApplyAvailabilityEventParams {
  readonly slots: readonly AvailableSlot[];
  readonly selectedSlot: AvailableSlot | null;
  readonly event: AvailabilityEvent;
  readonly currentResourceId: string;
  readonly currentDate: string;
  readonly timeZone: string;
}

export interface ApplyAvailabilityEventResult {
  readonly nextSlots: AvailableSlot[];
  readonly selectedWasTaken: boolean;
  readonly removedSlot: AvailableSlot | null;
}

const mxnWholeFormatter = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0
});

const mxnFractionFormatter = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

function capitalizeFirst(text: string): string {
  if (text.length === 0) {
    return text;
  }
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function cleanAbbreviation(text: string): string {
  return text.replace(/\.+$/u, "").trim();
}

export function addDaysToIsoDate(isoDate: string, offsetDays: number): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!parts || !parts[1] || !parts[2] || !parts[3]) {
    throw new Error(`La fecha "${isoDate}" debe tener el formato YYYY-MM-DD.`);
  }

  const year = Number(parts[1]);
  const month = Number(parts[2]);
  const day = Number(parts[3]);

  const utcNoon = new Date(Date.UTC(2000, 0, 1, 12, 0, 0, 0));
  utcNoon.setUTCFullYear(year, month - 1, day + offsetDays);

  const nextYear = String(utcNoon.getUTCFullYear()).padStart(4, "0");
  const nextMonth = String(utcNoon.getUTCMonth() + 1).padStart(2, "0");
  const nextDay = String(utcNoon.getUTCDate()).padStart(2, "0");

  return `${nextYear}-${nextMonth}-${nextDay}`;
}

export function formatPriceMxn(priceCents: number): string {
  const normalizedAmount = priceCents === 0 ? 0 : priceCents / 100;
  const formatter =
    priceCents % 100 === 0 ? mxnWholeFormatter : mxnFractionFormatter;

  return formatter.format(normalizedAmount);
}

export function formatLocalDateLabel(
  isoDate: string,
  timeZone: string
): string {
  const localNoonUtc = localDateTimeToUtc(isoDate, "12:00", timeZone);
  const formatted = new Intl.DateTimeFormat("es-MX", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long"
  }).format(localNoonUtc);

  return capitalizeFirst(formatted);
}

export function getUpcomingLocalDates(
  timeZone: string,
  count = 7,
  now: Date = new Date()
): UpcomingDateOption[] {
  if (!Number.isInteger(count) || count <= 0) {
    return [];
  }

  const todayLocalIso = formatInTimeZone(now, timeZone).date;
  const weekdayFormatter = new Intl.DateTimeFormat("es-MX", {
    timeZone,
    weekday: "short"
  });
  const dayFormatter = new Intl.DateTimeFormat("es-MX", {
    timeZone,
    day: "numeric"
  });
  const monthFormatter = new Intl.DateTimeFormat("es-MX", {
    timeZone,
    month: "short"
  });

  const options: UpcomingDateOption[] = [];

  for (let offset = 0; offset < count; offset += 1) {
    const isoDate = addDaysToIsoDate(todayLocalIso, offset);
    const localNoonUtc = localDateTimeToUtc(isoDate, "12:00", timeZone);

    const relativeLabel =
      offset === 0 ? "Hoy" : offset === 1 ? "Mañana" : null;
    const weekdayLabel = capitalizeFirst(
      cleanAbbreviation(weekdayFormatter.format(localNoonUtc))
    );
    const dayNumber = dayFormatter.format(localNoonUtc);
    const monthLabel = cleanAbbreviation(
      monthFormatter.format(localNoonUtc)
    ).toLowerCase();
    const fullLabel = formatLocalDateLabel(isoDate, timeZone);

    options.push({
      isoDate,
      relativeLabel,
      weekdayLabel,
      dayNumber,
      monthLabel,
      fullLabel
    });
  }

  return options;
}

export function applyAvailabilityEvent(
  params: ApplyAvailabilityEventParams
): ApplyAvailabilityEventResult {
  const {
    slots,
    selectedSlot,
    event,
    currentResourceId,
    currentDate,
    timeZone
  } = params;

  if (event.resourceId !== currentResourceId) {
    return {
      nextSlots: [...slots],
      selectedWasTaken: false,
      removedSlot: null
    };
  }

  const eventStart = new Date(event.startAt);
  const eventEnd = new Date(event.endAt);

  if (
    Number.isNaN(eventStart.getTime()) ||
    Number.isNaN(eventEnd.getTime()) ||
    eventStart.getTime() >= eventEnd.getTime()
  ) {
    return {
      nextSlots: [...slots],
      selectedWasTaken: false,
      removedSlot: null
    };
  }

  const eventLocalDate = formatInTimeZone(eventStart, timeZone).date;
  if (eventLocalDate !== currentDate || event.type !== "slot_occupied") {
    return {
      nextSlots: [...slots],
      selectedWasTaken: false,
      removedSlot: null
    };
  }

  const eventInterval = { start: eventStart, end: eventEnd };
  const nextSlots: AvailableSlot[] = [];
  let firstRemovedFromList: AvailableSlot | null = null;

  for (const slot of slots) {
    const slotStart = new Date(slot.startAt);
    const slotEnd = new Date(slot.endAt);
    const overlaps = slotsOverlap(
      { start: slotStart, end: slotEnd },
      eventInterval
    );

    if (overlaps) {
      if (!firstRemovedFromList) {
        firstRemovedFromList = slot;
      }
    } else {
      nextSlots.push(slot);
    }
  }

  const selectedWasTaken =
    selectedSlot !== null &&
    slotsOverlap(
      {
        start: new Date(selectedSlot.startAt),
        end: new Date(selectedSlot.endAt)
      },
      eventInterval
    );

  const removedSlot = selectedWasTaken ? selectedSlot : firstRemovedFromList;

  return {
    nextSlots,
    selectedWasTaken,
    removedSlot
  };
}
