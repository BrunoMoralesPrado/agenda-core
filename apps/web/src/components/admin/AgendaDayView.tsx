"use client";

import type {
  AdminBookingItem,
  AdminResource,
  AdminScheduleBlock
} from "@agenda-core/api";
import { formatInTimeZone, slotsOverlap, localDateTimeToUtc } from "@agenda-core/core";
import { useMemo } from "react";
import {
  addDaysToIsoDate,
  formatBookingStatusLabel,
  formatHourLabel,
  getBookingStatusBadgeClass,
  parseHourFromLocalTime
} from "./admin-format";
import {
  BanIcon,
  ClockIcon,
  PlusIcon,
  UsersGroupIcon
} from "./admin-icons";

export interface AgendaDayViewProps {
  readonly dateIso: string;
  readonly todayIso: string;
  readonly timezone: string;
  readonly bookings: readonly AdminBookingItem[];
  readonly dayBlocks: readonly AdminScheduleBlock[];
  readonly resources: readonly AdminResource[];
  readonly selectedBookingId: string | null;
  readonly onSelectBooking: (booking: AdminBookingItem) => void;
  readonly onQuickBookAt: (dateIso: string, timeHm: string) => void;
}

const DEFAULT_MIN_HOUR = 8;
const DEFAULT_MAX_HOUR = 20;

export function AgendaDayView({
  dateIso,
  todayIso,
  timezone,
  bookings,
  dayBlocks,
  resources,
  selectedBookingId,
  onSelectBooking,
  onQuickBookAt
}: AgendaDayViewProps) {
  const resourceNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of resources) {
      map.set(r.id, r.name);
    }
    return map;
  }, [resources]);

  const sortedDayBookings = useMemo(
    () =>
      bookings
        .filter((item) => item.localDate === dateIso)
        .sort((a, b) => {
          const cmp = a.localStart.localeCompare(b.localStart);
          if (cmp !== 0) {
            return cmp;
          }
          return a.customerName.localeCompare(b.customerName);
        }),
    [bookings, dateIso]
  );

  const hoursRange = useMemo(() => {
    let minHour = DEFAULT_MIN_HOUR;
    let maxHour = DEFAULT_MAX_HOUR;

    for (const booking of sortedDayBookings) {
      const startHour = parseHourFromLocalTime(booking.localStart);
      const endHour = parseHourFromLocalTime(booking.localEnd);
      if (startHour < minHour) {
        minHour = startHour;
      }
      if (startHour > maxHour) {
        maxHour = startHour;
      }
      if (endHour > maxHour && booking.localEnd !== "00:00") {
        maxHour = Math.min(23, endHour);
      }
    }

    const list: number[] = [];
    for (let h = minHour; h <= maxHour; h += 1) {
      list.push(h);
    }
    return list;
  }, [sortedDayBookings]);

  const bookingsByHour = useMemo(() => {
    const map = new Map<number, AdminBookingItem[]>();
    for (const booking of sortedDayBookings) {
      const hour = parseHourFromLocalTime(booking.localStart);
      const existing = map.get(hour);
      if (existing) {
        existing.push(booking);
      } else {
        map.set(hour, [booking]);
      }
    }
    return map;
  }, [sortedDayBookings]);

  const blocksByHour = useMemo(() => {
    const map = new Map<number, AdminScheduleBlock[]>();
    if (dayBlocks.length === 0) {
      return map;
    }

    for (const hour of hoursRange) {
      const startHm = formatHourLabel(hour);
      const nextDateIso = hour === 23 ? addDaysToIsoDate(dateIso, 1) : dateIso;
      const endHm = hour === 23 ? "00:00" : formatHourLabel(hour + 1);

      let hourStart: Date;
      let hourEnd: Date;
      try {
        hourStart = localDateTimeToUtc(dateIso, startHm, timezone);
        hourEnd = localDateTimeToUtc(nextDateIso, endHm, timezone);
      } catch {
        continue;
      }

      const matching = dayBlocks.filter((block) => {
        const bStart = new Date(block.startAt);
        const bEnd = new Date(block.endAt);
        if (
          Number.isNaN(bStart.getTime()) ||
          Number.isNaN(bEnd.getTime()) ||
          bEnd <= bStart
        ) {
          return false;
        }
        return slotsOverlap(
          { start: hourStart, end: hourEnd },
          { start: bStart, end: bEnd }
        );
      });

      if (matching.length > 0) {
        map.set(hour, matching);
      }
    }

    return map;
  }, [dateIso, dayBlocks, hoursRange, timezone]);

  const isToday = dateIso === todayIso;

  return (
    <div className="overflow-hidden rounded-2xl border border-subtle bg-surface">
      {/* Cabecera discreta de hoja rayada */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle bg-subtle px-4 py-2.5 text-[0.8125rem] text-muted sm:px-5">
        <span className="font-medium text-primary">
          {isToday ? "Hoja de hoy · Línea por hora" : "Hoja del día · Línea por hora"}
        </span>
        <span>
          Toca una cita para ver su detalle o un renglón libre para anotar
        </span>
      </div>

      <ol
        aria-label="Línea de tiempo por horas"
        className="divide-y divide-border-subtle"
      >
        {hoursRange.map((hour) => {
          const hourLabel = formatHourLabel(hour);
          const hourBookings = bookingsByHour.get(hour) ?? [];
          const hourBlocks = blocksByHour.get(hour) ?? [];
          const hasBookings = hourBookings.length > 0;

          return (
            <li
              key={hour}
              className="grid grid-cols-[4.25rem_minmax(0,1fr)] sm:grid-cols-[5.25rem_minmax(0,1fr)]"
            >
              {/* Margen izquierdo de hora tipo cuaderno */}
              <div className="flex flex-col items-end justify-between border-r border-subtle bg-subtle/45 px-2.5 py-3 sm:px-3.5">
                <span className="tabular-nums text-[0.875rem] font-semibold text-primary">
                  {hourLabel}
                </span>
                {hasBookings ? (
                  <button
                    type="button"
                    onClick={() => onQuickBookAt(dateIso, hourLabel)}
                    aria-label={`Anotar otra cita a las ${hourLabel}`}
                    title={`Anotar cita a las ${hourLabel}`}
                    className="ui-press mt-2 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-strong bg-surface text-accent hover:border-accent hover:bg-accent-soft"
                  >
                    <PlusIcon size={15} />
                  </button>
                ) : null}
              </div>

              {/* Contenido del renglón horario */}
              <div className="flex flex-col gap-2 p-2.5 sm:p-3">
                {hourBlocks.map((block) => {
                  const startLocal = formatInTimeZone(
                    new Date(block.startAt),
                    timezone
                  );
                  const endLocal = formatInTimeZone(
                    new Date(block.endAt),
                    timezone
                  );
                  const scopeLabel =
                    block.resourceId === null
                      ? "Todo el negocio"
                      : (resourceNameById.get(block.resourceId) ?? "Especialista");

                  return (
                    <div
                      key={`${block.id}-${hour}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle bg-subtle px-3 py-2 text-[0.8125rem] text-muted"
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium text-primary">
                        <BanIcon size={14} className="shrink-0 text-accent" />
                        <span>
                          Bloqueado ({scopeLabel})
                          {block.reason ? ` · ${block.reason}` : ""}
                        </span>
                      </span>
                      <span className="tabular-nums text-[0.75rem]">
                        {startLocal.time} – {endLocal.time}
                      </span>
                    </div>
                  );
                })}

                {hasBookings ? (
                  <div className="flex flex-col gap-2">
                    {hourBookings.map((booking) => {
                      const isSelected = selectedBookingId === booking.id;
                      const isCancelledOrExpired =
                        booking.status === "cancelled" ||
                        booking.status === "expired";

                      return (
                        <button
                          key={booking.id}
                          type="button"
                          onClick={() => onSelectBooking(booking)}
                          aria-pressed={isSelected}
                          className={`ui-press touch-target flex w-full flex-col gap-1.5 rounded-xl border px-3.5 py-3 text-left ${
                            isSelected
                              ? "border-accent bg-accent-soft ring-2 ring-accent"
                              : isCancelledOrExpired
                                ? "border-subtle bg-subtle/60 text-muted hover:border-strong"
                                : "border-subtle bg-surface hover:border-accent"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="tabular-nums inline-flex items-center gap-1.5 text-[0.9375rem] font-bold text-primary">
                              <ClockIcon
                                size={15}
                                className="shrink-0 text-accent"
                              />
                              <span>
                                {booking.localStart} – {booking.localEnd}
                              </span>
                            </span>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {booking.mode === "group" ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-subtle bg-accent-soft px-2.5 py-0.5 text-[0.75rem] font-semibold text-accent">
                                  <UsersGroupIcon size={13} />
                                  <span>Grupal</span>
                                </span>
                              ) : null}
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[0.75rem] font-semibold ${getBookingStatusBadgeClass(booking.status)}`}
                              >
                                {formatBookingStatusLabel(booking.status)}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                            <p className="text-[0.9375rem] font-semibold text-primary">
                              {booking.customerName}
                            </p>
                            <p className="text-[0.8125rem] text-muted">
                              {booking.serviceName} · {booking.resourceName}
                            </p>
                          </div>

                          {booking.generalNote ? (
                            <p className="line-clamp-1 text-[0.8125rem] text-muted">
                              Nota: {booking.generalNote}
                            </p>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onQuickBookAt(dateIso, hourLabel)}
                    className="ui-press group flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border border-dashed border-subtle bg-canvas/55 px-3.5 py-2.5 text-left hover:border-accent hover:bg-accent-soft"
                  >
                    <span className="text-[0.875rem] text-muted group-hover:text-primary">
                      Espacio disponible a las{" "}
                      <strong className="tabular-nums font-semibold text-primary">
                        {hourLabel}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-strong bg-surface px-2.5 py-1 text-[0.8125rem] font-semibold text-accent group-hover:border-accent">
                      <PlusIcon size={14} />
                      <span>Anotar aquí</span>
                    </span>
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
