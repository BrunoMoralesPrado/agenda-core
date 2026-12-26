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
import { formatInTimeZone, localDateTimeToUtc } from "@agenda-core/core";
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
  formatPriceMxn,
  getUpcomingLocalDates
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
import { CountryCodeSelect } from "./CountryCodeSelect";
import {
  AlertCircleIcon,
  CalendarIcon,
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  RefreshIcon,
  UserIcon
} from "./icons";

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
  readonly durationMinutes: number;
  readonly priceCents: number;
  readonly resourceName: string;
  readonly localDateLabel: string;
  readonly localStart: string;
  readonly localEnd: string;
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
  const showResourceStep = resources.length > 1;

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

  const upcomingDates = useMemo(() => {
    const anchorUtcNoon = localDateTimeToUtc(
      initialDate,
      "12:00",
      tenant.timezone
    );
    return getUpcomingLocalDates(tenant.timezone, 7, anchorUtcNoon);
  }, [initialDate, tenant.timezone]);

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
          const stillAvailable = nextSlots.some(
            (item) =>
              item.startAt === current.startAt && item.endAt === current.endAt
          );
          return stillAvailable ? current : null;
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
      if (!(rawEvent instanceof MessageEvent) || typeof rawEvent.data !== "string") {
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

      if (event.type === "slot_released") {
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
    if (!targetService || targetService.mode === "group") {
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

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-primary">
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

      <header className="border-b border-subtle bg-surface">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <Link
              href="/"
              className="ui-press touch-target inline-flex shrink-0 items-center gap-1 rounded-xl border border-strong bg-surface px-3 py-2 text-sm font-medium text-primary hover:border-accent hover:bg-accent-soft/60"
            >
              <ChevronLeftIcon size={17} />
              <span>Inicio</span>
            </Link>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-base font-semibold tracking-tight text-primary sm:text-lg">
                  {tenant.name}
                </span>
                <span className="inline-flex items-center rounded-full border border-subtle bg-subtle px-2.5 py-0.5 text-xs font-medium text-muted">
                  {nicheBadgeLabel}
                </span>
              </div>
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${
              sseState === "connected"
                ? "border-success-border bg-success-bg text-success"
                : "border-subtle bg-subtle text-muted"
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
      </header>

      <main
        id="booking-main"
        tabIndex={-1}
        className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        <div className="ui-enter" style={enterDelay(0)}>
          <h1 className="text-[1.75rem] font-bold leading-[1.2] tracking-[-0.025em] text-primary sm:text-[2rem]">
            Elige tu horario
          </h1>
          <p className="mt-2 max-w-[65ch] text-base leading-[1.55] text-muted">
            Consulta la disponibilidad actualizada al instante y aparta tu lugar en
            pocos pasos.
          </p>
        </div>

        {confirmedSummary ? (
          <section
            aria-labelledby="booking-confirmed-heading"
            className="ui-reveal mt-8 max-w-2xl rounded-2xl border border-success-border bg-surface p-6 sm:p-8"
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
                  className="text-[1.375rem] font-semibold leading-[1.3] tracking-[-0.015em] text-primary"
                >
                  Tu reserva quedó registrada
                </h2>
                <p className="mt-1 text-[0.9375rem] leading-[1.5] text-muted">
                  Apartamos tu horario en {tenant.name}. Guarda estos datos como
                  referencia.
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
                  {confirmedSummary.serviceName}{" "}
                  <span className="font-normal text-muted tabular-nums">
                    ({confirmedSummary.durationMinutes} min ·{" "}
                    {formatPriceMxn(confirmedSummary.priceCents)})
                  </span>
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
                <dt className="text-[0.9375rem] text-muted">Fecha y horario</dt>
                <dd className="font-semibold text-primary tabular-nums">
                  {confirmedSummary.localDateLabel} ·{" "}
                  {confirmedSummary.localStart} – {confirmedSummary.localEnd}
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
          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
            <div className="flex flex-col gap-6">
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

              {/* Paso 1: Servicio */}
              <fieldset
                style={enterDelay(40)}
                className="ui-enter rounded-2xl border border-subtle bg-surface p-5 sm:p-6"
              >
                <legend className="px-1 text-[1.375rem] font-semibold leading-[1.3] tracking-[-0.015em] text-primary">
                  1. Servicio
                </legend>
                <div className="mt-3 flex flex-col gap-3">
                  {services.map((service) => {
                    const isGroup = service.mode === "group";
                    const isSelected =
                      !isGroup && service.id === selectedServiceId;
                    const inputId = `service-option-${service.id}`;

                    return (
                      <div key={service.id} className="relative">
                        <input
                          id={inputId}
                          type="radio"
                          name="booking-service"
                          value={service.id}
                          checked={isSelected}
                          disabled={isGroup}
                          onChange={() => handleServiceChange(service.id)}
                          className="peer visually-hidden sr-only"
                        />
                        <label
                          htmlFor={inputId}
                          aria-disabled={isGroup ? "true" : undefined}
                          className={`ui-press touch-target flex items-center justify-between gap-4 rounded-xl border px-4 py-3.5 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus ${
                            isGroup
                              ? "cursor-not-allowed border-subtle bg-subtle text-muted"
                              : isSelected
                                ? "cursor-pointer border-accent bg-accent-soft text-primary"
                                : "cursor-pointer border-strong bg-surface text-primary hover:border-accent"
                          }`}
                        >
                          <span className="flex items-start gap-3">
                            <span
                              aria-hidden="true"
                              className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                isGroup
                                  ? "border-strong bg-surface"
                                  : isSelected
                                    ? "border-accent bg-accent"
                                    : "border-strong bg-surface"
                              }`}
                            >
                              {isSelected ? (
                                <span className="h-2 w-2 rounded-full bg-accent-contrast" />
                              ) : null}
                            </span>

                            <span className="min-w-0">
                              <span className="block text-[1.125rem] font-semibold leading-[1.4]">
                                {service.name}
                              </span>
                              <span className="mt-0.5 inline-flex items-center gap-1.5 text-[0.9375rem] text-muted tabular-nums">
                                <ClockIcon size={15} />
                                <span>{service.durationMinutes} min</span>
                              </span>
                            </span>
                          </span>

                          <span className="flex shrink-0 flex-col items-end gap-1">
                            <span className="text-base font-semibold tabular-nums">
                              {formatPriceMxn(service.priceCents)}
                            </span>
                            {isGroup ? (
                              <span className="inline-flex items-center rounded-full border border-subtle bg-surface px-2.5 py-0.5 text-xs font-semibold text-muted">
                                Próximamente
                              </span>
                            ) : null}
                          </span>
                        </label>
                      </div>
                    );
                  })}
                </div>
              </fieldset>

              {/* Paso 2: Especialista o espacio (solo si hay más de 1 recurso) */}
              {showResourceStep ? (
                <fieldset
                  style={enterDelay(80)}
                  className="ui-enter rounded-2xl border border-subtle bg-surface p-5 sm:p-6"
                >
                  <legend className="px-1 text-[1.375rem] font-semibold leading-[1.3] tracking-[-0.015em] text-primary">
                    2. Especialista o espacio
                  </legend>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                            className={`ui-press touch-target flex items-center gap-3 rounded-xl border px-4 py-3.5 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus ${
                              isSelected
                                ? "cursor-pointer border-accent bg-accent-soft text-primary"
                                : "cursor-pointer border-strong bg-surface text-primary hover:border-accent"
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

              {/* Paso 3: Fecha y horarios disponibles */}
              <section
                aria-labelledby="step-schedule-heading"
                style={enterDelay(showResourceStep ? 120 : 80)}
                className="ui-enter rounded-2xl border border-subtle bg-surface p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2
                    id="step-schedule-heading"
                    className="text-[1.375rem] font-semibold leading-[1.3] tracking-[-0.015em] text-primary"
                  >
                    {scheduleStepNumber}. Fecha y horarios disponibles
                  </h2>
                  <span className="text-[0.8125rem] text-muted">
                    Hora local ({tenant.timezone})
                  </span>
                </div>

                {/* Tira horizontal de 7 días */}
                <div
                  role="group"
                  aria-label="Próximos 7 días"
                  className="mt-4 flex gap-2 overflow-x-auto pb-2"
                >
                  {upcomingDates.map((day) => {
                    const isSelected = day.isoDate === selectedDate;
                    return (
                      <button
                        key={day.isoDate}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleDateChange(day.isoDate)}
                        className={`ui-press touch-target flex min-h-[56px] min-w-[76px] shrink-0 flex-col items-center justify-center rounded-xl border px-3 py-2 text-center ${
                          isSelected
                            ? "border-accent bg-accent text-accent-contrast"
                            : "border-strong bg-surface text-primary hover:border-accent hover:bg-accent-soft/50"
                        }`}
                      >
                        <span
                          className={`text-xs font-medium ${
                            isSelected ? "text-accent-contrast" : "text-muted"
                          }`}
                        >
                          {day.relativeLabel ?? day.weekdayLabel}
                        </span>
                        <span className="mt-0.5 text-base font-bold leading-tight tabular-nums">
                          {day.dayNumber}
                        </span>
                        <span
                          className={`text-xs ${
                            isSelected ? "text-accent-contrast" : "text-muted"
                          }`}
                        >
                          {day.monthLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Selector nativo de fecha */}
                <div className="mt-4 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 text-[0.9375rem] font-medium text-primary">
                    <CalendarIcon size={17} className="text-accent" />
                    <span>{selectedDateLabel}</span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <label
                      htmlFor="booking-date"
                      className="text-[0.9375rem] font-medium text-primary"
                    >
                      Otra fecha
                    </label>
                    <input
                      id="booking-date"
                      type="date"
                      min={initialDate}
                      value={selectedDate}
                      onChange={(e) => {
                        if (e.target.value) {
                          handleDateChange(e.target.value);
                        }
                      }}
                      className="touch-target rounded-xl border border-strong bg-surface px-3 py-2 text-base text-primary tabular-nums"
                    />
                  </div>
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

                {/* Área de horarios / skeleton / estados vacíos y error */}
                <div
                  ref={slotsSectionRef}
                  tabIndex={-1}
                  aria-busy={isLoadingSlots}
                  className="mt-5"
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
                            className="skeleton-pulse min-h-[48px] rounded-xl"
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
                        Prueba con el siguiente día para ver nuevos espacios
                        disponibles.
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          handleDateChange(addDaysToIsoDate(selectedDate, 1))
                        }
                        className="ui-press touch-target mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl border border-strong bg-surface px-4 py-2.5 text-sm font-semibold text-primary hover:border-accent hover:bg-accent-soft/60"
                      >
                        <span>Ver el día siguiente</span>
                        <ChevronRightIcon size={16} />
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {slots.map((slot) => {
                        const isSelected =
                          selectedSlot?.startAt === slot.startAt &&
                          selectedSlot?.endAt === slot.endAt;

                        return (
                          <button
                            key={slot.startAt}
                            type="button"
                            data-slot-option="true"
                            aria-pressed={isSelected}
                            onClick={() => handleSelectSlot(slot)}
                            className={`ui-press touch-target flex min-h-[48px] items-center justify-center rounded-xl border px-3 py-2.5 text-base font-semibold tabular-nums ${
                              isSelected
                                ? "border-accent bg-accent text-accent-contrast"
                                : "border-strong bg-surface text-primary hover:border-accent hover:bg-accent-soft/60"
                            }`}
                          >
                            {slot.localStart}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>

              {/* Paso 4: Tus datos */}
              <section
                aria-labelledby="step-details-heading"
                style={enterDelay(showResourceStep ? 160 : 120)}
                className="ui-enter rounded-2xl border border-subtle bg-surface p-5 sm:p-6"
              >
                <h2
                  id="step-details-heading"
                  className="text-[1.375rem] font-semibold leading-[1.3] tracking-[-0.015em] text-primary"
                >
                  {detailsStepNumber}. Tus datos
                </h2>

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
                      aria-invalid={fieldErrors.generalNote ? "true" : "false"}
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

                  {/* Barra compacta de resumen en móvil antes del botón de envío */}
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
                      </div>
                      {selectedService ? (
                        <span className="shrink-0 text-base font-bold text-primary tabular-nums">
                          {formatPriceMxn(selectedService.priceCents)}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="ui-press touch-target inline-flex w-full items-center justify-center rounded-xl bg-accent px-5 py-3.5 text-base font-semibold text-accent-contrast hover:bg-accent-hover disabled:cursor-wait disabled:bg-accent-hover"
                  >
                    {isSubmitting ? "Reservando..." : "Confirmar reserva"}
                  </button>
                </form>
              </section>
            </div>

            {/* Resumen lateral fijo en escritorio */}
            <aside
              aria-labelledby="booking-summary-heading"
              style={enterDelay(140)}
              className="ui-enter hidden lg:sticky lg:top-6 lg:block"
            >
              <div className="rounded-2xl border border-subtle bg-surface p-5">
                <h2
                  id="booking-summary-heading"
                  className="text-lg font-semibold leading-[1.35] text-primary"
                >
                  Resumen de tu reserva
                </h2>

                <dl className="mt-4 divide-y divide-border-subtle text-[0.9375rem]">
                  <div className="py-3">
                    <dt className="text-muted">Espacio</dt>
                    <dd className="mt-0.5 font-semibold text-primary">
                      {tenant.name}
                    </dd>
                  </div>

                  <div className="py-3">
                    <dt className="text-muted">Servicio</dt>
                    <dd className="mt-0.5 font-semibold text-primary">
                      {selectedService
                        ? selectedService.name
                        : "Por seleccionar"}
                    </dd>
                    {selectedService ? (
                      <dd className="mt-0.5 text-sm text-muted tabular-nums">
                        {selectedService.durationMinutes} min
                      </dd>
                    ) : null}
                  </div>

                  {selectedResource ? (
                    <div className="py-3">
                      <dt className="text-muted">Atiende</dt>
                      <dd className="mt-0.5 font-medium text-primary">
                        {selectedResource.name}
                      </dd>
                    </div>
                  ) : null}

                  <div className="py-3">
                    <dt className="text-muted">Fecha</dt>
                    <dd className="mt-0.5 font-medium text-primary">
                      {selectedDateLabel}
                    </dd>
                  </div>

                  <div className="py-3">
                    <dt className="text-muted">Horario</dt>
                    <dd className="mt-0.5 font-semibold text-primary tabular-nums">
                      {selectedSlot
                        ? `${selectedSlot.localStart} – ${selectedSlot.localEnd}`
                        : "Por elegir"}
                    </dd>
                  </div>

                  {selectedService ? (
                    <div className="flex items-baseline justify-between gap-2 pt-3.5">
                      <dt className="font-medium text-muted">Tarifa</dt>
                      <dd className="text-lg font-bold text-primary tabular-nums">
                        {formatPriceMxn(selectedService.priceCents)}
                      </dd>
                    </div>
                  ) : null}
                </dl>

                <p className="mt-4 rounded-xl bg-subtle px-3 py-2.5 text-[0.8125rem] leading-[1.45] text-muted">
                  Disponibilidad sincronizada en tiempo real ({tenant.timezone}
                  ).
                </p>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
