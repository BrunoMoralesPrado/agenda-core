"use client";

import {
  adminScheduleBlockSchema,
  adminScheduleSchema,
  adminSchedulesResponseSchema,
  createScheduleBlockInputSchema,
  replaceWorkingSchedulesInputSchema,
  type AdminResource,
  type AdminSchedule,
  type AdminScheduleBlock
} from "@agenda-core/api";
import { isValidIsoDate, localDateTimeToUtc } from "@agenda-core/core";
import {
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent
} from "react";
import {
  formatBlockIntervalInTz,
  ORDERED_WEEKDAYS,
  parseApiErrorMessage
} from "./admin-format";
import {
  AlertCircleIcon,
  BanIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ClockIcon,
  PlusIcon,
  TrashIcon
} from "./admin-icons";
import { InlineHelpButton, type AdminHelpTopicId } from "./AdminHelpDialog";
import { ConfirmActionDialog } from "./ConfirmActionDialog";

export interface SchedulesPanelProps {
  readonly tenantSlug: string;
  readonly timezone: string;
  readonly todayIso: string;
  readonly resources: readonly AdminResource[];
  readonly schedules: readonly AdminSchedule[];
  readonly blocks: readonly AdminScheduleBlock[];
  readonly onSchedulesChange: (next: AdminSchedule[]) => void;
  readonly onBlocksChange: (next: AdminScheduleBlock[]) => void;
  readonly onOpenHelp?: (topic: AdminHelpTopicId) => void;
  readonly onAnnounce: (message: string) => void;
}

interface DayDraftRow {
  readonly dayOfWeek: number;
  readonly isActive: boolean;
  readonly startTime: string;
  readonly endTime: string;
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/u;

function buildWeeklyDraft(
  allSchedules: readonly AdminSchedule[],
  scope: string
): DayDraftRow[] {
  const targetResourceId = scope === "global" ? null : scope;
  const scopedRows = allSchedules.filter(
    (item) => item.resourceId === targetResourceId
  );

  const fallbackRows =
    scopedRows.length > 0
      ? scopedRows
      : allSchedules.filter((item) => item.resourceId === null);

  return ORDERED_WEEKDAYS.map(({ dayOfWeek }) => {
    const match = fallbackRows.find((row) => row.dayOfWeek === dayOfWeek);
    if (match) {
      return {
        dayOfWeek,
        isActive: match.isActive,
        startTime: match.startTime,
        endTime: match.endTime
      };
    }

    const defaultActive = dayOfWeek >= 1 && dayOfWeek <= 5;
    return {
      dayOfWeek,
      isActive: defaultActive,
      startTime: "09:00",
      endTime: "18:00"
    };
  });
}

function parseSavedSchedulesPayload(rawJson: unknown): AdminSchedule[] | null {
  const fullParsed = adminSchedulesResponseSchema.safeParse(rawJson);
  if (fullParsed.success) {
    return fullParsed.data.schedules;
  }

  const candidateArray = Array.isArray(rawJson)
    ? rawJson
    : rawJson && typeof rawJson === "object" && "schedules" in rawJson
      ? (rawJson as { schedules?: unknown }).schedules
      : null;

  if (!Array.isArray(candidateArray)) {
    return null;
  }

  const parsedItems: AdminSchedule[] = [];
  for (const item of candidateArray) {
    const parsed = adminScheduleSchema.safeParse(item);
    if (!parsed.success) {
      return null;
    }
    parsedItems.push(parsed.data);
  }
  return parsedItems;
}

function parseCreatedBlockPayload(
  rawJson: unknown
): AdminScheduleBlock | null {
  const direct = adminScheduleBlockSchema.safeParse(rawJson);
  if (direct.success) {
    return direct.data;
  }
  if (rawJson && typeof rawJson === "object" && "block" in rawJson) {
    const nested = adminScheduleBlockSchema.safeParse(
      (rawJson as { block?: unknown }).block
    );
    if (nested.success) {
      return nested.data;
    }
  }
  return null;
}

export function SchedulesPanel({
  tenantSlug,
  timezone,
  todayIso,
  resources,
  schedules,
  blocks,
  onSchedulesChange,
  onBlocksChange,
  onOpenHelp,
  onAnnounce
}: SchedulesPanelProps) {
  const [selectedScope, setSelectedScope] = useState<string>("global");
  const [dayRows, setDayRows] = useState<DayDraftRow[]>(() =>
    buildWeeklyDraft(schedules, "global")
  );
  const [dayErrors, setDayErrors] = useState<Record<number, string>>({});
  const [scheduleAlert, setScheduleAlert] = useState<string | null>(null);
  const [scheduleNotice, setScheduleNotice] = useState<string | null>(null);
  const [isSavingSchedules, setIsSavingSchedules] = useState<boolean>(false);

  // Schedule block creation state
  const [blockScope, setBlockScope] = useState<string>("global");
  const [blockStartDate, setBlockStartDate] = useState<string>(todayIso);
  const [blockStartTime, setBlockStartTime] = useState<string>("13:00");
  const [blockEndDate, setBlockEndDate] = useState<string>(todayIso);
  const [blockEndTime, setBlockEndTime] = useState<string>("15:00");
  const [blockReason, setBlockReason] = useState<string>("");
  const [blockTimeError, setBlockTimeError] = useState<string | null>(null);
  const [blockAlert, setBlockAlert] = useState<string | null>(null);
  const [blockNotice, setBlockNotice] = useState<string | null>(null);
  const [isCreatingBlock, setIsCreatingBlock] = useState<boolean>(false);

  const [blockPendingDelete, setBlockPendingDelete] =
    useState<AdminScheduleBlock | null>(null);
  const [isDeletingBlock, setIsDeletingBlock] = useState<boolean>(false);

  useEffect(() => {
    setDayRows(buildWeeklyDraft(schedules, selectedScope));
    setDayErrors({});
  }, [schedules, selectedScope]);

  const hasCustomResourceSchedule = useMemo(() => {
    if (selectedScope === "global") {
      return false;
    }
    return schedules.some((item) => item.resourceId === selectedScope);
  }, [schedules, selectedScope]);

  const resourceNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const resource of resources) {
      map.set(resource.id, resource.name);
    }
    return map;
  }, [resources]);

  const handleScopeChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextScope = event.target.value;
    setSelectedScope(nextScope);
    setScheduleAlert(null);
    setScheduleNotice(null);
  };

  const updateDayRow = (
    dayOfWeek: number,
    patch: Partial<Omit<DayDraftRow, "dayOfWeek">>
  ) => {
    setScheduleAlert(null);
    setScheduleNotice(null);
    setDayRows((prev) =>
      prev.map((row) => {
        if (row.dayOfWeek !== dayOfWeek) {
          return row;
        }
        const updated = { ...row, ...patch };
        if (
          !updated.isActive ||
          (TIME_PATTERN.test(updated.startTime) &&
            TIME_PATTERN.test(updated.endTime) &&
            updated.startTime < updated.endTime)
        ) {
          setDayErrors((errs) => {
            if (!errs[dayOfWeek]) {
              return errs;
            }
            const copy = { ...errs };
            delete copy[dayOfWeek];
            return copy;
          });
        }
        return updated;
      })
    );
  };

  const handleSaveSchedules = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setScheduleAlert(null);
    setScheduleNotice(null);

    const errors: Record<number, string> = {};
    for (const row of dayRows) {
      if (row.isActive) {
        if (
          !TIME_PATTERN.test(row.startTime) ||
          !TIME_PATTERN.test(row.endTime)
        ) {
          errors[row.dayOfWeek] = "Indica horas válidas en formato HH:mm.";
        } else if (row.startTime >= row.endTime) {
          errors[row.dayOfWeek] =
            "La hora de cierre debe ser posterior a la de apertura.";
        }
      }
    }

    setDayErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    const targetResourceId =
      selectedScope === "global" ? null : selectedScope;

    const normalizedItems = dayRows.map((row) => {
      const hasValidOrder =
        TIME_PATTERN.test(row.startTime) &&
        TIME_PATTERN.test(row.endTime) &&
        row.startTime < row.endTime;

      return {
        dayOfWeek: row.dayOfWeek,
        startTime: hasValidOrder ? row.startTime : "09:00",
        endTime: hasValidOrder ? row.endTime : "18:00",
        isActive: row.isActive
      };
    });

    const parsedBody = replaceWorkingSchedulesInputSchema.safeParse({
      resourceId: targetResourceId,
      items: normalizedItems
    });

    if (!parsedBody.success) {
      setScheduleAlert(
        parsedBody.error.issues[0]?.message ??
          "Revisa los horarios antes de guardar."
      );
      return;
    }

    setIsSavingSchedules(true);

    try {
      const response = await fetch(
        `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/schedules`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsedBody.data)
        }
      );

      const rawJson: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        setScheduleAlert(
          parseApiErrorMessage(
            rawJson,
            "No pudimos guardar los horarios de atención."
          )
        );
        return;
      }

      const savedForScope = parseSavedSchedulesPayload(rawJson);
      if (savedForScope) {
        const remaining = schedules.filter(
          (item) => item.resourceId !== targetResourceId
        );
        onSchedulesChange([...remaining, ...savedForScope]);
      }

      const scopeName =
        targetResourceId === null
          ? "todo el negocio"
          : (resourceNameById.get(targetResourceId) ?? "el recurso");
      const message = `Horarios de ${scopeName} guardados.`;
      setScheduleNotice(message);
      onAnnounce(message);
    } catch {
      setScheduleAlert(
        "No pudimos conectar con el servidor para guardar los horarios."
      );
    } finally {
      setIsSavingSchedules(false);
    }
  };

  const handleResetResourceToGlobal = async () => {
    if (selectedScope === "global") {
      return;
    }
    setIsSavingSchedules(true);
    setScheduleAlert(null);
    setScheduleNotice(null);

    try {
      const response = await fetch(
        `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/schedules`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            resourceId: selectedScope,
            items: []
          })
        }
      );

      const rawJson: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        setScheduleAlert(
          parseApiErrorMessage(
            rawJson,
            "No pudimos restablecer el horario general."
          )
        );
        return;
      }

      onSchedulesChange(
        schedules.filter((item) => item.resourceId !== selectedScope)
      );
      const message = `${resourceNameById.get(selectedScope) ?? "El recurso"} volvió a usar el horario general del negocio.`;
      setScheduleNotice(message);
      onAnnounce(message);
    } catch {
      setScheduleAlert(
        "No pudimos conectar con el servidor para actualizar el horario."
      );
    } finally {
      setIsSavingSchedules(false);
    }
  };

  const handleCreateBlock = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBlockAlert(null);
    setBlockNotice(null);
    setBlockTimeError(null);

    if (
      !isValidIsoDate(blockStartDate) ||
      !isValidIsoDate(blockEndDate) ||
      !TIME_PATTERN.test(blockStartTime) ||
      !TIME_PATTERN.test(blockEndTime)
    ) {
      setBlockTimeError("Selecciona fechas y horas válidas para el bloqueo.");
      return;
    }

    let startUtc: Date;
    let endUtc: Date;
    try {
      startUtc = localDateTimeToUtc(blockStartDate, blockStartTime, timezone);
      endUtc = localDateTimeToUtc(blockEndDate, blockEndTime, timezone);
    } catch {
      setBlockTimeError(
        "El horario elegido no es válido en la zona horaria del negocio."
      );
      return;
    }

    if (endUtc.getTime() <= startUtc.getTime()) {
      setBlockTimeError(
        "La fecha y hora de fin deben ser posteriores al inicio."
      );
      return;
    }

    const trimmedReason = blockReason.trim();
    const parsedInput = createScheduleBlockInputSchema.safeParse({
      resourceId: blockScope === "global" ? null : blockScope,
      startAt: startUtc.toISOString(),
      endAt: endUtc.toISOString(),
      reason: trimmedReason.length > 0 ? trimmedReason : null
    });

    if (!parsedInput.success) {
      setBlockAlert(
        parsedInput.error.issues[0]?.message ??
          "Revisa los datos del bloqueo antes de continuar."
      );
      return;
    }

    setIsCreatingBlock(true);

    try {
      const response = await fetch(
        `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/schedule-blocks`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsedInput.data)
        }
      );

      const rawJson: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        setBlockAlert(
          parseApiErrorMessage(rawJson, "No pudimos registrar el bloqueo.")
        );
        return;
      }

      const created = parseCreatedBlockPayload(rawJson);
      if (!created) {
        setBlockAlert("Recibimos una respuesta inesperada al crear el bloqueo.");
        return;
      }

      const nextBlocks = [...blocks, created].sort(
        (a, b) => Date.parse(a.startAt) - Date.parse(b.startAt)
      );
      onBlocksChange(nextBlocks);
      setBlockReason("");

      const message = "Bloqueo de horario registrado.";
      setBlockNotice(message);
      onAnnounce(message);
    } catch {
      setBlockAlert(
        "No pudimos conectar con el servidor para registrar el bloqueo."
      );
    } finally {
      setIsCreatingBlock(false);
    }
  };

  const handleConfirmDeleteBlock = async () => {
    if (!blockPendingDelete) {
      return;
    }

    const target = blockPendingDelete;
    setIsDeletingBlock(true);
    setBlockAlert(null);
    setBlockNotice(null);

    try {
      const response = await fetch(
        `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/schedule-blocks/${encodeURIComponent(target.id)}`,
        {
          method: "DELETE"
        }
      );

      const rawJson: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        setBlockAlert(
          parseApiErrorMessage(rawJson, "No pudimos eliminar ese bloqueo.")
        );
        setIsDeletingBlock(false);
        setBlockPendingDelete(null);
        return;
      }

      onBlocksChange(blocks.filter((item) => item.id !== target.id));
      const message = "Bloqueo eliminado; los horarios quedaron libres.";
      setBlockNotice(message);
      onAnnounce(message);
      setIsDeletingBlock(false);
      setBlockPendingDelete(null);
    } catch {
      setBlockAlert(
        "No pudimos conectar con el servidor para eliminar el bloqueo."
      );
      setIsDeletingBlock(false);
      setBlockPendingDelete(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Cabecera editorial de horarios */}
      <div className="relative overflow-hidden rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
        <svg
          width="24"
          height="34"
          viewBox="0 0 24 34"
          fill="none"
          aria-hidden="true"
          focusable="false"
          className="pointer-events-none absolute right-5 top-0 hidden sm:block"
        >
          <path d="M2 0H22V31L12 24.5L2 31V0Z" fill="var(--marker)" />
        </svg>

        <div className="flex flex-wrap items-start justify-between gap-3 sm:pr-8">
          <div>
            <h2 className="font-serif text-[1.625rem] leading-[1.15] text-primary sm:text-[1.875rem]">
              Horarios y días bloqueados
            </h2>
            <p className="mt-1.5 max-w-[62ch] text-[0.9375rem] leading-[1.55] text-muted">
              Elige los días y horas en que recibes citas cada semana y cierra
              fechas puntuales por vacaciones, días festivos o pausas.
            </p>
          </div>

          {onOpenHelp ? (
            <InlineHelpButton
              label="Cómo cambiar horarios y festivos paso a paso"
              onClick={() => onOpenHelp("schedules-holidays")}
            />
          ) : null}
        </div>
      </div>

      {/* Horario semanal */}
      <section
        aria-labelledby="schedules-weekly-heading"
        className="flex flex-col gap-4 rounded-2xl border border-subtle bg-surface p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <ClockIcon size={20} />
            </span>
            <div>
              <h3
                id="schedules-weekly-heading"
                className="text-[1.25rem] font-semibold leading-[1.3] text-primary"
              >
                Horario habitual de atención
              </h3>
              <p className="mt-0.5 max-w-[60ch] text-[0.9375rem] text-muted">
                Define qué días está abierto el negocio o personaliza el turno
                de un especialista específico.
              </p>
            </div>
          </div>

          <div className="w-full sm:w-72">
            <label
              htmlFor="schedule-scope-select"
              className="mb-1 block text-[0.875rem] font-medium text-primary"
            >
              Aplicar horario a
            </label>
            <div className="relative">
              <select
                id="schedule-scope-select"
                value={selectedScope}
                onChange={handleScopeChange}
                className="touch-target min-h-[48px] w-full appearance-none rounded-xl border border-strong bg-surface py-2.5 pl-3.5 pr-10 text-base text-primary"
              >
                <option value="global">Todo el negocio (general)</option>
                {resources.map((resource) => (
                  <option key={resource.id} value={resource.id}>
                    {resource.name}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted">
                <ChevronDownIcon size={17} />
              </span>
            </div>
          </div>
        </div>

        {selectedScope !== "global" ? (
          <p className="rounded-xl border border-subtle bg-subtle px-4 py-2.5 text-[0.875rem] text-muted">
            {hasCustomResourceSchedule
              ? "Este recurso usa un horario propio distinto al general."
              : "Actualmente hereda el horario general del negocio. Si guardas cambios aquí, tendrá su propio horario."}
          </p>
        ) : null}

        {scheduleAlert ? (
          <div
            role="alert"
            className="ui-reveal flex items-start gap-3 rounded-xl border border-state-conflict-border bg-state-conflict-bg px-4 py-3 text-[0.9375rem] text-state-conflict"
          >
            <AlertCircleIcon size={18} className="mt-0.5 shrink-0" />
            <span>{scheduleAlert}</span>
          </div>
        ) : null}

        {scheduleNotice ? (
          <div className="ui-reveal flex items-start gap-3 rounded-xl border border-state-success-border bg-state-success-bg px-4 py-3 text-[0.9375rem] text-state-success">
            <CheckCircleIcon size={18} className="mt-0.5 shrink-0" />
            <span>{scheduleNotice}</span>
          </div>
        ) : null}

        <form onSubmit={handleSaveSchedules} className="flex flex-col gap-3">
          <ul className="divide-y divide-border-subtle rounded-xl border border-subtle">
            {ORDERED_WEEKDAYS.map((weekday) => {
              const row = dayRows.find(
                (item) => item.dayOfWeek === weekday.dayOfWeek
              ) ?? {
                dayOfWeek: weekday.dayOfWeek,
                isActive: false,
                startTime: "09:00",
                endTime: "18:00"
              };
              const rowError = dayErrors[weekday.dayOfWeek];
              const checkboxId = `day-active-${weekday.dayOfWeek}`;
              const startId = `day-start-${weekday.dayOfWeek}`;
              const endId = `day-end-${weekday.dayOfWeek}`;

              return (
                <li
                  key={weekday.dayOfWeek}
                  className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <label
                    htmlFor={checkboxId}
                    className="touch-target inline-flex min-h-[48px] cursor-pointer items-center gap-3 pr-2"
                  >
                    <input
                      id={checkboxId}
                      type="checkbox"
                      checked={row.isActive}
                      disabled={isSavingSchedules}
                      onChange={(event) =>
                        updateDayRow(weekday.dayOfWeek, {
                          isActive: event.target.checked
                        })
                      }
                      className="h-5 w-5 rounded border-strong"
                    />
                    <span className="min-w-[6.5rem] text-base font-semibold text-primary">
                      {weekday.label}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[0.75rem] font-semibold ${
                        row.isActive
                          ? "border-state-success-border bg-state-success-bg text-state-success"
                          : "border-subtle bg-subtle text-muted"
                      }`}
                    >
                      {row.isActive ? "Abierto" : "Cerrado"}
                    </span>
                  </label>

                  <div className="flex flex-col items-start gap-1.5 sm:items-end">
                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor={startId} className="visually-hidden">
                        Hora de apertura {weekday.label}
                      </label>
                      <input
                        id={startId}
                        type="time"
                        disabled={!row.isActive || isSavingSchedules}
                        value={row.startTime}
                        aria-invalid={rowError ? "true" : "false"}
                        onChange={(event) =>
                          updateDayRow(weekday.dayOfWeek, {
                            startTime: event.target.value
                          })
                        }
                        className="touch-target tabular-nums min-h-[48px] rounded-xl border border-strong bg-surface px-3 py-2 text-base text-primary disabled:bg-subtle disabled:text-muted"
                      />
                      <span className="text-[0.875rem] text-muted">a</span>
                      <label htmlFor={endId} className="visually-hidden">
                        Hora de cierre {weekday.label}
                      </label>
                      <input
                        id={endId}
                        type="time"
                        disabled={!row.isActive || isSavingSchedules}
                        value={row.endTime}
                        aria-invalid={rowError ? "true" : "false"}
                        onChange={(event) =>
                          updateDayRow(weekday.dayOfWeek, {
                            endTime: event.target.value
                          })
                        }
                        className="touch-target tabular-nums min-h-[48px] rounded-xl border border-strong bg-surface px-3 py-2 text-base text-primary disabled:bg-subtle disabled:text-muted"
                      />
                    </div>
                    {rowError ? (
                      <p className="text-[0.8125rem] font-medium text-state-conflict">
                        {rowError}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={isSavingSchedules}
              className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-contrast hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSavingSchedules ? "Guardando..." : "Guardar horarios"}
            </button>

            {selectedScope !== "global" && hasCustomResourceSchedule ? (
              <button
                type="button"
                disabled={isSavingSchedules}
                onClick={() => void handleResetResourceToGlobal()}
                className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center rounded-xl border border-strong bg-surface px-4 py-2.5 text-[0.9375rem] font-medium text-primary hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
              >
                Usar horario general del negocio
              </button>
            ) : null}
          </div>
        </form>
      </section>

      {/* Bloqueos de agenda */}
      <section
        aria-labelledby="schedules-blocks-heading"
        className="flex flex-col gap-4 rounded-2xl border border-subtle bg-surface p-5"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <BanIcon size={20} />
          </span>
          <div>
            <h3
              id="schedules-blocks-heading"
              className="text-[1.25rem] font-semibold leading-[1.3] text-primary"
            >
              Bloqueos y ausencias programadas
            </h3>
            <p className="mt-0.5 max-w-[60ch] text-[0.9375rem] text-muted">
              Cierra temporalmente horas o días completos por vacaciones, días
              festivos o mantenimiento. Los horarios se interpretan en{" "}
              <span className="font-medium text-primary">{timezone}</span>.
            </p>
          </div>
        </div>

        {blockAlert ? (
          <div
            role="alert"
            className="ui-reveal flex items-start gap-3 rounded-xl border border-state-conflict-border bg-state-conflict-bg px-4 py-3 text-[0.9375rem] text-state-conflict"
          >
            <AlertCircleIcon size={18} className="mt-0.5 shrink-0" />
            <span>{blockAlert}</span>
          </div>
        ) : null}

        {blockNotice ? (
          <div className="ui-reveal flex items-start gap-3 rounded-xl border border-state-success-border bg-state-success-bg px-4 py-3 text-[0.9375rem] text-state-success">
            <CheckCircleIcon size={18} className="mt-0.5 shrink-0" />
            <span>{blockNotice}</span>
          </div>
        ) : null}

        <form
          onSubmit={handleCreateBlock}
          noValidate
          className="flex flex-col gap-3.5 rounded-xl border border-subtle bg-subtle/65 p-4"
        >
          <p className="text-[0.9375rem] font-semibold text-primary">
            Registrar nuevo bloqueo
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="block-scope-select"
                className="text-[0.875rem] font-medium text-primary"
              >
                Alcance del bloqueo
              </label>
              <div className="relative">
                <select
                  id="block-scope-select"
                  disabled={isCreatingBlock}
                  value={blockScope}
                  onChange={(event) => setBlockScope(event.target.value)}
                  className="touch-target min-h-[48px] w-full appearance-none rounded-xl border border-strong bg-surface py-2.5 pl-3.5 pr-10 text-base text-primary"
                >
                  <option value="global">Todo el negocio</option>
                  {resources.map((resource) => (
                    <option key={resource.id} value={resource.id}>
                      {resource.name}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted">
                  <ChevronDownIcon size={17} />
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="block-reason-input"
                className="text-[0.875rem] font-medium text-primary"
              >
                Motivo (opcional)
              </label>
              <input
                id="block-reason-input"
                type="text"
                maxLength={160}
                disabled={isCreatingBlock}
                value={blockReason}
                placeholder="Ej. Día festivo o mantenimiento"
                onChange={(event) => setBlockReason(event.target.value)}
                className="touch-target min-h-[48px] w-full rounded-xl border border-strong bg-surface px-3.5 py-2.5 text-base text-primary"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="block-start-date"
                className="text-[0.875rem] font-medium text-primary"
              >
                Fecha de inicio
              </label>
              <input
                id="block-start-date"
                type="date"
                required
                disabled={isCreatingBlock}
                value={blockStartDate}
                aria-invalid={blockTimeError ? "true" : "false"}
                onChange={(event) => {
                  const val = event.target.value;
                  setBlockStartDate(val);
                  if (blockEndDate < val) {
                    setBlockEndDate(val);
                  }
                  setBlockTimeError(null);
                }}
                className="touch-target tabular-nums min-h-[48px] w-full rounded-xl border border-strong bg-surface px-3 py-2.5 text-base text-primary"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="block-start-time"
                className="text-[0.875rem] font-medium text-primary"
              >
                Hora de inicio
              </label>
              <input
                id="block-start-time"
                type="time"
                required
                disabled={isCreatingBlock}
                value={blockStartTime}
                aria-invalid={blockTimeError ? "true" : "false"}
                onChange={(event) => {
                  setBlockStartTime(event.target.value);
                  setBlockTimeError(null);
                }}
                className="touch-target tabular-nums min-h-[48px] w-full rounded-xl border border-strong bg-surface px-3 py-2.5 text-base text-primary"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="block-end-date"
                className="text-[0.875rem] font-medium text-primary"
              >
                Fecha de fin
              </label>
              <input
                id="block-end-date"
                type="date"
                required
                disabled={isCreatingBlock}
                value={blockEndDate}
                aria-invalid={blockTimeError ? "true" : "false"}
                onChange={(event) => {
                  setBlockEndDate(event.target.value);
                  setBlockTimeError(null);
                }}
                className="touch-target tabular-nums min-h-[48px] w-full rounded-xl border border-strong bg-surface px-3 py-2.5 text-base text-primary"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="block-end-time"
                className="text-[0.875rem] font-medium text-primary"
              >
                Hora de fin
              </label>
              <input
                id="block-end-time"
                type="time"
                required
                disabled={isCreatingBlock}
                value={blockEndTime}
                aria-invalid={blockTimeError ? "true" : "false"}
                onChange={(event) => {
                  setBlockEndTime(event.target.value);
                  setBlockTimeError(null);
                }}
                className="touch-target tabular-nums min-h-[48px] w-full rounded-xl border border-strong bg-surface px-3 py-2.5 text-base text-primary"
              />
            </div>
          </div>

          {blockTimeError ? (
            <p className="text-[0.875rem] font-medium text-state-conflict">
              {blockTimeError}
            </p>
          ) : null}

          <div>
            <button
              type="submit"
              disabled={isCreatingBlock}
              className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-[0.9375rem] font-semibold text-accent-contrast hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              <PlusIcon size={17} />
              <span>
                {isCreatingBlock ? "Registrando..." : "Registrar bloqueo"}
              </span>
            </button>
          </div>
        </form>

        <div className="flex flex-col gap-2.5">
          <h4 className="text-[1rem] font-semibold text-primary">
            Bloqueos programados ({blocks.length})
          </h4>

          {blocks.length === 0 ? (
            <p className="rounded-xl border border-subtle bg-subtle px-4 py-6 text-center text-[0.9375rem] text-muted">
              No hay bloqueos programados próximamente.
            </p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {blocks.map((block) => {
                const interval = formatBlockIntervalInTz(
                  block.startAt,
                  block.endAt,
                  timezone
                );
                const scopeLabel =
                  block.resourceId === null
                    ? "Todo el negocio"
                    : (resourceNameById.get(block.resourceId) ??
                      "Recurso específico");

                return (
                  <li
                    key={block.id}
                    className="flex flex-col gap-3 rounded-xl border border-subtle bg-surface p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tabular-nums font-semibold text-primary">
                          {interval.dateSummary} · {interval.timeSummary}
                        </span>
                        <span className="inline-flex rounded-full border border-subtle bg-subtle px-2.5 py-0.5 text-[0.75rem] font-semibold text-primary">
                          {scopeLabel}
                        </span>
                      </div>
                      {block.reason ? (
                        <p className="mt-1 text-[0.875rem] text-muted">
                          {block.reason}
                        </p>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      onClick={() => setBlockPendingDelete(block)}
                      className="ui-press touch-target inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-state-conflict-border bg-state-conflict-bg px-3.5 py-2 text-[0.875rem] font-semibold text-state-conflict hover:opacity-90"
                    >
                      <TrashIcon size={16} />
                      <span>Eliminar</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <ConfirmActionDialog
        open={blockPendingDelete !== null}
        title="¿Eliminar este bloqueo de horario?"
        description={
          blockPendingDelete
            ? (() => {
                const info = formatBlockIntervalInTz(
                  blockPendingDelete.startAt,
                  blockPendingDelete.endAt,
                  timezone
                );
                return `El periodo bloqueado (${info.dateSummary}, ${info.timeSummary}) volverá a mostrarse disponible según tu horario habitual.`;
              })()
            : ""
        }
        confirmLabel="Eliminar bloqueo"
        cancelLabel="Conservar bloqueo"
        tone="danger"
        isPending={isDeletingBlock}
        onConfirm={() => void handleConfirmDeleteBlock()}
        onCancel={() => {
          if (!isDeletingBlock) {
            setBlockPendingDelete(null);
          }
        }}
      />
    </div>
  );
}
