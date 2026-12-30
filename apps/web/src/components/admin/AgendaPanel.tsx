"use client";

import {
  adminBookingsResponseSchema,
  adminBookingsSummaryResponseSchema,
  availabilityEventSchema,
  bookingResponseSchema,
  type AdminBookingItem,
  type AdminBookingsSummaryDay,
  type AdminResource,
  type AdminScheduleBlock,
  type AdminService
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
  addMonthsToIsoDate,
  addYearsToIsoDate,
  formatDaySheetHeading,
  formatMonthYearHeading,
  getBlocksForLocalDate,
  getMonthBoundsFromDate,
  parseApiErrorMessage,
  parseIsoDateParts
} from "./admin-format";
import {
  AlertCircleIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon,
  RefreshIcon
} from "./admin-icons";
import { InlineHelpButton, type AdminHelpTopicId } from "./AdminHelpDialog";
import { AgendaDayView } from "./AgendaDayView";
import { AgendaMonthView } from "./AgendaMonthView";
import { AgendaYearView } from "./AgendaYearView";
import {
  BookingInspectorPanel,
  type InspectorMode,
  type ManualBookingDraftSeed
} from "./BookingInspectorPanel";

export interface AgendaPanelProps {
  readonly tenantSlug: string;
  readonly tenantName?: string;
  readonly timezone: string;
  readonly todayIso: string;
  readonly initialFrom: string;
  readonly initialTo: string;
  readonly initialBookings: readonly AdminBookingItem[];
  readonly resources: readonly AdminResource[];
  readonly services: readonly AdminService[];
  readonly blocks: readonly AdminScheduleBlock[];
  readonly onOpenHelp: (topic: AdminHelpTopicId) => void;
  readonly onAnnounce: (message: string) => void;
}

export type AgendaViewMode = "day" | "month" | "year";
type SseStatus = "connecting" | "connected" | "reconnecting";

const STATUS_FILTER_OPTIONS: ReadonlyArray<{
  readonly value: "all" | BookingStatus;
  readonly label: string;
}> = [
  { value: "all", label: "Todos los estados" },
  { value: "pending", label: "Pendientes" },
  { value: "confirmed", label: "Confirmadas" },
  { value: "cancelled", label: "Canceladas" }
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
  tenantName,
  timezone,
  todayIso,
  initialFrom,
  initialTo,
  initialBookings,
  resources,
  services,
  blocks,
  onOpenHelp,
  onAnnounce
}: AgendaPanelProps) {
  const [viewMode, setViewMode] = useState<AgendaViewMode>("day");
  const [anchorDate, setAnchorDate] = useState<string>(todayIso);
  const [rangeFrom, setRangeFrom] = useState<string>(initialFrom);
  const [rangeTo, setRangeTo] = useState<string>(initialTo);

  const [statusFilter, setStatusFilter] = useState<"all" | BookingStatus>("all");
  const [resourceFilter, setResourceFilter] = useState<string>("all");

  const [bookings, setBookings] = useState<AdminBookingItem[]>(() => [
    ...initialBookings
  ]);
  const [summaryDays, setSummaryDays] = useState<AdminBookingsSummaryDay[]>([]);
  const [summaryYearLoaded, setSummaryYearLoaded] = useState<number | null>(
    null
  );

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Bloque 3 (Inspector / Registro rápido)
  const [inspectorMode, setInspectorMode] = useState<InspectorMode>("idle");
  const [isMobileInspectorOpen, setIsMobileInspectorOpen] =
    useState<boolean>(false);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(
    null
  );
  const [draftSeed, setDraftSeed] = useState<ManualBookingDraftSeed>(() => ({
    dateIso: todayIso,
    timeHm: "09:00"
  }));

  const [isConfirming, setIsConfirming] = useState<boolean>(false);
  const [isCancelling, setIsCancelling] = useState<boolean>(false);

  const [sseStatus, setSseStatus] = useState<SseStatus>("connecting");

  const bookingsAbortRef = useRef<AbortController | null>(null);
  const summaryAbortRef = useRef<AbortController | null>(null);

  const activeQueryRef = useRef({
    viewMode: "day" as AgendaViewMode,
    anchorDate: todayIso,
    from: initialFrom,
    to: initialTo,
    status: "all" as "all" | BookingStatus,
    resourceId: "all"
  });

  useEffect(() => {
    activeQueryRef.current = {
      viewMode,
      anchorDate,
      from: rangeFrom,
      to: rangeTo,
      status: statusFilter,
      resourceId: resourceFilter
    };
  }, [anchorDate, rangeFrom, rangeTo, resourceFilter, statusFilter, viewMode]);

  useEffect(() => {
    return () => {
      bookingsAbortRef.current?.abort();
      summaryAbortRef.current?.abort();
    };
  }, []);

  const fetchBookingsRange = useCallback(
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

      bookingsAbortRef.current?.abort();
      const controller = new AbortController();
      bookingsAbortRef.current = controller;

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
          bookingsAbortRef.current !== controller
        ) {
          return;
        }

        const rawJson: unknown = await response.json().catch(() => null);

        if (!response.ok) {
          if (!silent) {
            setLoadError(
              parseApiErrorMessage(
                rawJson,
                "No pudimos cargar las citas de este periodo."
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
          onAnnounce(
            total === 0
              ? "Sin citas registradas en el periodo visible."
              : `${total} ${total === 1 ? "cita cargada" : "citas cargadas"}.`
          );
        }
      } catch (error: unknown) {
        if (
          controller.signal.aborted ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          return;
        }
        if (!silent && bookingsAbortRef.current === controller) {
          setLoadError(
            "No pudimos conectar para actualizar la agenda. Revisa tu conexión."
          );
        }
      } finally {
        if (bookingsAbortRef.current === controller) {
          setIsLoading(false);
        }
      }
    },
    [onAnnounce, tenantSlug]
  );

  const fetchYearSummary = useCallback(
    async (options: {
      readonly year: number;
      readonly resourceId: string;
      readonly silent?: boolean;
      readonly announceSummary?: boolean;
    }) => {
      const {
        year,
        resourceId,
        silent = false,
        announceSummary = false
      } = options;

      summaryAbortRef.current?.abort();
      const controller = new AbortController();
      summaryAbortRef.current = controller;

      if (!silent) {
        setIsLoading(true);
        setLoadError(null);
      }

      try {
        const search = new URLSearchParams({ year: String(year) });
        if (resourceId !== "all") {
          search.set("resourceId", resourceId);
        }

        const response = await fetch(
          `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/bookings/summary?${search.toString()}`,
          {
            method: "GET",
            cache: "no-store",
            signal: controller.signal
          }
        );

        if (
          controller.signal.aborted ||
          summaryAbortRef.current !== controller
        ) {
          return;
        }

        const rawJson: unknown = await response.json().catch(() => null);

        if (!response.ok) {
          if (!silent) {
            setLoadError(
              parseApiErrorMessage(
                rawJson,
                "No pudimos cargar el resumen anual de la agenda."
              )
            );
          }
          return;
        }

        const parsed = adminBookingsSummaryResponseSchema.safeParse(rawJson);
        if (!parsed.success) {
          if (!silent) {
            setLoadError(
              "Recibimos un formato inesperado al consultar el resumen anual."
            );
          }
          return;
        }

        setSummaryDays(parsed.data.days);
        setSummaryYearLoaded(year);
        setLoadError(null);

        if (announceSummary) {
          const totalActive = parsed.data.days.reduce(
            (acc, item) => acc + item.confirmedCount + item.pendingCount,
            0
          );
          onAnnounce(
            `Resumen ${year}: ${totalActive} ${totalActive === 1 ? "cita activa" : "citas activas"}.`
          );
        }
      } catch (error: unknown) {
        if (
          controller.signal.aborted ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          return;
        }
        if (!silent && summaryAbortRef.current === controller) {
          setLoadError(
            "No pudimos conectar para cargar el resumen anual. Revisa tu conexión."
          );
        }
      } finally {
        if (summaryAbortRef.current === controller) {
          setIsLoading(false);
        }
      }
    },
    [onAnnounce, tenantSlug]
  );

  const refreshActiveView = useCallback(
    (options?: { readonly silent?: boolean; readonly announce?: boolean }) => {
      const current = activeQueryRef.current;
      const silent = options?.silent ?? false;
      const announce = options?.announce ?? false;

      if (current.viewMode === "year") {
        const { year } = parseIsoDateParts(current.anchorDate);
        void fetchYearSummary({
          year,
          resourceId: current.resourceId,
          silent,
          announceSummary: announce
        });
        return;
      }

      void fetchBookingsRange({
        from: current.from,
        to: current.to,
        status: current.status,
        resourceId: current.resourceId,
        silent,
        announceSummary: announce
      });
    },
    [fetchBookingsRange, fetchYearSummary]
  );

  // Sincronización SSE en vivo conservada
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

      refreshActiveView({ silent: true });

      const eventType = parsedEvent.data.type;
      if (eventType === "slot_occupied") {
        onAnnounce("Nueva cita recibida en tiempo real.");
      } else if (eventType === "slot_released") {
        onAnnounce("Un horario quedó libre en la agenda.");
      } else if (eventType === "booking_confirmed") {
        onAnnounce("Una cita cambió a estado confirmado.");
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
  }, [onAnnounce, refreshActiveView, tenantSlug]);

  const navigateTo = useCallback(
    (
      nextAnchor: string,
      nextMode: AgendaViewMode,
      nextStatus = statusFilter,
      nextResource = resourceFilter
    ) => {
      setAnchorDate(nextAnchor);
      setViewMode(nextMode);
      setActionError(null);

      if (nextMode === "year") {
        const { year } = parseIsoDateParts(nextAnchor);
        void fetchYearSummary({
          year,
          resourceId: nextResource,
          announceSummary: true
        });
        return;
      }

      if (nextMode === "month") {
        const monthBounds = getMonthBoundsFromDate(nextAnchor);
        setRangeFrom(monthBounds.firstDay);
        setRangeTo(monthBounds.lastDay);
        void fetchBookingsRange({
          from: monthBounds.firstDay,
          to: monthBounds.lastDay,
          status: nextStatus,
          resourceId: nextResource,
          announceSummary: true
        });
        return;
      }

      // Vista Día: si la fecha ya está cubierta por un rango mensual sin cambios de filtro,
      // igualmente consultamos el día exacto (o el mes) para garantizar datos frescos al instante
      setRangeFrom(nextAnchor);
      setRangeTo(nextAnchor);
      void fetchBookingsRange({
        from: nextAnchor,
        to: nextAnchor,
        status: nextStatus,
        resourceId: nextResource,
        announceSummary: true
      });
    },
    [fetchBookingsRange, fetchYearSummary, resourceFilter, statusFilter]
  );

  const handleStepPeriod = (direction: -1 | 1) => {
    if (viewMode === "day") {
      navigateTo(addDaysToIsoDate(anchorDate, direction), "day");
      return;
    }
    if (viewMode === "month") {
      navigateTo(addMonthsToIsoDate(anchorDate, direction), "month");
      return;
    }
    navigateTo(addYearsToIsoDate(anchorDate, direction), "year");
  };

  const handleDatePickerChange = (event: ChangeEvent<HTMLInputElement>) => {
    const val = event.target.value;
    if (!isValidIsoDate(val)) {
      return;
    }
    navigateTo(val, viewMode);
  };

  const handleResourceFilterChange = (
    event: ChangeEvent<HTMLSelectElement>
  ) => {
    const nextRes = event.target.value;
    setResourceFilter(nextRes);
    navigateTo(anchorDate, viewMode, statusFilter, nextRes);
  };

  const handleStatusFilterChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextStatus = event.target.value as "all" | BookingStatus;
    setStatusFilter(nextStatus);
    navigateTo(anchorDate, viewMode, nextStatus, resourceFilter);
  };

  const handleOpenManualCreate = (seed?: Partial<ManualBookingDraftSeed>) => {
    const preferredResource =
      seed?.resourceId ??
      (resourceFilter !== "all" ? resourceFilter : undefined);
    setSelectedBookingId(null);
    setDraftSeed({
      dateIso: seed?.dateIso ?? anchorDate,
      timeHm: seed?.timeHm ?? "09:00",
      resourceId: preferredResource
    });
    setInspectorMode("create");
    setIsMobileInspectorOpen(true);
  };

  const handleSelectBooking = (booking: AdminBookingItem) => {
    setSelectedBookingId(booking.id);
    setInspectorMode("detail");
    setIsMobileInspectorOpen(true);
  };

  const handleBookingCreated = (created: AdminBookingItem) => {
    setBookings((prev) => {
      const filtered = prev.filter((item) => item.id !== created.id);
      return [...filtered, created].sort((a, b) =>
        a.startAt.localeCompare(b.startAt)
      );
    });
    setSelectedBookingId(created.id);
    setInspectorMode("detail");
    const msg = `Cita de ${created.customerName} guardada a las ${created.localStart}.`;
    setActionNotice(msg);
    onAnnounce(msg);

    // Si se anotó en la fecha distinta o estamos en vista Año, refrescamos silenciosamente
    if (viewMode === "year" || created.localDate !== anchorDate) {
      if (viewMode === "day") {
        navigateTo(created.localDate, "day");
      } else {
        refreshActiveView({ silent: true });
      }
    }
  };

  const handleConfirmBooking = async (booking: AdminBookingItem) => {
    setIsConfirming(true);
    setActionError(null);
    setActionNotice(null);

    try {
      const response = await fetch(
        `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/bookings/${encodeURIComponent(booking.id)}/confirm`,
        { method: "POST" }
      );

      const rawJson: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        setActionError(
          parseApiErrorMessage(
            rawJson,
            "No pudimos confirmar esta cita. Verifica que siga vigente."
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

      const msg = `Cita de ${booking.customerName} (${booking.localStart}) confirmada.`;
      setActionNotice(msg);
      onAnnounce(msg);
      refreshActiveView({ silent: true });
    } catch {
      setActionError(
        "No pudimos conectar con el servidor para confirmar la cita."
      );
    } finally {
      setIsConfirming(false);
    }
  };

  const handleCancelBooking = async (booking: AdminBookingItem) => {
    setIsCancelling(true);
    setActionError(null);
    setActionNotice(null);

    try {
      const response = await fetch(
        `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/bookings/${encodeURIComponent(booking.id)}/cancel`,
        { method: "POST" }
      );

      const rawJson: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        setActionError(
          parseApiErrorMessage(
            rawJson,
            "No pudimos cancelar esta cita en este momento."
          )
        );
        return;
      }

      const nextStatus = extractUpdatedBookingStatus(rawJson, "cancelled");
      setBookings((prev) =>
        prev.map((item) =>
          item.id === booking.id ? { ...item, status: nextStatus } : item
        )
      );

      const msg = `Cita de ${booking.customerName} (${booking.localStart}) cancelada y horario liberado.`;
      setActionNotice(msg);
      onAnnounce(msg);
      refreshActiveView({ silent: true });
    } catch {
      setActionError(
        "No pudimos conectar con el servidor para cancelar la cita."
      );
    } finally {
      setIsCancelling(false);
    }
  };

  const selectedBooking = useMemo(
    () => bookings.find((item) => item.id === selectedBookingId) ?? null,
    [bookings, selectedBookingId]
  );

  const dayBlocks = useMemo(
    () => getBlocksForLocalDate(blocks, anchorDate, timezone, resourceFilter),
    [anchorDate, blocks, resourceFilter, timezone]
  );

  const summaryBlockDates = useMemo(() => {
    const set = new Set<string>();
    const { year } = parseIsoDateParts(anchorDate);
    if (summaryYearLoaded === year) {
      for (const day of summaryDays) {
        if (day.hasBlock) {
          set.add(day.date);
        }
      }
    }
    return set;
  }, [anchorDate, summaryDays, summaryYearLoaded]);

  const sheetHeading = useMemo(() => {
    if (viewMode === "day") {
      return formatDaySheetHeading(anchorDate, timezone);
    }
    if (viewMode === "month") {
      return formatMonthYearHeading(anchorDate);
    }
    return `Agenda anual ${parseIsoDateParts(anchorDate).year}`;
  }, [anchorDate, timezone, viewMode]);

  const sheetCountSubtitle = useMemo(() => {
    if (viewMode === "year") {
      const totalYearActive = summaryDays.reduce(
        (acc, d) => acc + d.confirmedCount + d.pendingCount,
        0
      );
      return `${totalYearActive} ${totalYearActive === 1 ? "cita activa en el año" : "citas activas en el año"}`;
    }
    if (viewMode === "day") {
      const dayItems = bookings.filter((b) => b.localDate === anchorDate);
      const activeDayCount = dayItems.filter(
        (b) => b.status === "confirmed" || b.status === "pending"
      ).length;
      return `${activeDayCount} ${activeDayCount === 1 ? "cita activa este día" : "citas activas este día"}`;
    }
    const activeMonthCount = bookings.filter(
      (b) => b.status === "confirmed" || b.status === "pending"
    ).length;
    return `${activeMonthCount} ${activeMonthCount === 1 ? "cita activa en el mes" : "citas activas en el mes"}`;
  }, [anchorDate, bookings, summaryDays, viewMode]);

  const activeYear = parseIsoDateParts(anchorDate).year;

  return (
    <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
      {/* Bloque 2 — Hoja central protagonista de Agenda */}
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        {/* Cabecera de la hoja de agenda con listón marcapáginas */}
        <div className="relative overflow-hidden rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
          {/* Listón marcapáginas decorativo */}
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
              <h2 className="font-serif text-[1.625rem] leading-[1.12] text-primary sm:text-[1.875rem]">
                {sheetHeading}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[0.875rem] text-muted">
                <span className="tabular-nums font-medium text-primary">
                  {sheetCountSubtitle}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.75rem] font-medium ${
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
                      ? "En vivo"
                      : sseStatus === "reconnecting"
                        ? "Reconectando..."
                        : "Conectando..."}
                  </span>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleOpenManualCreate({
                    dateIso: anchorDate,
                    timeHm: "09:00"
                  })
                }
                className="ui-press touch-target inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-[0.9375rem] font-semibold text-accent-contrast hover:bg-accent-hover"
              >
                <PlusIcon size={17} />
                <span>+ Anotar cita</span>
              </button>

              <InlineHelpButton
                label="Cómo anotar una cita manual paso a paso"
                onClick={() => onOpenHelp("manual-booking")}
              />

              <button
                type="button"
                disabled={isLoading}
                onClick={() => refreshActiveView({ announce: true })}
                aria-label="Actualizar agenda"
                title="Actualizar agenda"
                className="ui-press touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-strong bg-surface px-3 py-2 text-[0.875rem] font-medium text-primary hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshIcon size={17} />
              </button>
            </div>
          </div>

          {/* Barra de controles: Día | Mes | Año, < Hoy >, fecha y filtros */}
          <div className="mt-4 flex flex-col gap-3 border-t border-subtle pt-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {/* Selector segmentado Día | Mes | Año */}
              <div
                role="group"
                aria-label="Vista de la agenda"
                className="inline-flex rounded-xl border border-strong bg-subtle p-1"
              >
                {(
                  [
                    { id: "day", label: "Día" },
                    { id: "month", label: "Mes" },
                    { id: "year", label: "Año" }
                  ] as const
                ).map((tab) => {
                  const isActive = viewMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => navigateTo(anchorDate, tab.id)}
                      className={`ui-press min-h-[40px] rounded-lg px-3.5 py-1.5 text-[0.875rem] font-semibold ${
                        isActive
                          ? "bg-accent text-accent-contrast"
                          : "text-primary hover:bg-surface"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Navegación < Hoy > */}
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleStepPeriod(-1)}
                  aria-label={
                    viewMode === "day"
                      ? "Día anterior"
                      : viewMode === "month"
                        ? "Mes anterior"
                        : "Año anterior"
                  }
                  className="ui-press touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-strong bg-surface px-2.5 py-2 text-primary hover:bg-subtle"
                >
                  <ChevronLeftIcon size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo(todayIso, viewMode)}
                  className="ui-press touch-target inline-flex min-h-[44px] items-center justify-center rounded-xl border border-strong bg-surface px-3.5 py-2 text-[0.875rem] font-semibold text-primary hover:bg-subtle"
                >
                  Hoy
                </button>
                <button
                  type="button"
                  onClick={() => handleStepPeriod(1)}
                  aria-label={
                    viewMode === "day"
                      ? "Día siguiente"
                      : viewMode === "month"
                        ? "Mes siguiente"
                        : "Año siguiente"
                  }
                  className="ui-press touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-strong bg-surface px-2.5 py-2 text-primary hover:bg-subtle"
                >
                  <ChevronRightIcon size={18} />
                </button>
              </div>

              {viewMode !== "year" ? (
                <div>
                  <label
                    htmlFor="agenda-date-picker"
                    className="visually-hidden"
                  >
                    Saltar a fecha específica
                  </label>
                  <input
                    id="agenda-date-picker"
                    type="date"
                    value={anchorDate}
                    onChange={handleDatePickerChange}
                    className="touch-target tabular-nums min-h-[44px] rounded-xl border border-strong bg-surface px-3 py-1.5 text-base text-primary"
                  />
                </div>
              ) : null}
            </div>

            {/* Filtros por especialista/espacio y estado */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                  className="touch-target min-h-[44px] w-full appearance-none rounded-xl border border-strong bg-surface py-2 pl-3 pr-9 text-[0.9375rem] text-primary"
                >
                  <option value="all">Todos los especialistas</option>
                  {resources.map((resource) => (
                    <option key={resource.id} value={resource.id}>
                      {resource.name}
                      {resource.isActive ? "" : " (pausado)"}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted">
                  <ChevronDownIcon size={16} />
                </span>
              </div>

              {viewMode !== "year" ? (
                <div className="relative">
                  <label
                    htmlFor="agenda-status-filter"
                    className="visually-hidden"
                  >
                    Filtrar por estado de cita
                  </label>
                  <select
                    id="agenda-status-filter"
                    value={statusFilter}
                    onChange={handleStatusFilterChange}
                    className="touch-target min-h-[44px] w-full appearance-none rounded-xl border border-strong bg-surface py-2 pl-3 pr-9 text-[0.9375rem] text-primary"
                  >
                    {STATUS_FILTER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted">
                    <ChevronDownIcon size={16} />
                  </span>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Mensajes operativos */}
        {actionError ? (
          <div
            role="alert"
            className="ui-reveal flex items-start gap-3 rounded-xl border border-state-conflict-border bg-state-conflict-bg px-4 py-3 text-[0.9375rem] text-state-conflict"
          >
            <AlertCircleIcon size={18} className="mt-0.5 shrink-0" />
            <span>{actionError}</span>
          </div>
        ) : null}

        {actionNotice ? (
          <div className="ui-reveal flex items-start gap-3 rounded-xl border border-state-success-border bg-state-success-bg px-4 py-3 text-[0.9375rem] text-state-success">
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
              onClick={() => refreshActiveView()}
              className="ui-press touch-target inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-state-conflict-border bg-surface px-4 py-2 text-[0.875rem] font-semibold text-state-conflict hover:bg-subtle"
            >
              Reintentar
            </button>
          </div>
        ) : null}

        {/* Lienzo vivo: Día | Mes | Año */}
        <div aria-busy={isLoading ? "true" : "false"}>
          {viewMode === "day" ? (
            <AgendaDayView
              dateIso={anchorDate}
              todayIso={todayIso}
              timezone={timezone}
              bookings={bookings}
              dayBlocks={dayBlocks}
              resources={resources}
              selectedBookingId={selectedBookingId}
              onSelectBooking={handleSelectBooking}
              onQuickBookAt={(date, timeHm) =>
                handleOpenManualCreate({ dateIso: date, timeHm })
              }
            />
          ) : viewMode === "month" ? (
            <AgendaMonthView
              anchorDate={anchorDate}
              todayIso={todayIso}
              timezone={timezone}
              resourceFilter={resourceFilter}
              bookings={bookings}
              blocks={blocks}
              summaryBlockDates={summaryBlockDates}
              onOpenDay={(dateIso) => navigateTo(dateIso, "day")}
              onQuickBookDate={(dateIso) =>
                handleOpenManualCreate({ dateIso, timeHm: "09:00" })
              }
            />
          ) : (
            <AgendaYearView
              year={activeYear}
              todayIso={todayIso}
              timezone={timezone}
              summaryDays={summaryDays}
              isLoading={isLoading}
              onOpenMonth={(firstDayIso) => navigateTo(firstDayIso, "month")}
              onOpenDay={(dateIso) => navigateTo(dateIso, "day")}
            />
          )}
        </div>
      </div>

      {/* Bloque 3 — Panel contextual derecho de detalle y registro rápido */}
      <BookingInspectorPanel
        tenantSlug={tenantSlug}
        tenantName={tenantName}
        timezone={timezone}
        todayIso={todayIso}
        anchorDate={anchorDate}
        mode={inspectorMode}
        isMobileOpen={isMobileInspectorOpen}
        selectedBooking={selectedBooking}
        draftSeed={draftSeed}
        resources={resources}
        services={services}
        isConfirming={isConfirming}
        isCancelling={isCancelling}
        onRequestStartCreate={handleOpenManualCreate}
        onCloseMobile={() => setIsMobileInspectorOpen(false)}
        onCloseInspector={() => {
          setInspectorMode("idle");
          setSelectedBookingId(null);
          setIsMobileInspectorOpen(false);
        }}
        onBookingCreated={handleBookingCreated}
        onConfirmBooking={handleConfirmBooking}
        onCancelBooking={handleCancelBooking}
        onAnnounce={onAnnounce}
      />
    </div>
  );
}
