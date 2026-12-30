"use client";

import type {
  AdminBookingItem,
  AdminScheduleBlock
} from "@agenda-core/api";
import { useMemo } from "react";
import {
  buildMonthCalendarCells,
  formatShortDateLabel,
  getBlocksForLocalDate,
  ORDERED_WEEKDAYS,
  parseIsoDateParts
} from "./admin-format";
import { BanIcon, PlusIcon } from "./admin-icons";

export interface AgendaMonthViewProps {
  readonly anchorDate: string;
  readonly todayIso: string;
  readonly timezone: string;
  readonly resourceFilter: string;
  readonly bookings: readonly AdminBookingItem[];
  readonly blocks: readonly AdminScheduleBlock[];
  readonly summaryBlockDates: ReadonlySet<string>;
  readonly onOpenDay: (dateIso: string) => void;
  readonly onQuickBookDate: (dateIso: string) => void;
}

interface DayAggregate {
  readonly totalActive: number;
  readonly confirmed: number;
  readonly pending: number;
  readonly cancelled: number;
  readonly previews: readonly AdminBookingItem[];
}

export function AgendaMonthView({
  anchorDate,
  todayIso,
  timezone,
  resourceFilter,
  bookings,
  blocks,
  summaryBlockDates,
  onOpenDay,
  onQuickBookDate
}: AgendaMonthViewProps) {
  const { year, month } = parseIsoDateParts(anchorDate);

  const cells = useMemo(
    () => buildMonthCalendarCells(year, month, timezone),
    [month, timezone, year]
  );

  const byDate = useMemo(() => {
    const map = new Map<string, DayAggregate>();
    const sorted = [...bookings].sort((a, b) =>
      a.localStart.localeCompare(b.localStart)
    );

    for (const item of sorted) {
      const current = map.get(item.localDate) ?? {
        totalActive: 0,
        confirmed: 0,
        pending: 0,
        cancelled: 0,
        previews: []
      };

      const isActive =
        item.status === "confirmed" || item.status === "pending";
      const nextPreviews =
        isActive && current.previews.length < 2
          ? [...current.previews, item]
          : current.previews;

      map.set(item.localDate, {
        totalActive: current.totalActive + (isActive ? 1 : 0),
        confirmed:
          current.confirmed + (item.status === "confirmed" ? 1 : 0),
        pending: current.pending + (item.status === "pending" ? 1 : 0),
        cancelled:
          current.cancelled +
          (item.status === "cancelled" || item.status === "expired" ? 1 : 0),
        previews: nextPreviews
      });
    }

    return map;
  }, [bookings]);

  const blockDatesInMonth = useMemo(() => {
    const set = new Set<string>();
    for (const cell of cells) {
      if (!cell.isoDate) {
        continue;
      }
      if (summaryBlockDates.has(cell.isoDate)) {
        set.add(cell.isoDate);
        continue;
      }
      const dayBlocks = getBlocksForLocalDate(
        blocks,
        cell.isoDate,
        timezone,
        resourceFilter
      );
      if (dayBlocks.length > 0) {
        set.add(cell.isoDate);
      }
    }
    return set;
  }, [blocks, cells, resourceFilter, summaryBlockDates, timezone]);

  return (
    <div className="overflow-hidden rounded-2xl border border-subtle bg-surface">
      {/* Encabezado de días de la semana */}
      <div className="grid grid-cols-7 border-b border-subtle bg-subtle text-center text-[0.75rem] font-semibold text-muted sm:text-[0.8125rem]">
        {ORDERED_WEEKDAYS.map((weekday) => (
          <div key={weekday.dayOfWeek} className="px-1 py-2.5">
            <span className="hidden sm:inline">{weekday.shortLabel}</span>
            <span className="sm:hidden">{weekday.narrowLabel}</span>
          </div>
        ))}
      </div>

      {/* Cuadrícula de días */}
      <div className="grid grid-cols-7 divide-x divide-y divide-border-subtle">
        {cells.map((cell) => {
          if (!cell.isoDate || cell.dayNumber === null) {
            return (
              <div
                key={cell.key}
                aria-hidden="true"
                className="min-h-[5.5rem] bg-subtle/35 sm:min-h-[7.5rem]"
              />
            );
          }

          const isoDate = cell.isoDate;
          const isToday = isoDate === todayIso;
          const isSelected = isoDate === anchorDate;
          const stats = byDate.get(isoDate);
          const hasBlock = blockDatesInMonth.has(isoDate);
          const activeCount = stats?.totalActive ?? 0;
          const dateLabel = formatShortDateLabel(isoDate, timezone);

          return (
            <div
              key={cell.key}
              className={`relative flex min-h-[5.75rem] flex-col justify-between p-1.5 sm:min-h-[7.75rem] sm:p-2.5 ${
                isSelected
                  ? "bg-accent-soft/55"
                  : "bg-surface hover:bg-subtle/45"
              }`}
            >
              {/* Fila superior: número de día (abre Día) + botón rápido + */}
              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => onOpenDay(isoDate)}
                  aria-label={`Abrir hoja del ${dateLabel}${
                    activeCount > 0
                      ? `, ${activeCount} ${activeCount === 1 ? "cita" : "citas"}`
                      : ", sin citas"
                  }`}
                  className={`ui-press tabular-nums inline-flex h-8 min-w-[2rem] items-center justify-center rounded-lg px-1.5 text-[0.875rem] font-bold ${
                    isToday
                      ? "bg-accent text-accent-contrast"
                      : isSelected
                        ? "border border-accent bg-surface text-accent"
                        : "text-primary hover:bg-subtle"
                  }`}
                >
                  {cell.dayNumber}
                </button>

                <button
                  type="button"
                  onClick={() => onQuickBookDate(isoDate)}
                  aria-label={`Anotar cita el ${dateLabel}`}
                  title={`Anotar cita el ${dateLabel}`}
                  className="ui-press inline-flex h-8 w-8 items-center justify-center rounded-lg border border-subtle bg-surface text-muted hover:border-accent hover:bg-accent-soft hover:text-accent"
                >
                  <PlusIcon size={14} />
                </button>
              </div>

              {/* Cuerpo clicable del día para abrir vista Día */}
              <button
                type="button"
                onClick={() => onOpenDay(isoDate)}
                className="mt-1.5 flex w-full flex-1 flex-col items-start justify-end gap-1 text-left"
              >
                {hasBlock ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-subtle bg-subtle px-1.5 py-0.5 text-[0.6875rem] font-semibold text-primary">
                    <BanIcon size={11} className="shrink-0 text-accent" />
                    <span className="hidden sm:inline">Bloqueo</span>
                  </span>
                ) : null}

                {activeCount > 0 ? (
                  <>
                    <span className="tabular-nums inline-flex items-center rounded-md bg-accent-soft px-2 py-0.5 text-[0.75rem] font-semibold text-accent">
                      {activeCount}{" "}
                      <span className="ml-1 hidden sm:inline">
                        {activeCount === 1 ? "cita" : "citas"}
                      </span>
                    </span>

                    {stats && stats.pending > 0 ? (
                      <span className="tabular-nums hidden text-[0.6875rem] font-medium text-muted sm:block">
                        {stats.pending} por confirmar
                      </span>
                    ) : null}

                    {stats && stats.previews[0] ? (
                      <span className="hidden w-full truncate text-[0.75rem] text-primary lg:block">
                        <strong className="tabular-nums font-semibold">
                          {stats.previews[0].localStart}
                        </strong>{" "}
                        {stats.previews[0].customerName}
                      </span>
                    ) : null}
                  </>
                ) : (
                  <span className="hidden text-[0.75rem] text-muted sm:inline">
                    Libre
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Leyenda breve */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle bg-subtle px-4 py-2.5 text-[0.8125rem] text-muted sm:px-5">
        <span>Toca cualquier día para abrir su hoja por horas</span>
        <span>Usa el botón + de una casilla para anotar directo en esa fecha</span>
      </div>
    </div>
  );
}
