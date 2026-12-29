"use client";

import {
  adminBookingsResponseSchema,
  availabilityEventSchema,
  bookingResponseSchema,
  type AdminBookingItem,
  type AdminResource
} from "@agenda-core/api";
import { isValidIsoDate, type BookingStatus } from "@agenda-core/core";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent
} from "react";
import {
  addDaysToIsoDate,
  formatBookingStatusLabel,
  formatRangeHeading,
  formatShortDateLabel,
  getBookingStatusBadgeClass,
  getWeekBoundsFromDate,
  parseApiErrorMessage
} from "./admin-format";
import {
  AlertCircleIcon,
  BanIcon,
  CalendarIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  RefreshIcon
} from "./admin-icons";
import { ConfirmActionDialog } from "./ConfirmActionDialog";

export interface AgendaPanelProps {
  readonly tenantSlug: string;
  readonly timezone: string;
  readonly todayIso: string;
  readonly initialFrom: string;
  readonly initialTo: string;
  readonly initialBookings: readonly AdminBookingItem[];
  readonly resources: readonly AdminResource[];
  readonly onAnnounce: (message: string) => void;
}

type AgendaViewMode = "day" | "week";
type SseStatus = "connecting" | "connected" | "reconnecting";

const STATUS_FILTER_OPTIONS: ReadonlyArray<{
  readonly value: "all" | BookingStatus;
  readonly label: string;
}> = [
  { value: "all", label: "Todos los estados" },
  { value: "pending", label: "Pendientes" },
  { value: "confirmed", label: "Confirmadas" },
  { value: "cancelled", label: "Canceladas" },
  { value: "expired", label: "Vencidas" }
];

function extractUpdatedBookingStatus(
  rawJson: unknown,
  fallbackStatus: BookingStatus
): BookingStatus {
  const direct = bookingResponseSchema.safeParse(rawJson);
  if (direct.success) {
    return direct.data.status;
  }
  if (rawJson && typeof rawJson === "object" && "booking" in rawJson) {
    const nested = bookingResponseSchema.safeParse(
      (rawJson as { booking?: unknown }).booking
    );
    if (nested.success) {
      return nested.data.status;
    }
  }
  return fallbackStatus;
}

export function AgendaPanel({
  tenantSlug,
  timezone,
  todayIso,
  initialFrom,
  initialTo,
  initialBookings,
  resources,
  onAnnounce
}: AgendaPanelProps) {
  const [viewMode, setViewMode] = useState<AgendaViewMode>("week");
  const [anchorDate, setAnchorDate] = useState<string>(todayIso);
  const [rangeFrom, setRangeFrom] = useState<string>(initialFrom);
  const [rangeTo, setRangeTo] = useState<string>(initialTo);

  const [statusFilter, setStatusFilter] = useState<"all" | BookingStatus>(
    "all"
  );
  const [resourceFilter, setResourceFilter] = useState<string>("all");

  const [bookings, setBookings] = useState<AdminBookingItem[]>(() => [
    ...initialBookings
  ]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const [confirmingBookingId, setConfirmingBookingId] = useState<string | null>(
    null
  );
  const [bookingPendingCancel, setBookingPendingCancel] =
    useState<AdminBookingItem | null>(null);
  const [isCancelling, setIsCancelling] = useState<boolean>(false);

  const [sseStatus, setSseStatus] = useState<SseStatus>("connecting");

  const abortRef = useRef<AbortController | null>(null);
  const queryStateRef = useRef({
    from: initialFrom,
    to: initialTo,
    status: "all" as "all" | BookingStatus,
    resourceId: "all"
  });

  useEffect(() => {
    queryStateRef.current = {
      from: rangeFrom,
      to: rangeTo,
      status: statusFilter,
      resourceId: resourceFilter
    };
  }, [rangeFrom, rangeTo, statusFilter, resourceFilter]);

  const fetchBookings = useCallback(
    async (options: {
      readonly from: string;
      readonly to: string;
      readonly status: "all" | BookingStatus;
      readonly resourceId: string;
      readonly silent?: boolean;
      readonly announceSummary?: boolean;
    }) => {
      const {
        from,
        to,
        status,
        resourceId,
        silent = false,
        announceSummary = false
      } = options;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (!silent) {
        setIsLoading(true);
        setLoadError(null);
      }

      try {
        const search = new URLSearchParams({ from, to });
        if (status !== "all") {
          search.set("status", status);
        }
        if (resourceId !== "all") {
          search.set("resourceId", resourceId);
        }

        const response = await fetch(
          `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/bookings?${search.toString()}`,
          {
            method: "GET",
            cache: "no-store",
            signal: controller.signal
          }
        );

        if (
          controller.signal.aborted ||
          abortRef.current !== controller
        ) {
          return;
        }

        const rawJson: unknown = await response.json().catch(() => null);

        if (!response.ok) {
          if (!silent) {
            setLoadError(
              parseApiErrorMessage(
                rawJson,
                "No pudimos cargar las reservas de este periodo."
              )
            );
          }
          return;
        }

        const parsed = adminBookingsResponseSchema.safeParse(rawJson);
        if (!parsed.success) {
          if (!silent) {
            setLoadError(
              "Recibimos un formato inesperado al consultar la agenda."
            );
          }
          return;
        }

        setBookings(parsed.data.bookings);
        setLoadError(null);

        if (announceSummary) {
          const total = parsed.data.bookings.length;
          const label = formatRangeHeading(from, to, timezone);
          onAnnounce(
            total === 0
              ? `Sin reservas registradas para ${label}.`
              : `${total} ${total === 1 ? "reserva cargada" : "reservas cargadas"} para ${label}.`
          );
        }
      } catch (error: unknown) {
        if (
          controller.signal.aborted ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          return;
        }
        if (!silent && abortRef.current === controller) {
          setLoadError(
            "No pudimos conectar para actualizar la agenda. Revisa tu conexión."
          );
        }
      } finally {
        if (abortRef.current === controller) {
          setIsLoading(false);
        }
      }
    },
    [onAnnounce, tenantSlug, timezone]
  );

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (typeof EventSource === "undefined") {
      return;
    }

    setSseStatus("connecting");
    const streamUrl = `/api/tenants/${encodeURIComponent(tenantSlug)}/availability/stream`;
    const source = new EventSource(streamUrl);

    const handleOpen = () => {
      setSseStatus("connected");
    };

    const handleError = () => {
      setSseStatus("reconnecting");
    };

    const handleAvailability = (rawEvent: Event) => {
      if (
        !(rawEvent instanceof MessageEvent) ||
        typeof rawEvent.data !== "string"
      ) {
        return;
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawEvent.data);
      } catch {
        return;
      }

      const parsedEvent = availabilityEventSchema.safeParse(parsedJson);
      if (!parsedEvent.success) {
        return;
      }

      const currentQuery = queryStateRef.current;
      void fetchBookings({
        from: currentQuery.from,
        to: currentQuery.to,
        status: currentQuery.status,
        resourceId: currentQuery.resourceId,
        silent: true
      });

      const eventType = parsedEvent.data.type;
      if (eventType === "slot_occupied") {
        onAnnounce("Nueva reserva recibida en tiempo real.");
      } else if (eventType === "slot_released") {
        onAnnounce("Un horario quedó libre en la agenda.");
      } else if (eventType === "booking_confirmed") {
        onAnnounce("Una reserva cambió a estado confirmado.");
      }
    };

    source.addEventListener("open", handleOpen);
    source.addEventListener("error", handleError);
    source.addEventListener("availability", handleAvailability);

    return () => {
      source.removeEventListener("open", handleOpen);
      source.removeEventListener("error", handleError);
      source.removeEventListener("availability", handleAvailability);
      source.close();
    };
  }, [fetchBookings, onAnnounce, tenantSlug]);

  const applyDateAndMode = (
    nextAnchor: string,
    nextMode: AgendaViewMode,
    nextStatus = statusFilter,
    nextResource = resourceFilter
  ) => {
    const bounds =
      nextMode === "day"
        ? { from: nextAnchor, to: nextAnchor }
        : (() => {
            const week = getWeekBoundsFromDate(nextAnchor, timezone);
            return { from: week.monday, to: week.sunday };
          })();

    setAnchorDate(nextAnchor);
    setViewMode(nextMode);
    setRangeFrom(bounds.from);
    setRangeTo(bounds.to);
    setActionError(null);

    void fetchBookings({
      from: bounds.from,
      to: bounds.to,
      status: nextStatus,
      resourceId: nextResource,
      announceSummary: true
    });
  };

  const handleStepDate = (direction: -1 | 1) => {
    const stepDays = viewMode === "day" ? direction : direction * 7;
    const nextDate = addDaysToIsoDate(anchorDate, stepDays);
    applyDateAndMode(nextDate, viewMode);
  };

  const handleDateInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    if (!isValidIsoDate(value)) {
      return;
    }
    applyDateAndMode(value, viewMode);
  };

  const handleStatusFilterChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextStatus = event.target.value as "all" | BookingStatus;
    setStatusFilter(nextStatus);
    setActionError(null);
    void fetchBookings({
      from: rangeFrom,
      to: rangeTo,
      status: nextStatus,
      resourceId: resourceFilter,
      announceSummary: true
    });
  };

  const handleResourceFilterChange = (
    event: ChangeEvent<HTMLSelectElement>
  ) => {
    const nextResource = event.target.value;
    setResourceFilter(nextResource);
    setActionError(null);
    void fetchBookings({
      from: rangeFrom,
      to: rangeTo,
      status: statusFilter,
      resourceId: nextResource,
      announceSummary: true
    });
  };

  const handleClearFilters = () => {
    setStatusFilter("all");
    setResourceFilter("all");
    void fetchBookings({
      from: rangeFrom,
      to: rangeTo,
      status: "all",
      resourceId: "all",
      announceSummary: true
    });
  };

  const handleConfirmBooking = async (booking: AdminBookingItem) => {
    setConfirmingBookingId(booking.id);
    setActionError(null);
    setActionNotice(null);

    try {
      const response = await fetch(
        `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/bookings/${encodeURIComponent(booking.id)}/confirm`,
        {
          method: "POST"
        }
      );

      const rawJson: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        setActionError(
          parseApiErrorMessage(
            rawJson,
            "No pudimos confirmar esta reserva. Verifica que siga vigente."
          )
        );
        return;
      }

      const nextStatus = extractUpdatedBookingStatus(rawJson, "confirmed");
      setBookings((prev) =>
        prev.map((item) =>
          item.id === booking.id ? { ...item, status: nextStatus } : item
        )
      );

      const successText = `Reserva de ${booking.customerName} (${booking.localStart}) confirmada.`;
      setActionNotice(successText);
      onAnnounce(successText);

      if (statusFilter !== "all" && statusFilter !== nextStatus) {
        void fetchBookings({
          from: rangeFrom,
          to: rangeTo,
          status: statusFilter,
          resourceId: resourceFilter,
          silent: true
        });
      }
    } catch {
      setActionError(
        "No pudimos conectar con el servidor para confirmar la reserva."
      );
    } finally {
      setConfirmingBookingId(null);
    }
  };

  const handleExecuteCancelBooking = async () => {
    if (!bookingPendingCancel) {
      return;
    }

    const target = bookingPendingCancel;
    setIsCancelling(true);
    setActionError(null);
    setActionNotice(null);

    try {
      const response = await fetch(
        `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/bookings/${encodeURIComponent(target.id)}/cancel`,
        {
          method: "POST"
        }
      );

      const rawJson: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        setActionError(
          parseApiErrorMessage(
            rawJson,
            "No pudimos cancelar esta reserva en este momento."
          )
        );
        setIsCancelling(false);
        setBookingPendingCancel(null);
        return;
      }

      const nextStatus = extractUpdatedBookingStatus(rawJson, "cancelled");
      setBookings((prev) =>
        prev.map((item) =>
          item.id === target.id ? { ...item, status: nextStatus } : item
        )
      );

      const cancelText = `Reserva de ${target.customerName} (${target.localStart}) cancelada y horario liberado.`;
      setActionNotice(cancelText);
      onAnnounce(cancelText);
      setIsCancelling(false);
      setBookingPendingCancel(null);

      if (statusFilter !== "all" && statusFilter !== nextStatus) {
        void fetchBookings({
          from: rangeFrom,
          to: rangeTo,
          status: statusFilter,
          resourceId: resourceFilter,
          silent: true
        });
      }
    } catch {
      setActionError(
        "No pudimos conectar con el servidor para cancelar la reserva."
      );
      setIsCancelling(false);
      setBookingPendingCancel(null);
    }
  };

  const rangeLabel = useMemo(
    () => formatRangeHeading(rangeFrom, rangeTo, timezone),
    [rangeFrom, rangeTo, timezone]
  );

  const hasActiveFilters = statusFilter !== "all" || resourceFilter !== "all";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[1.375rem] font-semibold leading-[1.3] tracking-[-0.015em] text-primary">
              {rangeLabel}
            </h2>
            <p className="mt-0.5 text-[0.9375rem] text-muted tabular-nums">
              {bookings.length}{" "}
              {bookings.length === 1
                ? "cita en pantalla"
                : "citas en pantalla"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[0.8125rem] font-medium ${
                sseStatus === "connected"
                  ? "border-state-success-border bg-state-success-bg text-state-success"
                  : "border-subtle bg-subtle text-muted"
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${
                  sseStatus === "connected"
                    ? "live-dot-pulse bg-success"
                    : "bg-muted"
                }`}
              />
              <span>
                {sseStatus === "connected"
                  ? "Actualización en vivo"
                  : sseStatus === "reconnecting"
                    ? "Reconectando..."
                    : "Conectando..."}
              </span>
            </span>

            <button
              type="button"
              disabled={isLoading}
              onClick={() =>
                void fetchBookings({
                  from: rangeFrom,
                  to: rangeTo,
                  status: statusFilter,
                  resourceId: resourceFilter,
                  announceSummary: true
                })
              }
              className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-strong bg-surface px-3.5 py-2 text-[0.9375rem] font-medium text-primary hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshIcon size={17} />
              <span>Actualizar</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Modo de vista de agenda"
              className="inline-flex rounded-xl border border-strong bg-subtle p-1"
            >
              <button
                type="button"
                aria-pressed={viewMode === "day"}
                onClick={() => applyDateAndMode(anchorDate, "day")}
                className={`ui-press touch-target min-h-[44px] rounded-lg px-3.5 py-1.5 text-[0.9375rem] font-semibold ${
                  viewMode === "day"
                    ? "bg-accent text-accent-contrast"
                    : "text-primary hover:bg-surface"
                }`}
              >
                Día
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "week"}
                onClick={() => applyDateAndMode(anchorDate, "week")}
                className={`ui-press touch-target min-h-[44px] rounded-lg px-3.5 py-1.5 text-[0.9375rem] font-semibold ${
                  viewMode === "week"
                    ? "bg-accent text-accent-contrast"
                    : "text-primary hover:bg-surface"
                }`}
              >
                Semana
              </button>
            </div>

            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleStepDate(-1)}
                aria-label={
                  viewMode === "day" ? "Día anterior" : "Semana anterior"
                }
                className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center gap-1 rounded-xl border border-strong bg-surface px-3 py-2 text-[0.9375rem] font-medium text-primary hover:bg-subtle"
              >
                <ChevronLeftIcon size={18} />
                <span className="hidden sm:inline">Anterior</span>
              </button>
              <button
                type="button"
                onClick={() => applyDateAndMode(todayIso, viewMode)}
                className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center rounded-xl border border-strong bg-surface px-3.5 py-2 text-[0.9375rem] font-semibold text-primary hover:bg-subtle"
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => handleStepDate(1)}
                aria-label={
                  viewMode === "day" ? "Día siguiente" : "Semana siguiente"
                }
                className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center gap-1 rounded-xl border border-strong bg-surface px-3 py-2 text-[0.9375rem] font-medium text-primary hover:bg-subtle"
              >
                <span className="hidden sm:inline">Siguiente</span>
                <ChevronRightIcon size={18} />
              </button>
            </div>

            <div>
              <label htmlFor="agenda-date-picker" className="visually-hidden">
                Elegir fecha de referencia
              </label>
              <input
                id="agenda-date-picker"
                type="date"
                value={anchorDate}
                onChange={handleDateInputChange}
                className="touch-target tabular-nums min-h-[48px] rounded-xl border border-strong bg-surface px-3 py-2 text-base text-primary"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="relative">
              <label htmlFor="agenda-status-filter" className="visually-hidden">
                Filtrar por estado
              </label>
              <select
                id="agenda-status-filter"
                value={statusFilter}
                onChange={handleStatusFilterChange}
                className="touch-target min-h-[48px] w-full appearance-none rounded-xl border border-strong bg-surface py-2 pl-3.5 pr-9 text-base text-primary"
              >
                {STATUS_FILTER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted">
                <ChevronDownIcon size={17} />
              </span>
            </div>

            <div className="relative">
              <label
                htmlFor="agenda-resource-filter"
                className="visually-hidden"
              >
                Filtrar por especialista o espacio
              </label>
              <select
                id="agenda-resource-filter"
                value={resourceFilter}
                onChange={handleResourceFilterChange}
                className="touch-target min-h-[48px] w-full appearance-none rounded-xl border border-strong bg-surface py-2 pl-3.5 pr-9 text-base text-primary"
              >
                <option value="all">Todos los especialistas y espacios</option>
                {resources.map((resource) => (
                  <option key={resource.id} value={resource.id}>
                    {resource.name}
                    {resource.isActive ? "" : " (inactivo)"}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted">
                <ChevronDownIcon size={17} />
              </span>
            </div>
          </div>
        </div>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="ui-reveal flex items-start gap-3 rounded-xl border border-state-conflict-border bg-state-conflict-bg px-4 py-3.5 text-[0.9375rem] text-state-conflict"
        >
          <AlertCircleIcon size={18} className="mt-0.5 shrink-0" />
          <span>{actionError}</span>
        </div>
      ) : null}

      {actionNotice ? (
        <div className="ui-reveal flex items-start gap-3 rounded-xl border border-state-success-border bg-state-success-bg px-4 py-3.5 text-[0.9375rem] text-state-success">
          <CheckCircleIcon size={18} className="mt-0.5 shrink-0" />
          <span>{actionNotice}</span>
        </div>
      ) : null}

      {loadError ? (
        <div
          role="alert"
          className="ui-reveal flex flex-col gap-3 rounded-2xl border border-state-conflict-border bg-state-conflict-bg p-4 text-state-conflict sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertCircleIcon size={18} className="mt-0.5 shrink-0" />
            <span className="text-[0.9375rem]">{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() =>
              void fetchBookings({
                from: rangeFrom,
                to: rangeTo,
                status: statusFilter,
                resourceId: resourceFilter
              })
            }
            className="ui-press touch-target inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-xl border border-state-conflict-border bg-surface px-4 py-2 text-[0.9375rem] font-semibold text-state-conflict hover:bg-subtle"
          >
            Reintentar
          </button>
        </div>
      ) : null}

      <div aria-busy={isLoading ? "true" : "false"}>
        {isLoading && bookings.length === 0 ? (
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map((index) => (
              <div
                key={index}
                className="skeleton-pulse h-24 w-full rounded-2xl border border-subtle"
              />
            ))}
          </div>
        ) : bookings.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-subtle bg-surface px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-subtle text-accent">
              <CalendarIcon size={22} />
            </span>
            <h3 className="mt-4 text-[1.125rem] font-semibold text-primary">
              No hay citas registradas en este periodo
            </h3>
            <p className="mt-1.5 max-w-[48ch] text-[0.9375rem] leading-[1.5] text-muted">
              {hasActiveFilters
                ? "Ninguna cita coincide con los filtros actuales. Puedes limpiar los filtros o cambiar de fecha."
                : "Cuando un cliente aparte un horario en la página pública, aparecerá aquí al instante."}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleClearFilters}
                className="ui-press touch-target mt-4 inline-flex min-h-[48px] items-center justify-center rounded-xl border border-strong bg-surface px-4 py-2.5 text-[0.9375rem] font-semibold text-primary hover:bg-subtle"
              >
                Quitar filtros
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <ul
              aria-label="Reservas del periodo"
              className="flex flex-col gap-3 md:hidden"
            >
              {bookings.map((booking) => {
                const canConfirm = booking.status === "pending";
                const canCancel =
                  booking.status === "pending" ||
                  booking.status === "confirmed";
                const isConfirmingThis = confirmingBookingId === booking.id;

                return (
                  <li
                    key={booking.id}
                    className="flex flex-col gap-3.5 rounded-2xl border border-subtle bg-surface p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="tabular-nums text-[0.875rem] font-medium text-muted">
                          {formatShortDateLabel(booking.localDate, timezone)}
                        </p>
                        <p className="tabular-nums mt-0.5 flex items-center gap-1.5 text-[1.125rem] font-semibold text-primary">
                          <ClockIcon size={16} className="text-accent" />
                          <span>
                            {booking.localStart} – {booking.localEnd}
                          </span>
                        </p>
                      </div>
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-1 text-[0.8125rem] font-semibold ${getBookingStatusBadgeClass(booking.status)}`}
                      >
                        {formatBookingStatusLabel(booking.status)}
                      </span>
                    </div>

                    <div className="border-t border-subtle pt-3 text-[0.9375rem]">
                      <p className="font-semibold text-primary">
                        {booking.customerName}
                      </p>
                      <p className="tabular-nums text-muted">
                        {booking.customerPhone}
                      </p>
                      <p className="mt-1.5 font-medium text-primary">
                        {booking.serviceName}{" "}
                        <span className="tabular-nums font-normal text-muted">
                          ({booking.serviceDurationMinutes} min)
                        </span>
                      </p>
                      <p className="text-muted">{booking.resourceName}</p>
                      {booking.generalNote ? (
                        <p className="mt-2 rounded-xl bg-subtle px-3 py-2 text-[0.875rem] text-muted">
                          Motivo: {booking.generalNote}
                        </p>
                      ) : null}
                    </div>

                    {canConfirm || canCancel ? (
                      <div className="flex flex-wrap gap-2 border-t border-subtle pt-3">
                        {canConfirm ? (
                          <button
                            type="button"
                            disabled={isConfirmingThis}
                            onClick={() => void handleConfirmBooking(booking)}
                            className="ui-press touch-target inline-flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-3.5 py-2.5 text-[0.9375rem] font-semibold text-accent-contrast hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            <CheckCircleIcon size={17} />
                            <span>
                              {isConfirmingThis
                                ? "Confirmando..."
                                : "Confirmar"}
                            </span>
                          </button>
                        ) : null}

                        {canCancel ? (
                          <button
                            type="button"
                            disabled={isConfirmingThis}
                            onClick={() => setBookingPendingCancel(booking)}
                            className="ui-press touch-target inline-flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-state-conflict-border bg-state-conflict-bg px-3.5 py-2.5 text-[0.9375rem] font-semibold text-state-conflict hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            <BanIcon size={17} />
                            <span>Cancelar</span>
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>

            <div
              tabIndex={0}
              role="region"
              aria-label="Tabla de reservas del periodo"
              className="hidden overflow-x-auto rounded-2xl border border-subtle bg-surface md:block"
            >
              <table className="w-full border-separate border-spacing-0 text-left text-[0.9375rem]">
                <thead className="sticky top-0 z-10 bg-subtle text-[0.8125rem] font-semibold text-muted">
                  <tr>
                    <th
                      scope="col"
                      className="border-b border-subtle px-4 py-3.5"
                    >
                      Fecha y horario
                    </th>
                    <th
                      scope="col"
                      className="border-b border-subtle px-4 py-3.5"
                    >
                      Cliente
                    </th>
                    <th
                      scope="col"
                      className="border-b border-subtle px-4 py-3.5"
                    >
                      Servicio y atención
                    </th>
                    <th
                      scope="col"
                      className="border-b border-subtle px-4 py-3.5"
                    >
                      Estado
                    </th>
                    <th
                      scope="col"
                      className="border-b border-subtle px-4 py-3.5 text-right"
                    >
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {bookings.map((booking) => {
                    const canConfirm = booking.status === "pending";
                    const canCancel =
                      booking.status === "pending" ||
                      booking.status === "confirmed";
                    const isConfirmingThis =
                      confirmingBookingId === booking.id;

                    return (
                      <tr
                        key={booking.id}
                        className="align-top transition-colors hover:bg-subtle/45"
                      >
                        <th
                          scope="row"
                          className="tabular-nums whitespace-nowrap px-4 py-3.5 font-semibold text-primary"
                        >
                          <span className="block">
                            {booking.localStart} – {booking.localEnd}
                          </span>
                          <span className="mt-0.5 block text-[0.8125rem] font-normal text-muted">
                            {formatShortDateLabel(booking.localDate, timezone)}
                          </span>
                        </th>
                        <td className="px-4 py-3.5">
                          <span className="block font-semibold text-primary">
                            {booking.customerName}
                          </span>
                          <span className="tabular-nums mt-0.5 block text-[0.875rem] text-muted">
                            {booking.customerPhone}
                          </span>
                          {booking.generalNote ? (
                            <span className="mt-1 block max-w-[34ch] text-[0.8125rem] text-muted">
                              Motivo: {booking.generalNote}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="block font-medium text-primary">
                            {booking.serviceName}{" "}
                            <span className="tabular-nums text-[0.875rem] font-normal text-muted">
                              ({booking.serviceDurationMinutes} min)
                            </span>
                          </span>
                          <span className="mt-0.5 block text-[0.875rem] text-muted">
                            {booking.resourceName}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-1 text-[0.8125rem] font-semibold ${getBookingStatusBadgeClass(booking.status)}`}
                          >
                            {formatBookingStatusLabel(booking.status)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right">
                          {canConfirm || canCancel ? (
                            <div className="inline-flex items-center justify-end gap-2">
                              {canConfirm ? (
                                <button
                                  type="button"
                                  disabled={isConfirmingThis}
                                  onClick={() =>
                                    void handleConfirmBooking(booking)
                                  }
                                  className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center rounded-xl bg-accent px-3.5 py-2 text-[0.875rem] font-semibold text-accent-contrast hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  {isConfirmingThis
                                    ? "Confirmando..."
                                    : "Confirmar"}
                                </button>
                              ) : null}
                              {canCancel ? (
                                <button
                                  type="button"
                                  disabled={isConfirmingThis}
                                  onClick={() =>
                                    setBookingPendingCancel(booking)
                                  }
                                  className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center rounded-xl border border-state-conflict-border bg-state-conflict-bg px-3.5 py-2 text-[0.875rem] font-semibold text-state-conflict hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  Cancelar
                                </button>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-[0.8125rem] text-muted">
                              Sin acciones
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <ConfirmActionDialog
        open={bookingPendingCancel !== null}
        title="¿Cancelar esta reserva?"
        description={
          bookingPendingCancel
            ? `Se cancelará la cita de ${bookingPendingCancel.customerName} (${formatShortDateLabel(bookingPendingCancel.localDate, timezone)}, ${bookingPendingCancel.localStart} – ${bookingPendingCancel.localEnd}) y ese horario volverá a quedar libre.`
            : ""
        }
        confirmLabel="Sí, cancelar cita"
        cancelLabel="Conservar cita"
        tone="danger"
        isPending={isCancelling}
        onConfirm={() => void handleExecuteCancelBooking()}
        onCancel={() => {
          if (!isCancelling) {
            setBookingPendingCancel(null);
          }
        }}
      />
    </div>
  );
}
