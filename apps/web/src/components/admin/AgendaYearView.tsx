"use client";

import type { AdminBookingsSummaryDay } from "@agenda-core/api";
import { useMemo } from "react";
import {
  buildMonthCalendarCells,
  formatIsoDateParts,
  MONTH_NAMES_ES,
  ORDERED_WEEKDAYS
} from "./admin-format";
import { ChevronRightIcon } from "./admin-icons";

export interface AgendaYearViewProps {
  readonly year: number;
  readonly todayIso: string;
  readonly timezone: string;
  readonly summaryDays: readonly AdminBookingsSummaryDay[];
  readonly isLoading: boolean;
  readonly onOpenMonth: (firstDayIso: string) => void;
  readonly onOpenDay: (dateIso: string) => void;
}

export function AgendaYearView({
  year,
  todayIso,
  timezone,
  summaryDays,
  isLoading,
  onOpenMonth,
  onOpenDay
}: AgendaYearViewProps) {
  const summaryByDate = useMemo(() => {
    const map = new Map<string, AdminBookingsSummaryDay>();
    for (const day of summaryDays) {
      map.set(day.date, day);
    }
    return map;
  }, [summaryDays]);

  const monthCards = useMemo(() => {
    return MONTH_NAMES_ES.map((monthName, index) => {
      const month1To12 = index + 1;
      const firstDayIso = formatIsoDateParts(year, month1To12, 1);
      const cells = buildMonthCalendarCells(year, month1To12, timezone);

      let activeBookings = 0;
      let blockedDays = 0;
      for (const cell of cells) {
        if (!cell.isoDate) {
          continue;
        }
        const dayInfo = summaryByDate.get(cell.isoDate);
        if (dayInfo) {
          activeBookings += dayInfo.confirmedCount + dayInfo.pendingCount;
          if (dayInfo.hasBlock) {
            blockedDays += 1;
          }
        }
      }

      return {
        month1To12,
        monthName,
        firstDayIso,
        cells,
        activeBookings,
        blockedDays
      };
    });
  }, [summaryByDate, timezone, year]);

  return (
    <div className="flex flex-col gap-4">
      {/* Leyenda tranquila de ocupación */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-subtle bg-surface px-4 py-3 text-[0.8125rem] text-muted sm:px-5">
        <span>
          Toca el nombre de un mes para ver su cuadrícula completa o un día para
          ir directo a su hoja por horas.
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 rounded border border-subtle bg-surface"
            />
            <span>Sin citas</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 rounded border border-accent bg-accent-soft"
            />
            <span>1–2 citas</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 rounded bg-accent"
            />
            <span>3+ citas</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full bg-marker"
            />
            <span>Con bloqueo</span>
          </span>
        </div>
      </div>

      {isLoading && summaryDays.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="skeleton-pulse h-56 rounded-2xl border border-subtle"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {monthCards.map((month) => (
            <section
              key={month.month1To12}
              aria-label={`${month.monthName} ${year}`}
              className="flex flex-col gap-2.5 rounded-2xl border border-subtle bg-surface p-4"
            >
              {/* Encabezado clicable para saltar al mes */}
              <div className="flex items-center justify-between gap-2 border-b border-subtle pb-2.5">
                <button
                  type="button"
                  onClick={() => onOpenMonth(month.firstDayIso)}
                  className="ui-press inline-flex min-h-[40px] items-center gap-1 rounded-lg px-2 py-1 text-left font-serif text-[1.25rem] leading-none text-primary hover:bg-subtle hover:text-accent"
                >
                  <span>{month.monthName}</span>
                  <ChevronRightIcon size={16} className="text-muted" />
                </button>

                <span className="tabular-nums rounded-full border border-subtle bg-subtle px-2.5 py-0.5 text-[0.75rem] font-semibold text-primary">
                  {month.activeBookings}{" "}
                  {month.activeBookings === 1 ? "cita" : "citas"}
                </span>
              </div>

              {/* Iniciales Lun..Dom */}
              <div
                aria-hidden="true"
                className="grid grid-cols-7 text-center text-[0.6875rem] font-semibold text-muted"
              >
                {ORDERED_WEEKDAYS.map((w) => (
                  <span key={w.dayOfWeek} className="py-0.5">
                    {w.narrowLabel}
                  </span>
                ))}
              </div>

              {/* Mini cuadrícula de días */}
              <div className="grid grid-cols-7 gap-1">
                {month.cells.map((cell) => {
                  if (!cell.isoDate || cell.dayNumber === null) {
                    return (
                      <span
                        key={cell.key}
                        aria-hidden="true"
                        className="h-8 w-full"
                      />
                    );
                  }

                  const isoDate = cell.isoDate;
                  const info = summaryByDate.get(isoDate);
                  const activeCount = info
                    ? info.confirmedCount + info.pendingCount
                    : 0;
                  const hasBlock = info?.hasBlock ?? false;
                  const isToday = isoDate === todayIso;

                  let cellToneClass =
                    "border border-transparent bg-surface text-primary hover:border-strong hover:bg-subtle";
                  if (activeCount >= 3) {
                    cellToneClass =
                      "border border-accent bg-accent font-bold text-accent-contrast hover:bg-accent-hover";
                  } else if (activeCount >= 1) {
                    cellToneClass =
                      "border border-accent/50 bg-accent-soft font-semibold text-accent hover:border-accent";
                  }

                  const todayRingClass = isToday
                    ? "ring-2 ring-focus ring-offset-1 ring-offset-surface"
                    : "";

                  return (
                    <button
                      key={cell.key}
                      type="button"
                      onClick={() => onOpenDay(isoDate)}
                      aria-label={`${cell.dayNumber} de ${month.monthName} de ${year}${
                        activeCount > 0
                          ? `, ${activeCount} ${activeCount === 1 ? "cita" : "citas"}`
                          : ", sin citas"
                      }${hasBlock ? ", con bloqueo programado" : ""}`}
                      className={`ui-press tabular-nums relative inline-flex h-8 w-full items-center justify-center rounded-lg text-[0.75rem] ${cellToneClass} ${todayRingClass}`}
                    >
                      <span>{cell.dayNumber}</span>
                      {hasBlock ? (
                        <span
                          aria-hidden="true"
                          className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-marker"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
