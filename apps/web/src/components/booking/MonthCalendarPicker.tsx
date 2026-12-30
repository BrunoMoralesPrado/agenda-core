"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent
} from "react";
import { addDaysToIsoDate } from "../../lib/booking-format";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

export interface MonthCalendarPickerProps {
  readonly selectedDate: string;
  readonly minDate: string;
  readonly todayDate: string;
  readonly onSelectDate: (nextIsoDate: string) => void;
  readonly closedWeekdays?: readonly number[];
  readonly closedDates?: readonly string[];
}

interface ParsedYearMonth {
  readonly year: number;
  readonly month: number;
}

interface CalendarDayCell {
  readonly isoDate: string;
  readonly dayNumber: number;
  readonly weekdaySundayZero: number;
  readonly isPast: boolean;
  readonly isClosed: boolean;
  readonly isToday: boolean;
  readonly isSelected: boolean;
  readonly accessibleLabel: string;
}

const MONTH_NAMES = [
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
] as const;

const WEEKDAY_FULL_NAMES_SUN_ZERO = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado"
] as const;

const WEEKDAY_HEADERS_MON_FIRST = [
  { short: "Lun", full: "Lunes" },
  { short: "Mar", full: "Martes" },
  { short: "Mié", full: "Miércoles" },
  { short: "Jue", full: "Jueves" },
  { short: "Vie", full: "Viernes" },
  { short: "Sáb", full: "Sábado" },
  { short: "Dom", full: "Domingo" }
] as const;

function parseIsoDateParts(isoDate: string): {
  readonly year: number;
  readonly month: number;
  readonly day: number;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match || !match[1] || !match[2] || !match[3]) {
    return { year: 2026, month: 1, day: 1 };
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3])
  };
}

function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function shiftYearMonth(
  current: ParsedYearMonth,
  deltaMonths: number
): ParsedYearMonth {
  const totalMonths = current.year * 12 + (current.month - 1) + deltaMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  return { year: nextYear, month: nextMonth };
}

function compareYearMonth(a: ParsedYearMonth, b: ParsedYearMonth): number {
  if (a.year !== b.year) {
    return a.year - b.year;
  }
  return a.month - b.month;
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0, 12, 0, 0)).getUTCDate();
}

function getWeekdaySundayZero(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0)).getUTCDay();
}

export function MonthCalendarPicker({
  selectedDate,
  minDate,
  todayDate,
  onSelectDate,
  closedWeekdays = [],
  closedDates = []
}: MonthCalendarPickerProps) {
  const initialSelectedParts = parseIsoDateParts(selectedDate);
  const minParts = parseIsoDateParts(minDate);

  const [viewedMonth, setViewedMonth] = useState<ParsedYearMonth>(() => ({
    year: initialSelectedParts.year,
    month: initialSelectedParts.month
  }));
  const [focusedIso, setFocusedIso] = useState<string>(selectedDate);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const pendingFocusIsoRef = useRef<string | null>(null);

  useEffect(() => {
    const parts = parseIsoDateParts(selectedDate);
    setViewedMonth((prev) =>
      prev.year === parts.year && prev.month === parts.month
        ? prev
        : { year: parts.year, month: parts.month }
    );
    setFocusedIso(selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    const targetIso = pendingFocusIsoRef.current;
    if (!targetIso) {
      return;
    }
    const button = gridRef.current?.querySelector<HTMLButtonElement>(
      `button[data-iso-date="${targetIso}"]`
    );
    if (button) {
      pendingFocusIsoRef.current = null;
      button.focus();
    }
  });

  const closedWeekdaySet = useMemo(
    () => new Set<number>(closedWeekdays),
    [closedWeekdays]
  );
  const closedDateSet = useMemo(
    () => new Set<string>(closedDates),
    [closedDates]
  );

  const isDateDisabled = (isoDate: string): boolean => {
    if (isoDate < minDate) {
      return true;
    }
    if (closedDateSet.has(isoDate)) {
      return true;
    }
    const parts = parseIsoDateParts(isoDate);
    const weekday = getWeekdaySundayZero(parts.year, parts.month, parts.day);
    return closedWeekdaySet.has(weekday);
  };

  const { leadingEmptyCells, dayCells, hasClosedDaysInView } = useMemo(() => {
    const daysCount = getDaysInMonth(viewedMonth.year, viewedMonth.month);
    const firstWeekdaySunZero = getWeekdaySundayZero(
      viewedMonth.year,
      viewedMonth.month,
      1
    );
    const mondayFirstOffset = (firstWeekdaySunZero + 6) % 7;
    const monthNameLower = (
      MONTH_NAMES[viewedMonth.month - 1] ?? "Enero"
    ).toLowerCase();

    const cells: CalendarDayCell[] = [];
    let closedVisible = false;

    for (let day = 1; day <= daysCount; day += 1) {
      const isoDate = formatIsoDate(viewedMonth.year, viewedMonth.month, day);
      const weekdaySundayZero = getWeekdaySundayZero(
        viewedMonth.year,
        viewedMonth.month,
        day
      );
      const isPast = isoDate < minDate;
      const isClosed =
        !isPast &&
        (closedDateSet.has(isoDate) || closedWeekdaySet.has(weekdaySundayZero));
      if (isClosed) {
        closedVisible = true;
      }
      const isToday = isoDate === todayDate;
      const isSelected = isoDate === selectedDate;
      const weekdayName =
        WEEKDAY_FULL_NAMES_SUN_ZERO[weekdaySundayZero] ?? "Día";

      const stateSuffix = isToday
        ? isClosed
          ? " (Hoy, cerrado)"
          : " (Hoy)"
        : isClosed
          ? " (Cerrado)"
          : isPast
            ? " (Fecha pasada)"
            : "";

      cells.push({
        isoDate,
        dayNumber: day,
        weekdaySundayZero,
        isPast,
        isClosed,
        isToday,
        isSelected,
        accessibleLabel: `${weekdayName} ${day} de ${monthNameLower} de ${viewedMonth.year}${stateSuffix}`
      });
    }

    return {
      leadingEmptyCells: mondayFirstOffset,
      dayCells: cells,
      hasClosedDaysInView: closedVisible
    };
  }, [
    closedDateSet,
    closedWeekdaySet,
    minDate,
    selectedDate,
    todayDate,
    viewedMonth.month,
    viewedMonth.year
  ]);

  const activeTabIso = useMemo(() => {
    const enabledCells = dayCells.filter(
      (cell) => !cell.isPast && !cell.isClosed
    );
    if (enabledCells.length === 0) {
      return null;
    }
    if (enabledCells.some((cell) => cell.isoDate === focusedIso)) {
      return focusedIso;
    }
    if (enabledCells.some((cell) => cell.isoDate === selectedDate)) {
      return selectedDate;
    }
    if (enabledCells.some((cell) => cell.isoDate === todayDate)) {
      return todayDate;
    }
    return enabledCells[0]?.isoDate ?? null;
  }, [dayCells, focusedIso, selectedDate, todayDate]);

  const minMonth: ParsedYearMonth = {
    year: minParts.year,
    month: minParts.month
  };
  const canGoPrevMonth = compareYearMonth(viewedMonth, minMonth) > 0;
  const monthTitle = `${MONTH_NAMES[viewedMonth.month - 1] ?? "Mes"} ${viewedMonth.year}`;

  const moveKeyboardFocusTo = (targetIso: string, stepDirection: 1 | -1) => {
    let candidate = targetIso < minDate ? minDate : targetIso;

    for (let attempt = 0; attempt < 35; attempt += 1) {
      if (!isDateDisabled(candidate)) {
        break;
      }
      const nextCandidate = addDaysToIsoDate(candidate, stepDirection);
      if (nextCandidate < minDate) {
        return;
      }
      candidate = nextCandidate;
    }

    if (isDateDisabled(candidate)) {
      return;
    }

    const parts = parseIsoDateParts(candidate);
    pendingFocusIsoRef.current = candidate;
    setFocusedIso(candidate);
    setViewedMonth((prev) =>
      prev.year === parts.year && prev.month === parts.month
        ? prev
        : { year: parts.year, month: parts.month }
    );
  };

  const handleDayKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    cell: CalendarDayCell
  ) => {
    const mondayFirstIndex = (cell.weekdaySundayZero + 6) % 7;

    switch (event.key) {
      case "ArrowRight": {
        event.preventDefault();
        moveKeyboardFocusTo(addDaysToIsoDate(cell.isoDate, 1), 1);
        break;
      }
      case "ArrowLeft": {
        event.preventDefault();
        if (cell.isoDate <= minDate) {
          return;
        }
        moveKeyboardFocusTo(addDaysToIsoDate(cell.isoDate, -1), -1);
        break;
      }
      case "ArrowDown": {
        event.preventDefault();
        moveKeyboardFocusTo(addDaysToIsoDate(cell.isoDate, 7), 1);
        break;
      }
      case "ArrowUp": {
        event.preventDefault();
        const prevWeek = addDaysToIsoDate(cell.isoDate, -7);
        moveKeyboardFocusTo(prevWeek < minDate ? minDate : prevWeek, 1);
        break;
      }
      case "Home": {
        event.preventDefault();
        const weekStart = addDaysToIsoDate(cell.isoDate, -mondayFirstIndex);
        moveKeyboardFocusTo(weekStart < minDate ? minDate : weekStart, 1);
        break;
      }
      case "End": {
        event.preventDefault();
        const weekEnd = addDaysToIsoDate(cell.isoDate, 6 - mondayFirstIndex);
        moveKeyboardFocusTo(weekEnd, -1);
        break;
      }
      case "PageDown": {
        event.preventDefault();
        const nextYm = shiftYearMonth(viewedMonth, 1);
        const clampedDay = Math.min(
          cell.dayNumber,
          getDaysInMonth(nextYm.year, nextYm.month)
        );
        moveKeyboardFocusTo(
          formatIsoDate(nextYm.year, nextYm.month, clampedDay),
          1
        );
        break;
      }
      case "PageUp": {
        event.preventDefault();
        if (!canGoPrevMonth) {
          return;
        }
        const prevYm = shiftYearMonth(viewedMonth, -1);
        const clampedDay = Math.min(
          cell.dayNumber,
          getDaysInMonth(prevYm.year, prevYm.month)
        );
        const target = formatIsoDate(prevYm.year, prevYm.month, clampedDay);
        moveKeyboardFocusTo(target < minDate ? minDate : target, 1);
        break;
      }
      default:
        break;
    }
  };

  const tomorrowDate = useMemo(
    () => addDaysToIsoDate(todayDate, 1),
    [todayDate]
  );

  return (
    <div className="rounded-2xl border border-subtle bg-canvas/65 p-3.5 sm:p-4">
      {/* Cabecera del mes y atajos rápidos */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Mes anterior"
            disabled={!canGoPrevMonth}
            onClick={() =>
              setViewedMonth((prev) => shiftYearMonth(prev, -1))
            }
            className="ui-press inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-strong bg-surface text-primary hover:border-accent hover:bg-accent-soft/55 disabled:cursor-not-allowed disabled:border-subtle disabled:bg-subtle disabled:text-muted disabled:opacity-55 sm:min-h-[44px] sm:min-w-[44px]"
          >
            <ChevronLeftIcon size={18} />
          </button>

          <p
            aria-live="polite"
            className="min-w-[9.5rem] px-1.5 text-center font-serif text-[1.35rem] leading-tight text-primary sm:min-w-[10.75rem] sm:text-[1.5rem]"
          >
            {monthTitle}
          </p>

          <button
            type="button"
            aria-label="Mes siguiente"
            onClick={() =>
              setViewedMonth((prev) => shiftYearMonth(prev, 1))
            }
            className="ui-press inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-strong bg-surface text-primary hover:border-accent hover:bg-accent-soft/55 sm:min-h-[44px] sm:min-w-[44px]"
          >
            <ChevronRightIcon size={18} />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {!isDateDisabled(todayDate) ? (
            <button
              type="button"
              aria-pressed={selectedDate === todayDate}
              onClick={() => onSelectDate(todayDate)}
              className={`ui-press inline-flex min-h-[40px] items-center justify-center rounded-xl border px-3 py-1.5 text-[0.8125rem] font-semibold sm:min-h-[42px] ${
                selectedDate === todayDate
                  ? "border-accent bg-accent text-accent-contrast"
                  : "border-strong bg-surface text-primary hover:border-accent hover:bg-accent-soft/55"
              }`}
            >
              Hoy
            </button>
          ) : null}

          {!isDateDisabled(tomorrowDate) ? (
            <button
              type="button"
              aria-pressed={selectedDate === tomorrowDate}
              onClick={() => onSelectDate(tomorrowDate)}
              className={`ui-press inline-flex min-h-[40px] items-center justify-center rounded-xl border px-3 py-1.5 text-[0.8125rem] font-semibold sm:min-h-[42px] ${
                selectedDate === tomorrowDate
                  ? "border-accent bg-accent text-accent-contrast"
                  : "border-strong bg-surface text-primary hover:border-accent hover:bg-accent-soft/55"
              }`}
            >
              Mañana
            </button>
          ) : null}
        </div>
      </div>

      {/* Encabezados de días de la semana */}
      <div
        aria-hidden="true"
        className="mt-3 grid grid-cols-7 gap-1 text-center text-[0.75rem] font-semibold tracking-wide text-muted sm:gap-1.5"
      >
        {WEEKDAY_HEADERS_MON_FIRST.map((day) => (
          <span key={day.short} className="py-1">
            {day.short}
          </span>
        ))}
      </div>

      {/* Cuadrícula mensual táctil */}
      <div
        ref={gridRef}
        role="group"
        aria-label={`Días de ${monthTitle}`}
        className="mt-1 grid grid-cols-7 gap-1 sm:gap-1.5"
      >
        {Array.from({ length: leadingEmptyCells }).map((_, index) => (
          <span key={`empty-${index}`} aria-hidden="true" />
        ))}

        {dayCells.map((cell) => {
          const isDisabled = cell.isPast || cell.isClosed;
          const tabIndex = isDisabled
            ? -1
            : cell.isoDate === activeTabIso
              ? 0
              : -1;

          let stateClasses =
            "border-subtle bg-surface text-primary hover:border-accent hover:bg-accent-soft/55";

          if (cell.isSelected) {
            stateClasses =
              "border-accent bg-accent font-bold text-accent-contrast ring-2 ring-accent/35";
          } else if (cell.isClosed) {
            stateClasses =
              "cursor-not-allowed border-dashed border-subtle bg-subtle/80 text-muted opacity-65";
          } else if (cell.isPast) {
            stateClasses =
              "cursor-not-allowed border-transparent bg-subtle/45 text-muted line-through decoration-border-strong/55 opacity-55";
          } else if (cell.isToday) {
            stateClasses =
              "border-accent bg-accent-soft/60 font-semibold text-primary hover:bg-accent-soft";
          }

          return (
            <button
              key={cell.isoDate}
              type="button"
              data-iso-date={cell.isoDate}
              tabIndex={tabIndex}
              disabled={isDisabled}
              aria-label={cell.accessibleLabel}
              aria-pressed={cell.isSelected}
              aria-current={cell.isToday ? "date" : undefined}
              onFocus={() => setFocusedIso(cell.isoDate)}
              onKeyDown={(event) => handleDayKeyDown(event, cell)}
              onClick={() => {
                if (!isDisabled) {
                  onSelectDate(cell.isoDate);
                }
              }}
              className={`ui-press relative flex min-h-[42px] w-full flex-col items-center justify-center rounded-xl border text-[0.9375rem] tabular-nums sm:min-h-[44px] ${stateClasses}`}
            >
              <span>{cell.dayNumber}</span>
              {cell.isToday ? (
                <span
                  aria-hidden="true"
                  className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                    cell.isSelected ? "bg-accent-contrast" : "bg-marker"
                  }`}
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Leyenda visual discreta */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-2.5 text-[0.75rem] text-muted">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-marker"
            />
            <span>Hoy</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-sm bg-accent"
            />
            <span>Seleccionado</span>
          </span>
          {hasClosedDaysInView ? (
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-sm border border-dashed border-strong bg-subtle"
              />
              <span>Cerrado</span>
            </span>
          ) : null}
        </div>
        <span className="hidden sm:inline">
          Usa las flechas del teclado para moverte por día
        </span>
      </div>
    </div>
  );
}
