import { InvalidTimeSlotError, type TimeSlot } from "@agenda-core/core";
import { customType } from "drizzle-orm/pg-core";

function parseBoundTimestamp(rawBound: string): Date {
  let clean = rawBound.trim();
  if (clean.startsWith('"') && clean.endsWith('"') && clean.length >= 2) {
    clean = clean.slice(1, -1).replace(/""/g, '"').trim();
  }

  if (clean.length === 0 || clean.toLowerCase().includes("infinity")) {
    throw new InvalidTimeSlotError("El rango de horario no tiene límites válidos.");
  }

  const normalized = clean
    .replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2}(?:\.\d+)?)/, "$1T$2")
    .replace(/([+-]\d{2})$/, "$1:00")
    .replace(/([+-]\d{2})(\d{2})$/, "$1:$2");

  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) {
    throw new InvalidTimeSlotError("No se pudo interpretar la fecha del rango de horario.");
  }

  return date;
}

export function serializeTstzRange(slot: TimeSlot): string {
  if (
    !(slot.start instanceof Date) ||
    !(slot.end instanceof Date) ||
    Number.isNaN(slot.start.getTime()) ||
    Number.isNaN(slot.end.getTime()) ||
    slot.start.getTime() >= slot.end.getTime()
  ) {
    throw new InvalidTimeSlotError(
      "El horario de fin debe ser posterior al horario de inicio."
    );
  }

  return `[${slot.start.toISOString()},${slot.end.toISOString()})`;
}

export function parseTstzRange(rawRange: string): TimeSlot {
  const trimmed = rawRange.trim();
  if (!trimmed.startsWith("[") || !trimmed.endsWith(")")) {
    throw new InvalidTimeSlotError(
      "El rango de horario en base de datos debe ser semiabierto [inicio, fin)."
    );
  }

  const inner = trimmed.slice(1, -1);
  const parts = inner.split(",");
  if (parts.length !== 2 || parts[0] === undefined || parts[1] === undefined) {
    throw new InvalidTimeSlotError("Formato inválido de tstzrange.");
  }

  const start = parseBoundTimestamp(parts[0]);
  const end = parseBoundTimestamp(parts[1]);

  if (start.getTime() >= end.getTime()) {
    throw new InvalidTimeSlotError(
      "El rango de horario recuperado tiene un inicio mayor o igual al fin."
    );
  }

  return { start, end };
}

export const tstzrange = customType<{
  data: TimeSlot;
  driverData: string;
}>({
  dataType() {
    return "tstzrange";
  },
  toDriver(value: TimeSlot): string {
    return serializeTstzRange(value);
  },
  fromDriver(value: string): TimeSlot {
    return parseTstzRange(value);
  }
});
