"use client";

import {
  apiErrorResponseSchema,
  availabilityEventSchema,
  availabilityResponseSchema,
  bookingResponseSchema,
  type AvailableSlot,
  type BookingResponse,
  type PublicResource,
  type PublicService,
  type TenantCatalogResponse
} from "@agenda-core/api";
import { formatInTimeZone, type ServiceMode } from "@agenda-core/core";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type CompositionEvent,
  type CSSProperties,
  type FocusEvent,
  type FormEvent,
  type SyntheticEvent
} from "react";
import {
  addDaysToIsoDate,
  applyAvailabilityEvent,
  formatLocalDateLabel,
  formatPriceMxn
} from "../../lib/booking-format";
import {
  composeE164Phone,
  extractCountryAndLocalPhone,
  getMaxLocalPhoneDigits,
  isAllowedNameInsertion,
  isAllowedPhoneInsertion,
  sanitizeCustomerName,
  sanitizePhoneDigits
} from "../../lib/booking-input";
import {
  validateBookingFields,
  type BookingFieldErrors,
  type BookingFieldName
} from "../../lib/booking-validation";
import {
  DEFAULT_COUNTRY_ISO,
  findCountryByPhonePrefix,
  getCountryByIso
} from "../../lib/country-calling-codes";
import { BrandLogo } from "../brand/BrandLogo";
import { InstallAppButton } from "../pwa/InstallAppButton";
import { useTheme } from "../theme/ThemeProvider";
import { ThemeSwitcher } from "../theme/ThemeSwitcher";
import { BookingHelpDialog } from "./BookingHelpDialog";
import { CountryCodeSelect } from "./CountryCodeSelect";
import {
  AlertCircleIcon,
  CalendarIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  ClockIcon,
  RefreshIcon,
  UserIcon,
  UsersGroupIcon
} from "./icons";
import { MonthCalendarPicker } from "./MonthCalendarPicker";

export interface BookingExperienceProps {
  readonly catalog: TenantCatalogResponse;
  readonly initialDate: string;
  readonly initialServiceId: string | null;
  readonly initialResourceId: string | null;
  readonly initialSlots: readonly AvailableSlot[];
}

type SseConnectionState = "connecting" | "connected" | "reconnecting";

type EnterDelayStyle = CSSProperties & {
  readonly "--enter-delay"?: string;
};

function enterDelay(ms: number): EnterDelayStyle {
  return { "--enter-delay": `${ms}ms` };
}

interface ConfirmedBookingSummary {
  readonly booking: BookingResponse;
  readonly shortCode: string;
  readonly serviceName: string;
  readonly serviceMode: ServiceMode;
  readonly serviceCapacity: number;
  readonly durationMinutes: number;
  readonly priceCents: number;
  readonly resourceName: string;
  readonly localDateLabel: string;
  readonly localStart: string;
  readonly localEnd: string;
}

interface GroupSpotsBadge {
  readonly label: string;
  readonly isLow: boolean;
}

function formatGroupSlotSpots(
  remainingSpots?: number,
  capacity?: number
): GroupSpotsBadge | null {
  if (remainingSpots === undefined) {
    return null;
  }

  const effectiveCapacity = capacity ?? remainingSpots;
  const lowThreshold =
    effectiveCapacity >= 8 ? Math.max(3, Math.ceil(effectiveCapacity * 0.25)) : 3;
  const isLow = remainingSpots <= lowThreshold;

  if (remainingSpots === 1) {
    return { label: "Último lugar", isLow: true };
  }

  if (isLow) {
    return { label: `Últimos ${remainingSpots} lugares`, isLow: true };
  }

  return { label: `${remainingSpots} lugares libres`, isLow: false };
}

function formatStepNumeral(step: number): string {
  return String(step).padStart(2, "0");
}

const SKELETON_SLOT_COUNT = 6;
const MAX_CUSTOMER_NAME_LENGTH = 120;

export function BookingExperience({
  catalog,
  initialDate,
  initialServiceId,
  initialResourceId,
  initialSlots
}: BookingExperienceProps) {
  const { tenant, services, resources } = catalog;
  const { applyTenantDefault } = useTheme();
  const showResourceStep = resources.length > 1;

  useEffect(() => {
    applyTenantDefault(tenant.themeId, tenant.colorMode);
  }, [applyTenantDefault, tenant.colorMode, tenant.themeId]);

  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(
    initialServiceId
  );
  const [selectedResourceId, setSelectedResourceId] = useState<string | null>(
    initialResourceId
  );
  const [selectedDate, setSelectedDate] = useState<string>(initialDate);
  const [slots, setSlots] = useState<AvailableSlot[]>(() => [...initialSlots]);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [isLoadingSlots, setIsLoadingSlots] = useState<boolean>(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);

  const [sseState, setSseState] = useState<SseConnectionState>("connecting");
  const [realtimeNotice, setRealtimeNotice] = useState<string | null>(null);
  const [slotSelectionError, setSlotSelectionError] = useState<string | null>(
    null
  );
  const [conflictAlert, setConflictAlert] = useState<string | null>(null);
  const [submitErrorAlert, setSubmitErrorAlert] = useState<string | null>(null);
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);

  const [customerName, setCustomerName] = useState<string>("");
  const [phoneCountryIso, setPhoneCountryIso] =
    useState<string>(DEFAULT_COUNTRY_ISO);
  const [localPhone, setLocalPhone] = useState<string>("");
  const [generalNote, setGeneralNote] = useState<string>("");

  const [fieldErrors, setFieldErrors] = useState<BookingFieldErrors>({});
  const [touchedFields, setTouchedFields] = useState<
    Record<BookingFieldName, boolean>
  >({
    customerName: false,
    customerPhone: false,
    generalNote: false
  });
  const [hasSubmitted, setHasSubmitted] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [confirmedSummary, setConfirmedSummary] =
    useState<ConfirmedBookingSummary | null>(null);

  const [liveAnnouncement, setLiveAnnouncement] = useState<string>("");
  const announceParityRef = useRef<boolean>(false);
  const isNameComposingRef = useRef<boolean>(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const slotsSectionRef = useRef<HTMLDivElement | null>(null);
  const conflictAlertRef = useRef<HTMLDivElement | null>(null);
  const submitErrorRef = useRef<HTMLDivElement | null>(null);
  const confirmationHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const customerNameInputRef = useRef<HTMLInputElement | null>(null);
  const customerPhoneInputRef = useRef<HTMLInputElement | null>(null);
  const generalNoteInputRef = useRef<HTMLTextAreaElement | null>(null);

  const selectedCountry = useMemo(
    () => getCountryByIso(phoneCountryIso),
    [phoneCountryIso]
  );

  const maxLocalPhoneDigits = useMemo(
    () => getMaxLocalPhoneDigits(selectedCountry.dialCode),
    [selectedCountry.dialCode]
  );

  const composedCustomerPhone = useMemo(
    () => composeE164Phone(selectedCountry.dialCode, localPhone),
    [selectedCountry.dialCode, localPhone]
  );

  const announce = useCallback((message: string) => {
    announceParityRef.current = !announceParityRef.current;
    setLiveAnnouncement(
      announceParityRef.current ? `${message}\u00A0` : message
    );
  }, []);

  const selectedService: PublicService | null = useMemo(
    () => services.find((item) => item.id === selectedServiceId) ?? null,
    [services, selectedServiceId]
  );

  const selectedResource: PublicResource | null = useMemo(
    () => resources.find((item) => item.id === selectedResourceId) ?? null,
    [resources, selectedResourceId]
  );

  const selectedDateLabel = useMemo(
    () => formatLocalDateLabel(selectedDate, tenant.timezone),
    [selectedDate, tenant.timezone]
  );

  const fetchAvailability = useCallback(
    async (params: {
      readonly serviceId: string | null;
      readonly resourceId: string | null;
      readonly date: string;
      readonly silent?: boolean;
      readonly announceResult?: boolean;
    }) => {
      const {
        serviceId,
        resourceId,
        date,
        silent = false,
        announceResult = false
      } = params;

      if (!serviceId || !resourceId) {
        abortControllerRef.current?.abort();
        abortControllerRef.current = null;
        setSlots([]);
        setIsLoadingSlots(false);
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const finishLoadingIfCurrent = () => {
        if (abortControllerRef.current === controller) {
          setIsLoadingSlots(false);
        }
      };

      if (!silent) {
        setIsLoadingSlots(true);
        setSlotsError(null);
      }

      try {
        const query = new URLSearchParams({
          date,
          serviceId,
          resourceId
        });
        const response = await fetch(
          `/api/tenants/${encodeURIComponent(tenant.slug)}/availability?${query.toString()}`,
          {
            method: "GET",
            cache: "no-store",
            signal: controller.signal
          }
        );

        if (
          controller.signal.aborted ||
          abortControllerRef.current !== controller
        ) {
          finishLoadingIfCurrent();
          return;
        }

        const rawJson: unknown = await response.json().catch(() => null);

        if (
          controller.signal.aborted ||
          abortControllerRef.current !== controller
        ) {
          finishLoadingIfCurrent();
          return;
        }

        if (!response.ok) {
          const parsedError = apiErrorResponseSchema.safeParse(rawJson);
          const errorMessage = parsedError.success
            ? parsedError.data.message
            : "No pudimos consultar los horarios disponibles en este momento.";

          if (!silent) {
            setSlotsError(errorMessage);
          }
          finishLoadingIfCurrent();
          return;
        }

        const parsedPayload = availabilityResponseSchema.safeParse(rawJson);
        if (!parsedPayload.success) {
          if (!silent) {
            setSlotsError(
              "Recibimos una respuesta inesperada al cargar los horarios."
            );
          }
          finishLoadingIfCurrent();
          return;
        }

        const nextSlots = parsedPayload.data.slots;
        setSlots(nextSlots);
        setSlotsError(null);
        finishLoadingIfCurrent();

        setSelectedSlot((current) => {
          if (!current) {
            return null;
          }
          const updatedMatch = nextSlots.find(
            (item) =>
              item.startAt === current.startAt && item.endAt === current.endAt
          );
          return updatedMatch ?? null;
        });

        if (announceResult) {
          const dateText = formatLocalDateLabel(date, tenant.timezone);
          const summaryMessage =
            nextSlots.length === 0
              ? `Sin horarios disponibles para ${dateText}.`
              : `${nextSlots.length} ${nextSlots.length === 1 ? "horario disponible" : "horarios disponibles"} para ${dateText}.`;
          announce(summaryMessage);
        }
      } catch (error: unknown) {
        if (
          controller.signal.aborted ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          finishLoadingIfCurrent();
          return;
        }

        if (!silent && abortControllerRef.current === controller) {
          setSlotsError(
            "No pudimos conectar para cargar los horarios. Revisa tu conexión e inténtalo de nuevo."
          );
        }
        finishLoadingIfCurrent();
      }
    },
    [announce, tenant.slug, tenant.timezone]
  );

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const liveStateRef = useRef({
    selectedSlot,
    selectedServiceId,
    selectedResourceId,
    selectedDate,
    isSubmitting,
    isConfirmed: confirmedSummary !== null
  });

  useEffect(() => {
    liveStateRef.current = {
      selectedSlot,
      selectedServiceId,
      selectedResourceId,
      selectedDate,
      isSubmitting,
      isConfirmed: confirmedSummary !== null
    };
  }, [
    selectedSlot,
    selectedServiceId,
    selectedResourceId,
    selectedDate,
    isSubmitting,
    confirmedSummary
  ]);

  useEffect(() => {
    if (typeof EventSource === "undefined") {
      return;
    }

    setSseState("connecting");
    const streamUrl = `/api/tenants/${encodeURIComponent(tenant.slug)}/availability/stream`;
    const eventSource = new EventSource(streamUrl);

    const handleOpen = () => {
      setSseState("connected");
    };

    const handleError = () => {
      setSseState("reconnecting");
    };

    const handleAvailabilityEvent = (rawEvent: Event) => {
      if (
        !(rawEvent instanceof MessageEvent) ||
        typeof rawEvent.data !== "string"
      ) {
        return;
      }

      let parsedData: unknown;
      try {
        parsedData = JSON.parse(rawEvent.data);
      } catch {
        return;
      }

      const parsedEvent = availabilityEventSchema.safeParse(parsedData);
      if (!parsedEvent.success) {
        return;
      }

      const event = parsedEvent.data;
      const current = liveStateRef.current;
      const currentResourceId = current.selectedResourceId;
      const currentDate = current.selectedDate;

      if (!currentResourceId || event.resourceId !== currentResourceId) {
        return;
      }

      const eventLocalDate = formatInTimeZone(
        new Date(event.startAt),
        tenant.timezone
      ).date;
      if (eventLocalDate !== currentDate) {
        return;
      }

      if (
        event.type === "slot_released" ||
        event.type === "booking_confirmed"
      ) {
        void fetchAvailability({
          serviceId: current.selectedServiceId,
          resourceId: currentResourceId,
          date: currentDate,
          silent: true
        });
        return;
      }

      if (event.type === "slot_occupied") {
        setSlots((prevSlots) => {
          const applied = applyAvailabilityEvent({
            slots: prevSlots,
            selectedSlot: null,
            event,
            currentResourceId,
            currentDate,
            timeZone: tenant.timezone
          });

          return applied.nextSlots.length === prevSlots.length
            ? prevSlots
            : applied.nextSlots;
        });

        if (
          !current.isSubmitting &&
          !current.isConfirmed &&
          current.selectedSlot !== null
        ) {
          const selectedCheck = applyAvailabilityEvent({
            slots: [],
            selectedSlot: current.selectedSlot,
            event,
            currentResourceId,
            currentDate,
            timeZone: tenant.timezone
          });

          if (selectedCheck.selectedWasTaken) {
            const takenTime =
              selectedCheck.removedSlot?.localStart ??
              current.selectedSlot.localStart;
            const notice = `El horario de las ${takenTime} se ocupó hace un momento. Elige otro horario libre; tus datos siguen aquí.`;

            liveStateRef.current.selectedSlot = null;
            setSelectedSlot(null);
            setConflictAlert(null);
            setRealtimeNotice(notice);
            announce(notice);
          }
        }
      }
    };

    eventSource.addEventListener("open", handleOpen);
    eventSource.addEventListener("error", handleError);
    eventSource.addEventListener("availability", handleAvailabilityEvent);

    return () => {
      eventSource.removeEventListener("open", handleOpen);
      eventSource.removeEventListener("error", handleError);
      eventSource.removeEventListener("availability", handleAvailabilityEvent);
      eventSource.close();
    };
  }, [announce, fetchAvailability, tenant.slug, tenant.timezone]);

  useEffect(() => {
    if (conflictAlert) {
      conflictAlertRef.current?.focus();
    }
  }, [conflictAlert]);

  useEffect(() => {
    if (submitErrorAlert) {
      submitErrorRef.current?.focus();
    }
  }, [submitErrorAlert]);

  useEffect(() => {
    if (confirmedSummary) {
      confirmationHeadingRef.current?.focus();
    }
  }, [confirmedSummary]);

  const handleServiceChange = (nextServiceId: string) => {
    const targetService = services.find((item) => item.id === nextServiceId);
    if (!targetService) {
      return;
    }

    liveStateRef.current.selectedServiceId = nextServiceId;
    liveStateRef.current.selectedSlot = null;
    setSelectedServiceId(nextServiceId);
    setSelectedSlot(null);
    setRealtimeNotice(null);
    setConflictAlert(null);
    setSlotSelectionError(null);

    void fetchAvailability({
      serviceId: nextServiceId,
      resourceId: selectedResourceId,
      date: selectedDate,
      announceResult: true
    });
  };

  const handleResourceChange = (nextResourceId: string) => {
    liveStateRef.current.selectedResourceId = nextResourceId;
    liveStateRef.current.selectedSlot = null;
    setSelectedResourceId(nextResourceId);
    setSelectedSlot(null);
    setRealtimeNotice(null);
    setConflictAlert(null);
    setSlotSelectionError(null);

    void fetchAvailability({
      serviceId: selectedServiceId,
      resourceId: nextResourceId,
      date: selectedDate,
      announceResult: true
    });
  };

  const handleDateChange = (nextDate: string) => {
    if (!nextDate || nextDate < initialDate) {
      return;
    }

    liveStateRef.current.selectedDate = nextDate;
    liveStateRef.current.selectedSlot = null;
    setSelectedDate(nextDate);
    setSelectedSlot(null);
    setRealtimeNotice(null);
    setConflictAlert(null);
    setSlotSelectionError(null);

    void fetchAvailability({
      serviceId: selectedServiceId,
      resourceId: selectedResourceId,
      date: nextDate,
      announceResult: true
    });
  };

  const handleSelectSlot = (slot: AvailableSlot) => {
    liveStateRef.current.selectedSlot = slot;
    setSelectedSlot(slot);
    setSlotSelectionError(null);
    setRealtimeNotice(null);
    setConflictAlert(null);
    setSubmitErrorAlert(null);
  };

  const clearFieldError = (field: BookingFieldName) => {
    setFieldErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleFieldBlur = (field: BookingFieldName, currentValue: string) => {
    if (!touchedFields[field] && !hasSubmitted && currentValue.length === 0) {
      return;
    }

    const allErrors = validateBookingFields({
      customerName: field === "customerName" ? currentValue : customerName,
      customerPhone:
        field === "customerPhone" ? currentValue : composedCustomerPhone,
      generalNote: field === "generalNote" ? currentValue : generalNote
    });

    setFieldErrors((prev) => {
      const next = { ...prev };
      const fieldError = allErrors[field];
      if (fieldError) {
        next[field] = fieldError;
      } else {
        delete next[field];
      }
      return next;
    });
  };

  const handleNameCompositionStart = () => {
    isNameComposingRef.current = true;
  };

  const handleNameCompositionEnd = (
    event: CompositionEvent<HTMLInputElement>
  ) => {
    isNameComposingRef.current = false;
    const sanitized = sanitizeCustomerName(
      event.currentTarget.value,
      MAX_CUSTOMER_NAME_LENGTH
    );
    setCustomerName(sanitized);
    clearFieldError("customerName");
  };

  const handleNameBeforeInput = (event: SyntheticEvent<HTMLInputElement>) => {
    const nativeEvent = event.nativeEvent as InputEvent;
    if (isNameComposingRef.current || nativeEvent.isComposing) {
      return;
    }
    const data =
      (event as unknown as { data?: string | null }).data ?? nativeEvent.data;
    if (
      nativeEvent.inputType !== "insertFromPaste" &&
      typeof data === "string" &&
      data.length > 0 &&
      !isAllowedNameInsertion(data)
    ) {
      event.preventDefault();
    }
  };

  const handleNameChange = (event: ChangeEvent<HTMLInputElement>) => {
    const rawValue = event.target.value;
    const nextValue = isNameComposingRef.current
      ? rawValue
      : sanitizeCustomerName(rawValue, MAX_CUSTOMER_NAME_LENGTH);
    setCustomerName(nextValue);
    setTouchedFields((prev) => ({
      ...prev,
      customerName: true
    }));
    clearFieldError("customerName");
  };

  const handleNameBlur = (event: FocusEvent<HTMLInputElement>) => {
    isNameComposingRef.current = false;
    const trimmed = sanitizeCustomerName(
      event.currentTarget.value,
      MAX_CUSTOMER_NAME_LENGTH
    ).trim();
    setCustomerName(trimmed);
    handleFieldBlur("customerName", trimmed);
  };

  const handlePhoneCountryChange = (nextIso: string) => {
    const nextCountry = getCountryByIso(nextIso);
    setPhoneCountryIso(nextCountry.iso);
    setLocalPhone((prev) => sanitizePhoneDigits(prev, nextCountry.dialCode));
    clearFieldError("customerPhone");
  };

  const handlePhoneBeforeInput = (event: SyntheticEvent<HTMLInputElement>) => {
    const nativeEvent = event.nativeEvent as InputEvent;
    if (nativeEvent.isComposing) {
      return;
    }
    const data =
      (event as unknown as { data?: string | null }).data ?? nativeEvent.data;
    if (
      nativeEvent.inputType !== "insertFromPaste" &&
      typeof data === "string" &&
      data.length > 0 &&
      !isAllowedPhoneInsertion(data)
    ) {
      event.preventDefault();
    }
  };

  const handlePhonePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pastedText = event.clipboardData?.getData("text") ?? "";
    if (pastedText.length === 0) {
      return;
    }
    event.preventDefault();

    const input = event.currentTarget;
    const selectionStart = input.selectionStart ?? localPhone.length;
    const selectionEnd = input.selectionEnd ?? localPhone.length;
    const isEmptyOrAllSelected =
      localPhone.length === 0 ||
      (selectionStart === 0 && selectionEnd === localPhone.length);

    const cleanedPaste = pastedText
      .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
      .trim();
    const hasExplicitPlusPrefix =
      cleanedPaste.startsWith("+") &&
      findCountryByPhonePrefix(cleanedPaste, phoneCountryIso) !== null;

    if (hasExplicitPlusPrefix || isEmptyOrAllSelected) {
      const extracted = extractCountryAndLocalPhone(
        pastedText,
        phoneCountryIso
      );
      setPhoneCountryIso(extracted.countryIso);
      setLocalPhone(extracted.localDigits);
    } else {
      const insertedDigits = pastedText.replace(/[^0-9]/g, "");
      const merged =
        localPhone.slice(0, selectionStart) +
        insertedDigits +
        localPhone.slice(selectionEnd);
      setLocalPhone(sanitizePhoneDigits(merged, selectedCountry.dialCode));
    }

    setTouchedFields((prev) => ({
      ...prev,
      customerPhone: true
    }));
    clearFieldError("customerPhone");
  };

  const handlePhoneChange = (event: ChangeEvent<HTMLInputElement>) => {
    const rawValue = event.target.value;
    if (rawValue.trim().startsWith("+")) {
      const extracted = extractCountryAndLocalPhone(rawValue, phoneCountryIso);
      setPhoneCountryIso(extracted.countryIso);
      setLocalPhone(extracted.localDigits);
    } else {
      setLocalPhone(sanitizePhoneDigits(rawValue, selectedCountry.dialCode));
    }
    setTouchedFields((prev) => ({
      ...prev,
      customerPhone: true
    }));
    clearFieldError("customerPhone");
  };

  const focusFirstSlotOrSection = () => {
    const firstSlotBtn =
      slotsSectionRef.current?.querySelector<HTMLButtonElement>(
        "button[data-slot-option='true']"
      );
    if (firstSlotBtn) {
      firstSlotBtn.focus();
      return;
    }
    slotsSectionRef.current?.focus();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting || liveStateRef.current.isSubmitting) {
      return;
    }

    setHasSubmitted(true);
    setSubmitErrorAlert(null);

    const e164Phone = composeE164Phone(selectedCountry.dialCode, localPhone);
    const trimmedCustomerName = customerName.trim();

    const validationErrors = validateBookingFields({
      customerName: trimmedCustomerName,
      customerPhone: e164Phone,
      generalNote
    });
    setFieldErrors(validationErrors);

    const missingSlot = selectedSlot === null;
    if (missingSlot) {
      setSlotSelectionError(
        "Elige uno de los horarios disponibles antes de confirmar."
      );
    } else {
      setSlotSelectionError(null);
    }

    if (validationErrors.customerName) {
      customerNameInputRef.current?.focus();
      return;
    }
    if (validationErrors.customerPhone) {
      customerPhoneInputRef.current?.focus();
      return;
    }
    if (validationErrors.generalNote) {
      generalNoteInputRef.current?.focus();
      return;
    }
    if (missingSlot || !selectedService || !selectedResource) {
      focusFirstSlotOrSection();
      return;
    }

    liveStateRef.current.isSubmitting = true;
    setIsSubmitting(true);

    try {
      const trimmedNote = generalNote.trim();
      const response = await fetch(
        `/api/tenants/${encodeURIComponent(tenant.slug)}/bookings`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            serviceId: selectedService.id,
            resourceId: selectedResource.id,
            startAt: selectedSlot.startAt,
            endAt: selectedSlot.endAt,
            customerName: trimmedCustomerName,
            customerPhone: e164Phone,
            ...(trimmedNote.length > 0 ? { generalNote: trimmedNote } : {})
          })
        }
      );

      const rawJson: unknown = await response.json().catch(() => null);

      if (response.status === 409) {
        const parsedError = apiErrorResponseSchema.safeParse(rawJson);
        const serverMessage = parsedError.success
          ? parsedError.data.message
          : "Ese horario acaba de ser reservado por otra persona.";

        liveStateRef.current.selectedSlot = null;
        setSelectedSlot(null);
        setRealtimeNotice(null);
        setConflictAlert(serverMessage);
        void fetchAvailability({
          serviceId: selectedService.id,
          resourceId: selectedResource.id,
          date: selectedDate,
          silent: false
        });
        return;
      }

      if (!response.ok) {
        const parsedError = apiErrorResponseSchema.safeParse(rawJson);
        const serverMessage = parsedError.success
          ? parsedError.data.message
          : "No pudimos completar tu reserva. Revisa los datos e inténtalo nuevamente.";

        setSubmitErrorAlert(serverMessage);
        return;
      }

      const parsedBooking = bookingResponseSchema.safeParse(rawJson);
      if (!parsedBooking.success) {
        setSubmitErrorAlert(
          "La reserva se procesó con un formato inesperado. Verifica la disponibilidad antes de reintentar."
        );
        return;
      }

      const createdBooking = parsedBooking.data;
      const startLocal = formatInTimeZone(
        new Date(createdBooking.startAt),
        tenant.timezone
      );
      const endLocal = formatInTimeZone(
        new Date(createdBooking.endAt),
        tenant.timezone
      );

      liveStateRef.current.isConfirmed = true;
      liveStateRef.current.selectedSlot = null;
      setSelectedSlot(null);
      setConflictAlert(null);
      setRealtimeNotice(null);
      setSubmitErrorAlert(null);
      setSlotSelectionError(null);
      setConfirmedSummary({
        booking: createdBooking,
        shortCode: createdBooking.id.slice(0, 8).toUpperCase(),
        serviceName: selectedService.name,
        serviceMode: selectedService.mode,
        serviceCapacity: selectedService.capacity,
        durationMinutes: selectedService.durationMinutes,
        priceCents: selectedService.priceCents,
        resourceName: selectedResource.name,
        localDateLabel: formatLocalDateLabel(startLocal.date, tenant.timezone),
        localStart: startLocal.time,
        localEnd: endLocal.time
      });
      announce("Tu reserva quedó registrada.");
    } catch {
      setSubmitErrorAlert(
        "Ocurrió un problema de conexión al enviar tu reserva. Tus datos siguen guardados para que puedas reintentar."
      );
    } finally {
      liveStateRef.current.isSubmitting = false;
      setIsSubmitting(false);
    }
  };

  const handleResetForAnotherBooking = () => {
    liveStateRef.current.isConfirmed = false;
    liveStateRef.current.selectedSlot = null;
    isNameComposingRef.current = false;
    setConfirmedSummary(null);
    setSelectedSlot(null);
    setRealtimeNotice(null);
    setConflictAlert(null);
    setSubmitErrorAlert(null);
    setSlotSelectionError(null);
    setCustomerName("");
    setPhoneCountryIso(DEFAULT_COUNTRY_ISO);
    setLocalPhone("");
    setGeneralNote("");
    setFieldErrors({});
    setHasSubmitted(false);
    setTouchedFields({
      customerName: false,
      customerPhone: false,
      generalNote: false
    });

    void fetchAvailability({
      serviceId: selectedServiceId,
      resourceId: selectedResourceId,
      date: selectedDate,
      announceResult: true
    });
  };

  const nicheBadgeLabel =
    tenant.niche === "fitness" ? "Estudio" : "Consultorio";

  const sseLabel =
    sseState === "connected"
      ? "En vivo"
      : sseState === "reconnecting"
        ? "Reconectando…"
        : "Conectando…";

  const scheduleStepNumber = showResourceStep ? 3 : 2;
  const detailsStepNumber = showResourceStep ? 4 : 3;

  const phoneDescribedBy = fieldErrors.customerPhone
    ? "customer-phone-hint customer-phone-error"
    : "customer-phone-hint";

  const noteDescribedBy = fieldErrors.generalNote
    ? "general-note-hint general-note-error"
    : "general-note-hint";

  const selectedSlotSpotsBadge = selectedSlot
    ? formatGroupSlotSpots(selectedSlot.remainingSpots, selectedSlot.capacity)
    : null;

  return (
    <div className="min-h-dvh bg-canvas text-primary">
      <a
        href="#booking-main"
        className="visually-hidden focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:border focus:border-accent focus:bg-surface focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-primary"
      >
        Saltar al formulario de reserva
      </a>

      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="visually-hidden"
      >
        {liveAnnouncement}
      </div>

      <div className="mx-auto w-full max-w-6xl px-3 py-4 sm:px-6 sm:py-7 lg:py-10">
        {/* Cuaderno abierto: Lomo izquierdo (bg-spine) + Hoja protagonista derecha (bg-surface) */}
        <div className="grid grid-cols-1 rounded-2xl border border-subtle bg-surface lg:grid-cols-[336px_minmax(0,1fr)]">
          {/* LOMO IZQUIERDO DE IDENTIDAD Y RESUMEN EN VIVO */}
          <aside
            aria-label={`Información y resumen de ${tenant.name}`}
            className="flex flex-col rounded-t-2xl bg-spine p-5 text-spine-ink sm:p-6 lg:rounded-l-2xl lg:rounded-tr-none lg:p-5"
          >
            <div className="lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto">
              {/* Fila superior: BrandLogo con contraste AA garantizado + Indicador SSE */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <Link
                  href="/"
                  aria-label="Agenda Core — Ir al inicio"
                  className="ui-press inline-flex min-h-[44px] items-center rounded-xl border border-subtle bg-surface px-3 py-1.5 text-primary hover:border-strong"
                >
                  <BrandLogo size="sm" />
                </Link>

                <div
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                    sseState === "connected"
                      ? "border-success-border bg-success-bg text-success"
                      : "border-subtle bg-surface text-primary"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${
                      sseState === "connected"
                        ? "live-dot-pulse bg-success"
                        : "bg-border-strong"
                    }`}
                  />
                  <span>{sseLabel}</span>
                </div>
              </div>

              {/* Identidad del negocio + insignia de giro */}
              <div className="mt-4 border-t border-spine-muted/20 pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-block h-1.5 w-8 rounded-full bg-marker" />
                  <span className="inline-flex items-center rounded-full border border-spine-muted/35 px-2.5 py-0.5 text-xs font-medium text-spine-ink">
                    {nicheBadgeLabel}
                  </span>
                </div>

                <p className="mt-2 font-serif text-[1.75rem] leading-[1.12] text-spine-ink sm:text-[1.9rem]">
                  {tenant.name}
                </p>
                <p className="mt-1.5 text-[0.875rem] leading-[1.45] text-spine-muted">
                  Horarios sincronizados al instante en hora local (
                  {tenant.timezone}).
                </p>
              </div>

              {/* Controles persistentes con contraste AA sobre superficie */}
              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(true)}
                  className="ui-press inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-subtle bg-surface px-3 py-2 text-[0.875rem] font-medium text-primary hover:border-strong"
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-spine text-[0.75rem] font-bold leading-none text-spine-ink"
                  >
                    ?
                  </span>
                  <span>¿Cómo reservar?</span>
                </button>

                <ThemeSwitcher variant="compact" align="left" />

                <InstallAppButton
                  showAlways={true}
                  variant="secondary"
                  label="Instalar app"
                />
              </div>

              {/* Resumen compacto en móvil para no empujar la hoja */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-spine-muted/25 px-3.5 py-2.5 text-[0.875rem] lg:hidden">
                <span className="min-w-0 truncate font-medium text-spine-ink">
                  {confirmedSummary
                    ? `Confirmada · ${confirmedSummary.localStart}`
                    : selectedService
                      ? `${selectedService.name} · ${selectedSlot ? selectedSlot.localStart : selectedDateLabel}`
                      : "Elige un servicio para comenzar"}
                </span>
                {selectedService && !confirmedSummary ? (
                  <span className="shrink-0 font-semibold text-spine-ink tabular-nums">
                    {formatPriceMxn(selectedService.priceCents)}
                  </span>
                ) : null}
              </div>

              {/* Tarjeta completa de resumen en vivo en el lomo (escritorio) */}
              <div
                aria-labelledby="spine-summary-heading"
                className="mt-4 hidden rounded-2xl border border-spine-muted/25 p-3.5 lg:block"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2
                    id="spine-summary-heading"
                    className="text-[0.9375rem] font-semibold text-spine-ink"
                  >
                    Resumen en vivo
                  </h2>
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-marker"
                  />
                </div>

                <dl className="mt-2.5 divide-y divide-spine-muted/20 text-[0.875rem]">
                  <div className="py-2">
                    <dt className="text-spine-muted">Servicio</dt>
                    <dd className="mt-0.5 font-semibold text-spine-ink">
                      {confirmedSummary
                        ? confirmedSummary.serviceName
                        : selectedService
                          ? selectedService.name
                          : "Por seleccionar"}
                    </dd>
                    {selectedService && !confirmedSummary ? (
                      <dd className="mt-0.5 text-[0.8125rem] text-spine-muted tabular-nums">
                        {selectedService.mode === "group"
                          ? `Clase grupal · hasta ${selectedService.capacity} ${selectedService.capacity === 1 ? "lugar" : "lugares"} · ${selectedService.durationMinutes} min`
                          : `Cita individual · ${selectedService.durationMinutes} min`}
                      </dd>
                    ) : null}
                  </div>

                  {selectedResource || confirmedSummary ? (
                    <div className="py-2">
                      <dt className="text-spine-muted">Atiende</dt>
                      <dd className="mt-0.5 font-medium text-spine-ink">
                        {confirmedSummary
                          ? confirmedSummary.resourceName
                          : selectedResource?.name}
                      </dd>
                    </div>
                  ) : null}

                  <div className="py-2">
                    <dt className="text-spine-muted">Fecha</dt>
                    <dd className="mt-0.5 font-medium text-spine-ink">
                      {confirmedSummary
                        ? confirmedSummary.localDateLabel
                        : selectedDateLabel}
                    </dd>
                  </div>

                  <div className="py-2">
                    <dt className="text-spine-muted">Horario</dt>
                    <dd className="mt-0.5 font-semibold text-spine-ink tabular-nums">
                      {confirmedSummary
                        ? `${confirmedSummary.localStart} – ${confirmedSummary.localEnd}`
                        : selectedSlot
                          ? `${selectedSlot.localStart} – ${selectedSlot.localEnd}`
                          : "Por elegir"}
                    </dd>
                    {!confirmedSummary && selectedSlotSpotsBadge ? (
                      <dd className="mt-0.5 text-[0.8125rem] text-spine-muted tabular-nums">
                        {selectedSlotSpotsBadge.label}
                      </dd>
                    ) : null}
                  </div>

                  {selectedService || confirmedSummary ? (
                    <div className="flex items-baseline justify-between gap-2 pt-2.5">
                      <dt className="font-medium text-spine-muted">Tarifa</dt>
                      <dd className="text-[1.125rem] font-bold text-spine-ink tabular-nums">
                        {formatPriceMxn(
                          confirmedSummary
                            ? confirmedSummary.priceCents
                            : (selectedService?.priceCents ?? 0)
                        )}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </div>
            </div>
          </aside>

          {/* HOJA PROTAGONISTA DE AGENDA A LA DERECHA */}
          <main
            id="booking-main"
            tabIndex={-1}
            className="relative min-w-0 rounded-b-2xl bg-surface p-5 sm:p-7 lg:rounded-r-2xl lg:rounded-bl-none lg:p-9"
          >
            {/* Listón marcapáginas superior característico del cuaderno */}
            <svg
              width="28"
              height="42"
              viewBox="0 0 28 42"
              fill="none"
              aria-hidden="true"
              focusable="false"
              className="pointer-events-none absolute right-6 top-0 hidden sm:block"
            >
              <path
                d="M4 0H24V37L14 30L4 37V0Z"
                fill="var(--marker)"
                opacity="0.9"
              />
              <path
                d="M10.5 14.5L13 17L18 11.5"
                stroke="var(--bg-surface)"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>

            {/* Encabezado editorial con el único <h1> de la página */}
            <div
              className="ui-enter border-b border-subtle pb-5 sm:pr-10"
              style={enterDelay(0)}
            >
              <h1 className="font-serif text-[2rem] leading-[1.08] tracking-[-0.015em] text-primary sm:text-[2.45rem]">
                Elige tu horario
              </h1>
              <p className="mt-2 max-w-[60ch] text-[0.9375rem] leading-[1.55] text-muted sm:text-base">
                Consulta las horas libres en tiempo real y aparta tu cita o tu
                lugar en clase en pocos pasos.
              </p>
            </div>

            {confirmedSummary ? (
              <section
                aria-labelledby="booking-confirmed-heading"
                className="ui-reveal mt-7 rounded-2xl border border-success-border bg-surface p-5 sm:p-7"
              >
                <div className="flex items-start gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-success-border bg-success-bg text-success">
                    <CheckCircleIcon size={22} />
                  </span>
                  <div>
                    <h2
                      id="booking-confirmed-heading"
                      ref={confirmationHeadingRef}
                      tabIndex={-1}
                      className="font-serif text-[1.65rem] leading-[1.15] text-primary sm:text-[1.9rem]"
                    >
                      Tu reserva quedó registrada
                    </h2>
                    <p className="mt-1 text-[0.9375rem] leading-[1.5] text-muted">
                      Apartamos tu lugar en {tenant.name}. Conserva estos datos
                      como comprobante.
                    </p>
                  </div>
                </div>

                <dl className="mt-6 divide-y divide-border-subtle rounded-xl border border-subtle bg-subtle/60 px-4 py-2 sm:px-5">
                  <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center">
                    <dt className="text-[0.9375rem] text-muted">
                      Código de reserva
                    </dt>
                    <dd className="font-semibold text-primary tabular-nums">
                      {confirmedSummary.shortCode}
                    </dd>
                  </div>
                  <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center">
                    <dt className="text-[0.9375rem] text-muted">Servicio</dt>
                    <dd className="font-semibold text-primary">
                      <span>{confirmedSummary.serviceName}</span>{" "}
                      <span className="font-normal text-muted tabular-nums">
                        ({confirmedSummary.durationMinutes} min ·{" "}
                        {formatPriceMxn(confirmedSummary.priceCents)})
                      </span>
                    </dd>
                  </div>
                  <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center">
                    <dt className="text-[0.9375rem] text-muted">Modalidad</dt>
                    <dd className="font-medium text-primary tabular-nums">
                      {confirmedSummary.serviceMode === "group"
                        ? `Clase grupal · cupo hasta ${confirmedSummary.serviceCapacity} ${confirmedSummary.serviceCapacity === 1 ? "lugar" : "lugares"}`
                        : "Cita individual"}
                    </dd>
                  </div>
                  <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center">
                    <dt className="text-[0.9375rem] text-muted">
                      Especialista o espacio
                    </dt>
                    <dd className="font-medium text-primary">
                      {confirmedSummary.resourceName}
                    </dd>
                  </div>
                  <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center">
                    <dt className="text-[0.9375rem] text-muted">
                      Fecha y horario
                    </dt>
                    <dd className="font-semibold text-primary tabular-nums">
                      {confirmedSummary.localDateLabel} ·{" "}
                      {confirmedSummary.localStart} –{" "}
                      {confirmedSummary.localEnd}
                    </dd>
                  </div>
                  <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center">
                    <dt className="text-[0.9375rem] text-muted">A nombre de</dt>
                    <dd className="font-medium text-primary">
                      {confirmedSummary.booking.customerName}{" "}
                      <span className="text-muted tabular-nums">
                        ({confirmedSummary.booking.customerPhone})
                      </span>
                    </dd>
                  </div>
                  {confirmedSummary.booking.generalNote ? (
                    <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-start">
                      <dt className="text-[0.9375rem] text-muted">Nota</dt>
                      <dd className="max-w-[46ch] text-primary sm:text-right">
                        {confirmedSummary.booking.generalNote}
                      </dd>
                    </div>
                  ) : null}
                </dl>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleResetForAnotherBooking}
                    className="ui-press touch-target inline-flex items-center justify-center rounded-xl bg-accent px-5 py-3 text-base font-semibold text-accent-contrast hover:bg-accent-hover"
                  >
                    Hacer otra reserva
                  </button>
                  <Link
                    href="/"
                    className="ui-press touch-target inline-flex items-center justify-center rounded-xl border border-strong bg-surface px-4 py-3 text-base font-medium text-primary hover:border-accent hover:bg-accent-soft/50"
                  >
                    Volver al inicio
                  </Link>
                </div>
              </section>
            ) : (
              <div className="mt-6 flex flex-col gap-6">
                {conflictAlert ? (
                  <div
                    ref={conflictAlertRef}
                    role="alert"
                    tabIndex={-1}
                    className="ui-reveal rounded-2xl border border-conflict-border bg-conflict-bg p-4 text-conflict sm:p-5"
                  >
                    <div className="flex items-start gap-3">
                      <AlertCircleIcon
                        size={20}
                        className="mt-0.5 shrink-0 text-conflict"
                      />
                      <div className="min-w-0">
                        <p className="text-base font-semibold text-conflict">
                          Ese horario acaba de ocuparse
                        </p>
                        <p className="mt-1 text-[0.9375rem] leading-[1.5] text-primary">
                          {conflictAlert} Tus datos siguen guardados abajo: solo
                          elige una nueva hora libre y vuelve a confirmar.
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* Paso 1: Servicio (con <legend className="sr-only"> para no cortar el borde) */}
                <fieldset
                  style={enterDelay(40)}
                  className="ui-enter rounded-2xl border border-subtle bg-surface p-5 sm:p-6"
                >
                  <legend className="sr-only">1. Servicio</legend>

                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-subtle pb-3.5">
                    <div className="flex items-baseline gap-2.5">
                      <span
                        aria-hidden="true"
                        className="font-serif text-[1.5rem] leading-none text-accent"
                      >
                        {formatStepNumeral(1)}
                      </span>
                      <span className="text-[1.25rem] font-semibold leading-[1.3] tracking-[-0.015em] text-primary">
                        Servicio o clase
                      </span>
                    </div>
                    <span className="text-[0.8125rem] text-muted">
                      Tarifas en MXN
                    </span>
                  </div>

                  <div className="mt-4 flex flex-col gap-3">
                    {services.map((service) => {
                      const isGroup = service.mode === "group";
                      const isSelected = service.id === selectedServiceId;
                      const inputId = `service-option-${service.id}`;
                      const groupBadgeText = `Clase grupal · hasta ${service.capacity} ${service.capacity === 1 ? "lugar" : "lugares"}`;

                      return (
                        <div key={service.id} className="relative">
                          <input
                            id={inputId}
                            type="radio"
                            name="booking-service"
                            value={service.id}
                            checked={isSelected}
                            onChange={() => handleServiceChange(service.id)}
                            className="peer visually-hidden sr-only"
                          />
                          <label
                            htmlFor={inputId}
                            className={`ui-press touch-target flex cursor-pointer flex-col justify-between gap-3 rounded-xl border px-4 py-3.5 sm:flex-row sm:items-center peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus ${
                              isSelected
                                ? "border-accent bg-accent-soft text-primary"
                                : "border-strong bg-surface text-primary hover:border-accent"
                            }`}
                          >
                            <span className="flex items-start gap-3">
                              <span
                                aria-hidden="true"
                                className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                  isSelected
                                    ? "border-accent bg-accent"
                                    : "border-strong bg-surface"
                                }`}
                              >
                                {isSelected ? (
                                  <span className="h-2 w-2 rounded-full bg-accent-contrast" />
                                ) : null}
                              </span>

                              <span className="min-w-0">
                                <span className="block text-[1.0625rem] font-semibold leading-[1.35] sm:text-[1.125rem]">
                                  {service.name}
                                </span>
                                <span className="mt-1 flex flex-wrap items-center gap-2 text-[0.875rem] text-muted tabular-nums">
                                  <span className="inline-flex items-center gap-1">
                                    <ClockIcon size={15} />
                                    <span>{service.durationMinutes} min</span>
                                  </span>

                                  {isGroup ? (
                                    <span
                                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                        isSelected
                                          ? "border-accent/40 bg-surface text-primary"
                                          : "border-subtle bg-subtle text-primary"
                                      }`}
                                    >
                                      <UsersGroupIcon size={14} />
                                      <span>{groupBadgeText}</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-muted">
                                      <UserIcon size={13} />
                                      <span>Cita individual</span>
                                    </span>
                                  )}
                                </span>
                              </span>
                            </span>

                            <span className="pl-8 text-base font-bold text-primary tabular-nums sm:shrink-0 sm:pl-0">
                              {formatPriceMxn(service.priceCents)}
                            </span>
                          </label>
                        </div>
                      );
                    })}
                  </div>
                </fieldset>

                {/* Paso 2: Especialista o espacio (solo si hay más de 1 recurso, sin <legend> cortando borde) */}
                {showResourceStep ? (
                  <fieldset
                    style={enterDelay(80)}
                    className="ui-enter rounded-2xl border border-subtle bg-surface p-5 sm:p-6"
                  >
                    <legend className="sr-only">
                      2. Especialista o espacio
                    </legend>

                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-subtle pb-3.5">
                      <div className="flex items-baseline gap-2.5">
                        <span
                          aria-hidden="true"
                          className="font-serif text-[1.5rem] leading-none text-accent"
                        >
                          {formatStepNumeral(2)}
                        </span>
                        <span className="text-[1.25rem] font-semibold leading-[1.3] tracking-[-0.015em] text-primary">
                          Especialista o espacio
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {resources.map((resource) => {
                        const isSelected = resource.id === selectedResourceId;
                        const inputId = `resource-option-${resource.id}`;
                        const kindLabel =
                          resource.kind === "specialist"
                            ? "Especialista"
                            : "Espacio";

                        return (
                          <div key={resource.id} className="relative">
                            <input
                              id={inputId}
                              type="radio"
                              name="booking-resource"
                              value={resource.id}
                              checked={isSelected}
                              onChange={() => handleResourceChange(resource.id)}
                              className="peer visually-hidden sr-only"
                            />
                            <label
                              htmlFor={inputId}
                              className={`ui-press touch-target flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3.5 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus ${
                                isSelected
                                  ? "border-accent bg-accent-soft text-primary"
                                  : "border-strong bg-surface text-primary hover:border-accent"
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                  isSelected
                                    ? "border-accent bg-accent"
                                    : "border-strong bg-surface"
                                }`}
                              >
                                {isSelected ? (
                                  <span className="h-2 w-2 rounded-full bg-accent-contrast" />
                                ) : null}
                              </span>

                              <span className="min-w-0">
                                <span className="block text-[1.0625rem] font-semibold leading-[1.35] text-primary">
                                  {resource.name}
                                </span>
                                <span className="mt-0.5 inline-flex items-center gap-1 text-[0.875rem] text-muted">
                                  <UserIcon size={14} />
                                  <span>{kindLabel}</span>
                                </span>
                              </span>
                            </label>
                          </div>
                        );
                      })}
                    </div>
                  </fieldset>
                ) : null}

                {/* Paso 3: Calendario mensual táctil y horarios disponibles */}
                <section
                  aria-labelledby="step-schedule-heading"
                  style={enterDelay(showResourceStep ? 120 : 80)}
                  className="ui-enter rounded-2xl border border-subtle bg-surface p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-subtle pb-3.5">
                    <div className="flex items-baseline gap-2.5">
                      <span
                        aria-hidden="true"
                        className="font-serif text-[1.5rem] leading-none text-accent"
                      >
                        {formatStepNumeral(scheduleStepNumber)}
                      </span>
                      <h2
                        id="step-schedule-heading"
                        className="text-[1.25rem] font-semibold leading-[1.3] tracking-[-0.015em] text-primary"
                      >
                        Fecha y horarios disponibles
                      </h2>
                    </div>
                    <span className="text-[0.8125rem] text-muted">
                      Hora local ({tenant.timezone})
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(285px,330px)_minmax(0,1fr)] xl:items-start">
                    {/* Hoja de calendario mensual táctil */}
                    <MonthCalendarPicker
                      selectedDate={selectedDate}
                      minDate={initialDate}
                      todayDate={initialDate}
                      onSelectDate={handleDateChange}
                    />

                    {/* Hoja del día seleccionado y horarios libres */}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
                        <div className="flex items-center gap-2">
                          <CalendarIcon
                            size={18}
                            className="shrink-0 text-accent"
                          />
                          <p className="font-serif text-[1.45rem] leading-tight text-primary sm:text-[1.6rem]">
                            {selectedDateLabel}
                          </p>
                        </div>

                        {!isLoadingSlots && !slotsError ? (
                          <span className="rounded-full border border-subtle bg-subtle px-2.5 py-0.5 text-xs font-medium text-muted tabular-nums">
                            {slots.length === 0
                              ? "Sin horarios"
                              : `${slots.length} ${slots.length === 1 ? "horario libre" : "horarios libres"}`}
                          </span>
                        ) : null}
                      </div>

                      {realtimeNotice ? (
                        <div
                          role="alert"
                          className="ui-reveal mt-4 rounded-xl border border-conflict-border bg-conflict-bg p-4 text-conflict"
                        >
                          <div className="flex items-start gap-2.5">
                            <AlertCircleIcon
                              size={19}
                              className="mt-0.5 shrink-0 text-conflict"
                            />
                            <p className="text-[0.9375rem] font-medium leading-[1.5] text-primary">
                              {realtimeNotice}
                            </p>
                          </div>
                        </div>
                      ) : null}

                      {slotSelectionError ? (
                        <div
                          role="alert"
                          className="ui-reveal mt-4 rounded-xl border border-conflict-border bg-conflict-bg p-3.5 text-conflict"
                        >
                          <div className="flex items-center gap-2.5">
                            <AlertCircleIcon
                              size={18}
                              className="shrink-0 text-conflict"
                            />
                            <p className="text-[0.9375rem] font-medium text-conflict">
                              {slotSelectionError}
                            </p>
                          </div>
                        </div>
                      ) : null}

                      <div
                        ref={slotsSectionRef}
                        tabIndex={-1}
                        aria-busy={isLoadingSlots}
                        className="mt-4"
                      >
                        {isLoadingSlots ? (
                          <div
                            inert={true}
                            aria-hidden="true"
                            className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
                          >
                            {Array.from({ length: SKELETON_SLOT_COUNT }).map(
                              (_, index) => (
                                <div
                                  key={index}
                                  className="skeleton-pulse min-h-[52px] rounded-xl"
                                />
                              )
                            )}
                          </div>
                        ) : slotsError ? (
                          <div
                            role="alert"
                            className="ui-reveal rounded-xl border border-conflict-border bg-conflict-bg p-4 text-conflict"
                          >
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                              <div className="flex items-start gap-2.5">
                                <AlertCircleIcon
                                  size={19}
                                  className="mt-0.5 shrink-0 text-conflict"
                                />
                                <p className="text-[0.9375rem] leading-[1.5] text-primary">
                                  {slotsError}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  void fetchAvailability({
                                    serviceId: selectedServiceId,
                                    resourceId: selectedResourceId,
                                    date: selectedDate,
                                    announceResult: true
                                  })
                                }
                                className="ui-press touch-target inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-strong bg-surface px-4 py-2.5 text-sm font-semibold text-primary hover:border-accent hover:bg-accent-soft/60"
                              >
                                <RefreshIcon size={16} />
                                <span>Reintentar</span>
                              </button>
                            </div>
                          </div>
                        ) : slots.length === 0 ? (
                          <div className="ui-reveal rounded-xl border border-subtle bg-subtle p-5">
                            <p className="text-base font-semibold text-primary">
                              No quedan horarios libres en esta fecha
                            </p>
                            <p className="mt-1 text-[0.9375rem] leading-[1.5] text-muted">
                              Prueba con el siguiente día en el calendario para
                              revisar nuevos espacios disponibles.
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                handleDateChange(
                                  addDaysToIsoDate(selectedDate, 1)
                                )
                              }
                              className="ui-press touch-target mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl border border-strong bg-surface px-4 py-2.5 text-sm font-semibold text-primary hover:border-accent hover:bg-accent-soft/60"
                            >
                              <span>Ver el día siguiente</span>
                              <ChevronRightIcon size={16} />
                            </button>
                          </div>
                        ) : (
                          <div
                            className={`grid gap-2.5 ${
                              selectedService?.mode === "group"
                                ? "grid-cols-1 sm:grid-cols-2"
                                : "grid-cols-2 sm:grid-cols-3"
                            }`}
                          >
                            {slots.map((slot) => {
                              const isSelected =
                                selectedSlot?.startAt === slot.startAt &&
                                selectedSlot?.endAt === slot.endAt;
                              const spotsBadge = formatGroupSlotSpots(
                                slot.remainingSpots,
                                slot.capacity
                              );

                              return (
                                <button
                                  key={slot.startAt}
                                  type="button"
                                  data-slot-option="true"
                                  aria-pressed={isSelected}
                                  onClick={() => handleSelectSlot(slot)}
                                  className={`ui-press touch-target flex min-h-[50px] flex-col items-center justify-center rounded-xl border px-3.5 py-2.5 tabular-nums ${
                                    isSelected
                                      ? "border-accent bg-accent text-accent-contrast"
                                      : "border-strong bg-surface text-primary hover:border-accent hover:bg-accent-soft/60"
                                  }`}
                                >
                                  <span className="text-base font-semibold">
                                    {slot.localStart}
                                  </span>
                                  {spotsBadge ? (
                                    <span
                                      className={`mt-0.5 inline-flex items-center gap-1.5 text-xs font-medium ${
                                        isSelected
                                          ? "text-accent-contrast"
                                          : spotsBadge.isLow
                                            ? "font-semibold text-primary"
                                            : "text-muted"
                                      }`}
                                    >
                                      {spotsBadge.isLow ? (
                                        <span
                                          aria-hidden="true"
                                          className={`h-1.5 w-1.5 rounded-full ${
                                            isSelected
                                              ? "bg-accent-contrast"
                                              : "bg-marker"
                                          }`}
                                        />
                                      ) : null}
                                      <span>{spotsBadge.label}</span>
                                    </span>
                                  ) : null}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </section>

                {/* Paso 4: Tus datos */}
                <section
                  aria-labelledby="step-details-heading"
                  style={enterDelay(showResourceStep ? 160 : 120)}
                  className="ui-enter rounded-2xl border border-subtle bg-surface p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-subtle pb-3.5">
                    <div className="flex items-baseline gap-2.5">
                      <span
                        aria-hidden="true"
                        className="font-serif text-[1.5rem] leading-none text-accent"
                      >
                        {formatStepNumeral(detailsStepNumber)}
                      </span>
                      <h2
                        id="step-details-heading"
                        className="text-[1.25rem] font-semibold leading-[1.3] tracking-[-0.015em] text-primary"
                      >
                        Tus datos para apartar
                      </h2>
                    </div>
                  </div>

                  {submitErrorAlert ? (
                    <div
                      ref={submitErrorRef}
                      role="alert"
                      tabIndex={-1}
                      className="ui-reveal mt-4 rounded-xl border border-conflict-border bg-conflict-bg p-4 text-conflict"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertCircleIcon
                          size={19}
                          className="mt-0.5 shrink-0 text-conflict"
                        />
                        <p className="text-[0.9375rem] leading-[1.5] text-primary">
                          {submitErrorAlert}
                        </p>
                      </div>
                    </div>
                  ) : null}

                  <form
                    noValidate
                    onSubmit={(e) => void handleSubmit(e)}
                    className="mt-4 flex flex-col gap-5"
                  >
                    <div>
                      <label
                        htmlFor="customer-name"
                        className="block text-base font-medium text-primary"
                      >
                        Tu nombre
                      </label>
                      <input
                        ref={customerNameInputRef}
                        id="customer-name"
                        name="customerName"
                        type="text"
                        autoComplete="name"
                        enterKeyHint="next"
                        maxLength={MAX_CUSTOMER_NAME_LENGTH}
                        value={customerName}
                        aria-invalid={
                          fieldErrors.customerName ? "true" : "false"
                        }
                        aria-describedby={
                          fieldErrors.customerName
                            ? "customer-name-error"
                            : undefined
                        }
                        onCompositionStart={handleNameCompositionStart}
                        onCompositionEnd={handleNameCompositionEnd}
                        onBeforeInput={handleNameBeforeInput}
                        onChange={handleNameChange}
                        onBlur={handleNameBlur}
                        className="touch-target mt-1.5 block w-full rounded-[var(--radius-sm)] border border-strong bg-surface px-3.5 py-2.5 text-base text-primary"
                      />
                      {fieldErrors.customerName ? (
                        <p
                          id="customer-name-error"
                          className="mt-1.5 flex items-center gap-1.5 text-[0.875rem] font-medium text-conflict"
                        >
                          <AlertCircleIcon size={16} className="shrink-0" />
                          <span>{fieldErrors.customerName}</span>
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor="customer-phone"
                        className="block text-base font-medium text-primary"
                      >
                        Teléfono
                      </label>
                      <p
                        id="customer-phone-hint"
                        className="mt-0.5 text-[0.8125rem] leading-[1.45] text-muted"
                      >
                        Solo números, sin código de país.
                      </p>
                      <div className="mt-1.5 flex items-stretch gap-2">
                        <label
                          htmlFor="customer-phone-country"
                          className="sr-only"
                        >
                          Código de país
                        </label>
                        <CountryCodeSelect
                          id="customer-phone-country"
                          value={phoneCountryIso}
                          onChange={handlePhoneCountryChange}
                          disabled={isSubmitting}
                          hasError={Boolean(fieldErrors.customerPhone)}
                        />
                        <input
                          ref={customerPhoneInputRef}
                          id="customer-phone"
                          name="customerPhone"
                          type="tel"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          autoComplete="tel-national"
                          enterKeyHint="next"
                          placeholder="5500000101"
                          maxLength={maxLocalPhoneDigits}
                          value={localPhone}
                          aria-invalid={
                            fieldErrors.customerPhone ? "true" : "false"
                          }
                          aria-describedby={phoneDescribedBy}
                          onBeforeInput={handlePhoneBeforeInput}
                          onPaste={handlePhonePaste}
                          onChange={handlePhoneChange}
                          onBlur={() =>
                            handleFieldBlur(
                              "customerPhone",
                              composeE164Phone(
                                selectedCountry.dialCode,
                                localPhone
                              )
                            )
                          }
                          className="touch-target block min-w-0 flex-1 rounded-[var(--radius-sm)] border border-strong bg-surface px-3.5 py-2.5 text-base text-primary tabular-nums placeholder:text-muted"
                        />
                      </div>
                      {fieldErrors.customerPhone ? (
                        <p
                          id="customer-phone-error"
                          className="mt-1.5 flex items-center gap-1.5 text-[0.875rem] font-medium text-conflict"
                        >
                          <AlertCircleIcon size={16} className="shrink-0" />
                          <span>{fieldErrors.customerPhone}</span>
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <label
                          htmlFor="general-note"
                          className="block text-base font-medium text-primary"
                        >
                          Motivo general o nota (opcional)
                        </label>
                        <span className="text-[0.8125rem] text-muted tabular-nums">
                          {generalNote.trim().length}/160
                        </span>
                      </div>
                      <p
                        id="general-note-hint"
                        className="mt-0.5 text-[0.8125rem] leading-[1.45] text-muted"
                      >
                        Escribe un motivo breve (por ejemplo, primera visita o
                        seguimiento), sin incluir diagnósticos ni datos médicos.
                      </p>
                      <textarea
                        ref={generalNoteInputRef}
                        id="general-note"
                        name="generalNote"
                        rows={2}
                        enterKeyHint="done"
                        value={generalNote}
                        aria-invalid={
                          fieldErrors.generalNote ? "true" : "false"
                        }
                        aria-describedby={noteDescribedBy}
                        onChange={(e) => {
                          const next = e.target.value;
                          setGeneralNote(next);
                          setTouchedFields((prev) => ({
                            ...prev,
                            generalNote: true
                          }));
                          clearFieldError("generalNote");
                        }}
                        onBlur={(e) =>
                          handleFieldBlur("generalNote", e.target.value)
                        }
                        className="mt-1.5 block w-full rounded-[var(--radius-sm)] border border-strong bg-surface px-3.5 py-2.5 text-base text-primary"
                      />
                      {fieldErrors.generalNote ? (
                        <p
                          id="general-note-error"
                          className="mt-1.5 flex items-center gap-1.5 text-[0.875rem] font-medium text-conflict"
                        >
                          <AlertCircleIcon size={16} className="shrink-0" />
                          <span>{fieldErrors.generalNote}</span>
                        </p>
                      ) : null}
                    </div>

                    {/* Resumen previo al envío en pantallas móviles */}
                    <div className="rounded-xl border border-subtle bg-subtle p-4 lg:hidden">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-primary">
                            {selectedService
                              ? selectedService.name
                              : "Servicio por elegir"}
                          </p>
                          <p className="mt-0.5 text-[0.875rem] text-muted tabular-nums">
                            {selectedDateLabel} ·{" "}
                            {selectedSlot
                              ? `${selectedSlot.localStart} – ${selectedSlot.localEnd}`
                              : "Horario por elegir"}
                          </p>
                          {selectedSlotSpotsBadge ? (
                            <p className="mt-0.5 text-xs font-medium text-primary tabular-nums">
                              {selectedSlotSpotsBadge.label}
                            </p>
                          ) : null}
                        </div>
                        {selectedService ? (
                          <span className="shrink-0 text-base font-bold text-primary tabular-nums">
                            {formatPriceMxn(selectedService.priceCents)}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Aviso breve de privacidad y recordatorios por WhatsApp */}
                    <p className="rounded-xl border border-subtle bg-canvas/75 px-3.5 py-3 text-[0.8125rem] leading-[1.5] text-muted">
                      Usaremos tu teléfono únicamente para enviarte la
                      confirmación y recordatorios de tu reserva por WhatsApp.
                      Al confirmar aceptas nuestro{" "}
                      <Link
                        href="/privacidad"
                        className="font-medium text-accent underline decoration-accent/45 underline-offset-4 hover:decoration-accent"
                      >
                        Aviso de privacidad
                      </Link>{" "}
                      y los{" "}
                      <Link
                        href="/terminos"
                        className="font-medium text-accent underline decoration-accent/45 underline-offset-4 hover:decoration-accent"
                      >
                        Términos de uso
                      </Link>
                      .
                    </p>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="ui-press touch-target inline-flex min-h-[50px] w-full items-center justify-center rounded-xl bg-accent px-5 py-3.5 text-base font-semibold text-accent-contrast hover:bg-accent-hover disabled:cursor-wait disabled:bg-accent-hover"
                    >
                      {isSubmitting ? "Reservando..." : "Confirmar reserva"}
                    </button>
                  </form>
                </section>
              </div>
            )}
          </main>
        </div>

        <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 px-1 text-[0.8125rem] text-muted">
          <p>
            Agenda operada con{" "}
            <Link
              href="/"
              className="font-medium text-primary underline decoration-border-strong underline-offset-4 hover:text-accent hover:decoration-accent"
            >
              Agenda Core
            </Link>
            .
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/privacidad"
              className="font-medium text-primary underline decoration-border-strong underline-offset-4 hover:text-accent hover:decoration-accent"
            >
              Privacidad
            </Link>
            <span aria-hidden="true">·</span>
            <Link
              href="/terminos"
              className="font-medium text-primary underline decoration-border-strong underline-offset-4 hover:text-accent hover:decoration-accent"
            >
              Términos
            </Link>
          </div>
        </footer>
      </div>

      {/* Diálogo modal nativo de ayuda en 3 pasos */}
      <BookingHelpDialog
        open={isHelpOpen}
        businessName={tenant.name}
        onClose={() => setIsHelpOpen(false)}
      />
    </div>
  );
}
