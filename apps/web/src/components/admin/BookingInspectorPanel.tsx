"use client";

import {
  adminBookingItemSchema,
  adminCreateBookingInputSchema,
  generalNoteSchema,
  type AdminBookingItem,
  type AdminResource,
  type AdminService
} from "@agenda-core/api";
import {
  formatInTimeZone,
  isValidIsoDate,
  localDateTimeToUtc
} from "@agenda-core/core";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type CompositionEvent,
  type FocusEvent,
  type FormEvent,
  type PointerEvent,
  type SyntheticEvent
} from "react";
import {
  composeE164Phone,
  extractCountryAndLocalPhone,
  getMaxLocalPhoneDigits,
  isAllowedNameInsertion,
  isAllowedPhoneInsertion,
  isValidCustomerNameCharacters,
  sanitizeCustomerName,
  sanitizePhoneDigits
} from "../../lib/booking-input";
import {
  DEFAULT_COUNTRY_ISO,
  findCountryByPhonePrefix,
  getCountryByIso
} from "../../lib/country-calling-codes";
import { CountryCodeSelect } from "../booking/CountryCodeSelect";
import {
  formatBookingStatusLabel,
  formatLocalDateLabel,
  formatPriceMxn,
  formatServiceModeLabel,
  formatShortDateLabel,
  getBookingStatusBadgeClass,
  parseApiErrorMessage
} from "./admin-format";
import {
  AlertCircleIcon,
  BanIcon,
  CalendarIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ClockIcon,
  CloseIcon,
  CopyIcon,
  MessageCircleIcon,
  PhoneIcon,
  PlusIcon,
  UserIcon,
  UsersGroupIcon
} from "./admin-icons";
import { ConfirmActionDialog } from "./ConfirmActionDialog";

export type InspectorMode = "idle" | "create" | "detail";

export interface ManualBookingDraftSeed {
  readonly dateIso: string;
  readonly timeHm: string;
  readonly resourceId?: string;
}

export interface BookingInspectorPanelProps {
  readonly tenantSlug: string;
  readonly tenantName?: string;
  readonly timezone: string;
  readonly todayIso: string;
  readonly anchorDate: string;
  readonly mode: InspectorMode;
  readonly isMobileOpen: boolean;
  readonly selectedBooking: AdminBookingItem | null;
  readonly draftSeed: ManualBookingDraftSeed;
  readonly resources: readonly AdminResource[];
  readonly services: readonly AdminService[];
  readonly isConfirming: boolean;
  readonly isCancelling: boolean;
  readonly onRequestStartCreate: (seed?: Partial<ManualBookingDraftSeed>) => void;
  readonly onCloseMobile: () => void;
  readonly onCloseInspector: () => void;
  readonly onBookingCreated: (booking: AdminBookingItem) => void;
  readonly onConfirmBooking: (booking: AdminBookingItem) => Promise<void>;
  readonly onCancelBooking: (booking: AdminBookingItem) => Promise<void>;
  readonly onAnnounce: (message: string) => void;
}

export function buildWhatsAppDirectUrl(
  phoneE164: string,
  message: string
): string | null {
  const digits = phoneE164.replace(/\D/g, "");
  if (digits.length < 8) {
    return null;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

type ManualFieldName =
  | "serviceId"
  | "resourceId"
  | "dateIso"
  | "timeHm"
  | "customerName"
  | "customerPhone"
  | "generalNote";

type ManualFieldErrors = Partial<Record<ManualFieldName, string>>;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/u;
const E164_PATTERN = /^\+[1-9]\d{7,14}$/u;
const MAX_NAME_LEN = 120;
const MS_PER_MINUTE = 60_000;

function isPointerOutsideDialog(
  clientX: number,
  clientY: number,
  dialog: HTMLDialogElement
): boolean {
  const rect = dialog.getBoundingClientRect();
  return (
    clientX < rect.left ||
    clientX > rect.right ||
    clientY < rect.top ||
    clientY > rect.bottom
  );
}

export function BookingInspectorPanel({
  tenantSlug,
  tenantName,
  timezone,
  todayIso,
  anchorDate,
  mode,
  isMobileOpen,
  selectedBooking,
  draftSeed,
  resources,
  services,
  isConfirming,
  isCancelling,
  onRequestStartCreate,
  onCloseMobile,
  onCloseInspector,
  onBookingCreated,
  onConfirmBooking,
  onCancelBooking,
  onAnnounce
}: BookingInspectorPanelProps) {
  const [isDesktopXl, setIsDesktopXl] = useState<boolean>(true);
  const mobileDialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef<boolean>(false);
  const mobileTitleId = useId();

  const activeResources = useMemo(
    () => resources.filter((item) => item.isActive),
    [resources]
  );

  // Manual form state
  const [serviceId, setServiceId] = useState<string>(
    () => services[0]?.id ?? ""
  );
  const [resourceId, setResourceId] = useState<string>(
    () => draftSeed.resourceId ?? activeResources[0]?.id ?? ""
  );
  const [dateIso, setDateIso] = useState<string>(draftSeed.dateIso);
  const [timeHm, setTimeHm] = useState<string>(draftSeed.timeHm);
  const [initialStatus, setInitialStatus] = useState<"confirmed" | "pending">(
    "confirmed"
  );
  const [customerName, setCustomerName] = useState<string>("");
  const [phoneCountryIso, setPhoneCountryIso] =
    useState<string>(DEFAULT_COUNTRY_ISO);
  const [localPhone, setLocalPhone] = useState<string>("");
  const [generalNote, setGeneralNote] = useState<string>("");

  const [touched, setTouched] = useState<
    Partial<Record<ManualFieldName, boolean>>
  >({});
  const [hasSubmitted, setHasSubmitted] = useState<boolean>(false);
  const [fieldErrors, setFieldErrors] = useState<ManualFieldErrors>({});
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdBanner, setCreatedBanner] = useState<string | null>(null);
  const [isSavingManual, setIsSavingManual] = useState<boolean>(false);
  const [copiedPhone, setCopiedPhone] = useState<boolean>(false);

  // Confirmation dialogs for Confirm / Cancel actions on existing booking
  const [pendingActionDialog, setPendingActionDialog] = useState<
    "confirm" | "cancel" | null
  >(null);

  const isNameComposingRef = useRef<boolean>(false);
  const conflictRef = useRef<HTMLDivElement | null>(null);
  const errorRef = useRef<HTMLDivElement | null>(null);
  const formIdPrefix = useId();

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(min-width: 1280px)");
    setIsDesktopXl(mq.matches);
    const handleChange = (event: MediaQueryListEvent) => {
      setIsDesktopXl(event.matches);
    };
    mq.addEventListener("change", handleChange);
    return () => {
      mq.removeEventListener("change", handleChange);
    };
  }, []);

  const activeResourcesRef = useRef<readonly AdminResource[]>(activeResources);
  activeResourcesRef.current = activeResources;

  // Efecto 1: sincronizar valores iniciales únicamente cuando cambia el seed solicitado
  useEffect(() => {
    setDateIso(draftSeed.dateIso);
    setTimeHm(draftSeed.timeHm);
    if (
      draftSeed.resourceId &&
      activeResourcesRef.current.some((r) => r.id === draftSeed.resourceId)
    ) {
      setResourceId(draftSeed.resourceId);
    }
    setConflictMessage(null);
    setSubmitError(null);
  }, [draftSeed.dateIso, draftSeed.timeHm, draftSeed.resourceId]);

  // Efecto 2: validar que el especialista y servicio sigan vigentes en el catálogo
  useEffect(() => {
    setResourceId((prev) =>
      activeResources.some((r) => r.id === prev)
        ? prev
        : (activeResources[0]?.id ?? "")
    );
    setServiceId((prev) =>
      services.some((s) => s.id === prev) ? prev : (services[0]?.id ?? "")
    );
  }, [activeResources, services]);

  useEffect(() => {
    if (mode !== "detail") {
      setCreatedBanner(null);
      setCopiedPhone(false);
    }
  }, [mode, selectedBooking?.id]);

  // Native <dialog> sync on mobile/tablet (< 1280px)
  useEffect(() => {
    const dialog = mobileDialogRef.current;
    if (!dialog) {
      return;
    }

    if (!isDesktopXl && isMobileOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      return;
    }

    if (dialog.open) {
      dialog.returnValue = "";
      dialog.close();
    }
  }, [isDesktopXl, isMobileOpen]);

  const selectedCountry = useMemo(
    () => getCountryByIso(phoneCountryIso),
    [phoneCountryIso]
  );

  const maxLocalDigits = useMemo(
    () => getMaxLocalPhoneDigits(selectedCountry.dialCode),
    [selectedCountry.dialCode]
  );

  const composedE164 = useMemo(
    () => composeE164Phone(selectedCountry.dialCode, localPhone),
    [localPhone, selectedCountry.dialCode]
  );

  const selectedService = useMemo(
    () => services.find((item) => item.id === serviceId) ?? null,
    [serviceId, services]
  );

  const computedPreviewInterval = useMemo(() => {
    if (
      !selectedService ||
      !isValidIsoDate(dateIso) ||
      !TIME_PATTERN.test(timeHm)
    ) {
      return null;
    }
    try {
      const startUtc = localDateTimeToUtc(dateIso, timeHm, timezone);
      const endUtc = new Date(
        startUtc.getTime() + selectedService.durationMinutes * MS_PER_MINUTE
      );
      const endLocal = formatInTimeZone(endUtc, timezone);
      return {
        startUtc,
        endUtc,
        endTimeHm: endLocal.time
      };
    } catch {
      return null;
    }
  }, [dateIso, selectedService, timeHm, timezone]);

  const validateManualFields = (overrides?: {
    readonly customerName?: string;
    readonly composedPhone?: string;
    readonly generalNote?: string;
    readonly dateIso?: string;
    readonly timeHm?: string;
    readonly serviceId?: string;
    readonly resourceId?: string;
  }): ManualFieldErrors => {
    const errors: ManualFieldErrors = {};

    const targetServiceId = overrides?.serviceId ?? serviceId;
    const targetResourceId = overrides?.resourceId ?? resourceId;
    const targetDate = overrides?.dateIso ?? dateIso;
    const targetTime = overrides?.timeHm ?? timeHm;
    const targetName = (overrides?.customerName ?? customerName).trim();
    const targetPhone = overrides?.composedPhone ?? composedE164;
    const targetNote = overrides?.generalNote ?? generalNote;

    if (!services.some((s) => s.id === targetServiceId)) {
      errors.serviceId = "Elige un servicio del catálogo.";
    }
    if (!activeResources.some((r) => r.id === targetResourceId)) {
      errors.resourceId = "Elige un especialista o espacio activo.";
    }
    if (!isValidIsoDate(targetDate)) {
      errors.dateIso = "Elige una fecha válida.";
    }
    if (!TIME_PATTERN.test(targetTime)) {
      errors.timeHm = "Indica una hora válida (HH:mm).";
    }

    if (targetName.length < 2) {
      errors.customerName = "Escribe el nombre del cliente (mínimo 2 letras).";
    } else if (!isValidCustomerNameCharacters(targetName)) {
      errors.customerName = "Usa solo letras y espacios para el nombre.";
    }

    if (!E164_PATTERN.test(targetPhone)) {
      errors.customerPhone =
        "Ingresa un número válido (solo dígitos locales sin repetir la clave de país).";
    }

    const noteCheck = generalNoteSchema.safeParse(targetNote);
    if (!noteCheck.success) {
      errors.generalNote =
        noteCheck.error.issues[0]?.message ??
        "Escribe una nota breve de máximo 160 caracteres.";
    }

    return errors;
  };

  const shouldShowError = (field: ManualFieldName): boolean =>
    Boolean((hasSubmitted || touched[field]) && fieldErrors[field]);

  const clearFieldError = (field: ManualFieldName) => {
    setFieldErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });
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

  const handleNameCompositionStart = () => {
    isNameComposingRef.current = true;
  };

  const handleNameCompositionEnd = (
    event: CompositionEvent<HTMLInputElement>
  ) => {
    isNameComposingRef.current = false;
    const sanitized = sanitizeCustomerName(
      event.currentTarget.value,
      MAX_NAME_LEN
    );
    setCustomerName(sanitized);
    clearFieldError("customerName");
  };

  const handleNameChange = (event: ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value;
    const next = isNameComposingRef.current
      ? raw
      : sanitizeCustomerName(raw, MAX_NAME_LEN);
    setCustomerName(next);
    setTouched((prev) => ({ ...prev, customerName: true }));
    clearFieldError("customerName");
  };

  const handleNameBlur = (event: FocusEvent<HTMLInputElement>) => {
    isNameComposingRef.current = false;
    const trimmed = sanitizeCustomerName(
      event.currentTarget.value,
      MAX_NAME_LEN
    ).trim();
    setCustomerName(trimmed);
    if (touched.customerName || hasSubmitted || trimmed.length > 0) {
      const errs = validateManualFields({ customerName: trimmed });
      setFieldErrors((prev) => ({ ...prev, customerName: errs.customerName }));
    }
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
    const pasted = event.clipboardData?.getData("text") ?? "";
    if (pasted.length === 0) {
      return;
    }
    event.preventDefault();

    const input = event.currentTarget;
    const selectionStart = input.selectionStart ?? localPhone.length;
    const selectionEnd = input.selectionEnd ?? localPhone.length;
    const isEmptyOrAllSelected =
      localPhone.length === 0 ||
      (selectionStart === 0 && selectionEnd === localPhone.length);

    const cleanedPaste = pasted
      .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
      .trim();
    const hasPlusPrefix =
      cleanedPaste.startsWith("+") &&
      findCountryByPhonePrefix(cleanedPaste, phoneCountryIso) !== null;

    if (hasPlusPrefix || isEmptyOrAllSelected) {
      const extracted = extractCountryAndLocalPhone(pasted, phoneCountryIso);
      setPhoneCountryIso(extracted.countryIso);
      setLocalPhone(extracted.localDigits);
    } else {
      const digits = pasted.replace(/[^0-9]/g, "");
      const merged =
        localPhone.slice(0, selectionStart) +
        digits +
        localPhone.slice(selectionEnd);
      setLocalPhone(sanitizePhoneDigits(merged, selectedCountry.dialCode));
    }

    setTouched((prev) => ({ ...prev, customerPhone: true }));
    clearFieldError("customerPhone");
  };

  const handlePhoneChange = (event: ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value;
    if (raw.trim().startsWith("+")) {
      const extracted = extractCountryAndLocalPhone(raw, phoneCountryIso);
      setPhoneCountryIso(extracted.countryIso);
      setLocalPhone(extracted.localDigits);
    } else {
      setLocalPhone(sanitizePhoneDigits(raw, selectedCountry.dialCode));
    }
    setTouched((prev) => ({ ...prev, customerPhone: true }));
    clearFieldError("customerPhone");
  };

  const handlePhoneBlur = () => {
    if (touched.customerPhone || hasSubmitted || localPhone.length > 0) {
      const errs = validateManualFields({ composedPhone: composedE164 });
      setFieldErrors((prev) => ({
        ...prev,
        customerPhone: errs.customerPhone
      }));
    }
  };

  const handleNoteChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    const val = event.target.value;
    setGeneralNote(val);
    setTouched((prev) => ({ ...prev, generalNote: true }));
    if (fieldErrors.generalNote) {
      const errs = validateManualFields({ generalNote: val });
      setFieldErrors((prev) => ({ ...prev, generalNote: errs.generalNote }));
    }
  };

  const handleNoteBlur = () => {
    if (touched.generalNote || hasSubmitted || generalNote.trim().length > 0) {
      const errs = validateManualFields({ generalNote });
      setFieldErrors((prev) => ({ ...prev, generalNote: errs.generalNote }));
    }
  };

  const handleSubmitManualBooking = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setHasSubmitted(true);
    setConflictMessage(null);
    setSubmitError(null);

    const validationErrors = validateManualFields();
    setFieldErrors(validationErrors);

    if (Object.values(validationErrors).some(Boolean)) {
      return;
    }

    if (!selectedService || !computedPreviewInterval) {
      setSubmitError("Verifica el servicio, la fecha y la hora antes de guardar.");
      return;
    }

    // Cálculo estricto: startAt en UTC desde zona local + service.durationMinutes * 60_000
    const startUtc = localDateTimeToUtc(dateIso, timeHm, timezone);
    const endUtc = new Date(
      startUtc.getTime() + selectedService.durationMinutes * MS_PER_MINUTE
    );

    const trimmedNote = generalNote.trim();
    const parsedInput = adminCreateBookingInputSchema.safeParse({
      resourceId,
      serviceId: selectedService.id,
      startAt: startUtc.toISOString(),
      endAt: endUtc.toISOString(),
      customerName: customerName.trim(),
      customerPhone: composedE164,
      generalNote: trimmedNote.length > 0 ? trimmedNote : undefined,
      status: initialStatus
    });

    if (!parsedInput.success) {
      setSubmitError(
        parsedInput.error.issues[0]?.message ??
          "Revisa los datos de la cita antes de continuar."
      );
      requestAnimationFrame(() => {
        errorRef.current?.focus();
      });
      return;
    }

    setIsSavingManual(true);

    try {
      const response = await fetch(
        `/api/admin/tenants/${encodeURIComponent(tenantSlug)}/bookings`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsedInput.data)
        }
      );

      const rawJson: unknown = await response.json().catch(() => null);

      if (response.status === 409) {
        const conflictText = parseApiErrorMessage(
          rawJson,
          "Ese horario ya está ocupado o coincide con un bloqueo para este especialista o espacio. Elige otra hora o cambia quién atiende."
        );
        setConflictMessage(conflictText);
        onAnnounce(conflictText);
        setIsSavingManual(false);
        requestAnimationFrame(() => {
          conflictRef.current?.focus();
        });
        return;
      }

      if (!response.ok) {
        const errText = parseApiErrorMessage(
          rawJson,
          "No pudimos guardar la cita en este momento. Inténtalo de nuevo."
        );
        setSubmitError(errText);
        setIsSavingManual(false);
        requestAnimationFrame(() => {
          errorRef.current?.focus();
        });
        return;
      }

      const parsedCreated = adminBookingItemSchema.safeParse(rawJson);
      if (!parsedCreated.success) {
        setSubmitError(
          "La cita se registró, pero recibimos una respuesta inesperada. Actualiza la agenda."
        );
        setIsSavingManual(false);
        return;
      }

      const created = parsedCreated.data;
      setCustomerName("");
      setLocalPhone("");
      setGeneralNote("");
      setHasSubmitted(false);
      setTouched({});
      setFieldErrors({});
      setIsSavingManual(false);
      setCreatedBanner(
        `Cita de ${created.customerName} anotada a las ${created.localStart}.`
      );
      onBookingCreated(created);
    } catch {
      setSubmitError(
        "No pudimos conectar con el servidor para guardar la cita. Verifica tu conexión."
      );
      setIsSavingManual(false);
      requestAnimationFrame(() => {
        errorRef.current?.focus();
      });
    }
  };

  const handleCopyPhone = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(true);
      onAnnounce("Teléfono copiado al portapapeles.");
      window.setTimeout(() => {
        setCopiedPhone(false);
      }, 2200);
    } catch {
      // Fallback silencioso
    }
  };

  const handlePointerDown = (event: PointerEvent<HTMLDialogElement>) => {
    const dialog = mobileDialogRef.current;
    if (
      !dialog ||
      isSavingManual ||
      isConfirming ||
      isCancelling ||
      "closedBy" in HTMLDialogElement.prototype
    ) {
      pressedOutsideRef.current = false;
      return;
    }
    if (event.target !== dialog) {
      pressedOutsideRef.current = false;
      return;
    }
    pressedOutsideRef.current = isPointerOutsideDialog(
      event.clientX,
      event.clientY,
      dialog
    );
  };

  const handlePointerUp = (event: PointerEvent<HTMLDialogElement>) => {
    const dialog = mobileDialogRef.current;
    if (
      !dialog ||
      isSavingManual ||
      isConfirming ||
      isCancelling ||
      !pressedOutsideRef.current ||
      "closedBy" in HTMLDialogElement.prototype
    ) {
      pressedOutsideRef.current = false;
      return;
    }
    pressedOutsideRef.current = false;
    if (
      event.target === dialog &&
      isPointerOutsideDialog(event.clientX, event.clientY, dialog)
    ) {
      dialog.close();
    }
  };

  const closedByProps = {
    closedby: isSavingManual || isConfirming || isCancelling ? "none" : "any"
  } as Record<string, string>;

  const headingTitle =
    mode === "create"
      ? "Anotar cita manual"
      : mode === "detail" && selectedBooking
        ? "Detalle de la cita"
        : "Registro rápido";

  const renderBody = () => {
    if (mode === "detail" && selectedBooking) {
      const canConfirm = selectedBooking.status === "pending";
      const canCancel =
        selectedBooking.status === "pending" ||
        selectedBooking.status === "confirmed";

      const trimmedTenantName = tenantName?.trim();
      const businessLabel =
        trimmedTenantName && trimmedTenantName.length > 0
          ? trimmedTenantName
          : tenantSlug;
      const formattedDate = formatLocalDateLabel(
        selectedBooking.localDate,
        timezone
      ).toLowerCase();

      const whatsAppMessage =
        selectedBooking.status === "pending"
          ? `Hola ${selectedBooking.customerName}, te escribimos de ${businessLabel} para confirmar tu cita de ${selectedBooking.serviceName} el ${formattedDate} a las ${selectedBooking.localStart}. ¿Nos confirmas tu asistencia?`
          : `Hola ${selectedBooking.customerName}, te recordamos tu cita de ${selectedBooking.serviceName} en ${businessLabel} el ${formattedDate} a las ${selectedBooking.localStart}. ¡Te esperamos!`;

      const whatsAppUrl =
        selectedBooking.status !== "cancelled"
          ? buildWhatsAppDirectUrl(
              selectedBooking.customerPhone,
              whatsAppMessage
            )
          : null;

      return (
        <div className="flex flex-col gap-4">
          {createdBanner ? (
            <div className="ui-reveal flex items-start gap-2.5 rounded-xl border border-state-success-border bg-state-success-bg px-3.5 py-3 text-[0.875rem] text-state-success">
              <CheckCircleIcon size={17} className="mt-0.5 shrink-0" />
              <span>{createdBanner}</span>
            </div>
          ) : null}

          <div className="rounded-xl border border-subtle bg-subtle p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex rounded-full border px-2.5 py-1 text-[0.75rem] font-semibold ${getBookingStatusBadgeClass(selectedBooking.status)}`}
              >
                {formatBookingStatusLabel(selectedBooking.status)}
              </span>

              {selectedBooking.mode === "group" ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-subtle bg-accent-soft px-2.5 py-0.5 text-[0.75rem] font-semibold text-accent">
                  <UsersGroupIcon size={13} />
                  <span>Sesión grupal</span>
                </span>
              ) : (
                <span className="text-[0.75rem] font-medium text-muted">
                  Cita individual
                </span>
              )}
            </div>

            <p className="mt-3 text-[0.875rem] font-medium text-muted">
              {formatLocalDateLabel(selectedBooking.localDate, timezone)}
            </p>
            <p className="tabular-nums mt-0.5 flex items-center gap-1.5 text-[1.25rem] font-bold text-primary">
              <ClockIcon size={18} className="shrink-0 text-accent" />
              <span>
                {selectedBooking.localStart} – {selectedBooking.localEnd}
              </span>
              <span className="text-[0.875rem] font-normal text-muted">
                ({selectedBooking.serviceDurationMinutes} min)
              </span>
            </p>
          </div>

          <dl className="flex flex-col gap-3 rounded-xl border border-subtle bg-surface p-4 text-[0.9375rem]">
            <div>
              <dt className="text-[0.8125rem] font-medium text-muted">
                Cliente
              </dt>
              <dd className="mt-0.5 flex items-center gap-2 font-semibold text-primary">
                <UserIcon size={16} className="shrink-0 text-accent" />
                <span>{selectedBooking.customerName}</span>
              </dd>
            </div>

            <div className="border-t border-subtle pt-3">
              <dt className="text-[0.8125rem] font-medium text-muted">
                Teléfono de contacto
              </dt>
              <dd className="mt-1.5 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <a
                    href={`tel:${selectedBooking.customerPhone}`}
                    className="tabular-nums inline-flex items-center gap-1.5 font-semibold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
                  >
                    <PhoneIcon size={15} />
                    <span>{selectedBooking.customerPhone}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopyPhone(selectedBooking.customerPhone)}
                    className="ui-press inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-strong bg-surface px-2.5 py-1 text-[0.8125rem] font-medium text-primary hover:bg-subtle"
                  >
                    <CopyIcon size={14} />
                    <span>{copiedPhone ? "Copiado" : "Copiar"}</span>
                  </button>
                </div>

                {whatsAppUrl !== null &&
                selectedBooking.status !== "cancelled" ? (
                  <a
                    href={whatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ui-press touch-target inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-accent bg-accent-soft px-3.5 py-2 text-[0.875rem] font-semibold text-accent hover:bg-accent hover:text-accent-contrast"
                  >
                    <MessageCircleIcon size={16} className="shrink-0" />
                    <span>Enviar WhatsApp</span>
                  </a>
                ) : null}
              </dd>
            </div>

            <div className="border-t border-subtle pt-3">
              <dt className="text-[0.8125rem] font-medium text-muted">
                Servicio y atención
              </dt>
              <dd className="mt-0.5 font-semibold text-primary">
                {selectedBooking.serviceName}
              </dd>
              <dd className="text-[0.875rem] text-muted">
                Atiende: {selectedBooking.resourceName}
              </dd>
            </div>

            <div className="border-t border-subtle pt-3">
              <dt className="text-[0.8125rem] font-medium text-muted">
                Motivo o nota
              </dt>
              <dd className="mt-0.5 text-[0.875rem] leading-relaxed text-primary">
                {selectedBooking.generalNote ? (
                  selectedBooking.generalNote
                ) : (
                  <span className="text-muted">Sin nota adicional</span>
                )}
              </dd>
            </div>
          </dl>

          {canConfirm || canCancel ? (
            <div className="flex flex-col gap-2">
              {canConfirm ? (
                <button
                  type="button"
                  disabled={isConfirming || isCancelling}
                  onClick={() => setPendingActionDialog("confirm")}
                  className="ui-press touch-target inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-[0.9375rem] font-semibold text-accent-contrast hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <CheckCircleIcon size={17} />
                  <span>
                    {isConfirming ? "Confirmando cita..." : "Confirmar"}
                  </span>
                </button>
              ) : null}

              {canCancel ? (
                <button
                  type="button"
                  disabled={isConfirming || isCancelling}
                  onClick={() => setPendingActionDialog("cancel")}
                  className="ui-press touch-target inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-state-conflict-border bg-state-conflict-bg px-4 py-2.5 text-[0.9375rem] font-semibold text-state-conflict hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <BanIcon size={17} />
                  <span>{isCancelling ? "Cancelando..." : "Cancelar"}</span>
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="border-t border-subtle pt-3">
            <button
              type="button"
              onClick={() =>
                onRequestStartCreate({
                  dateIso: selectedBooking.localDate,
                  timeHm: selectedBooking.localEnd
                })
              }
              className="ui-press touch-target inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-strong bg-surface px-4 py-2 text-[0.9375rem] font-semibold text-primary hover:border-accent hover:bg-accent-soft"
            >
              <PlusIcon size={16} className="text-accent" />
              <span>Anotar otra cita</span>
            </button>
          </div>
        </div>
      );
    }

    if (mode === "create") {
      if (services.length === 0 || activeResources.length === 0) {
        return (
          <div className="flex flex-col gap-3 rounded-xl border border-subtle bg-subtle p-4 text-[0.9375rem] text-muted">
            <p className="font-semibold text-primary">
              Falta configurar tu catálogo activo
            </p>
            <p>
              {services.length === 0
                ? "Agrega al menos un servicio en la pestaña Servicios y espacios antes de anotar citas."
                : "Activa o registra al menos un especialista o espacio en la pestaña Servicios y espacios."}
            </p>
          </div>
        );
      }

      return (
        <form
          onSubmit={handleSubmitManualBooking}
          noValidate
          className="flex flex-col gap-3.5"
        >
          {conflictMessage ? (
            <div
              ref={conflictRef}
              role="alert"
              tabIndex={-1}
              className="ui-reveal flex items-start gap-2.5 rounded-xl border border-state-conflict-border bg-state-conflict-bg px-3.5 py-3 text-[0.875rem] leading-[1.45] text-state-conflict"
            >
              <AlertCircleIcon size={18} className="mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">Horario no disponible</p>
                <p className="mt-0.5">{conflictMessage}</p>
              </div>
            </div>
          ) : null}

          {submitError ? (
            <div
              ref={errorRef}
              role="alert"
              tabIndex={-1}
              className="ui-reveal flex items-start gap-2.5 rounded-xl border border-state-conflict-border bg-state-conflict-bg px-3.5 py-3 text-[0.875rem] leading-[1.45] text-state-conflict"
            >
              <AlertCircleIcon size={18} className="mt-0.5 shrink-0" />
              <span>{submitError}</span>
            </div>
          ) : null}

          {/* Servicio */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`${formIdPrefix}-service`}
              className="text-[0.875rem] font-semibold text-primary"
            >
              Servicio
            </label>
            <div className="relative">
              <select
                id={`${formIdPrefix}-service`}
                disabled={isSavingManual}
                value={serviceId}
                onChange={(event) => {
                  setServiceId(event.target.value);
                  setConflictMessage(null);
                  clearFieldError("serviceId");
                }}
                className="touch-target min-h-[48px] w-full appearance-none rounded-xl border border-strong bg-surface py-2.5 pl-3.5 pr-10 text-base text-primary"
              >
                {services.map((svc) => (
                  <option key={svc.id} value={svc.id}>
                    {svc.name} ({svc.durationMinutes} min ·{" "}
                    {formatPriceMxn(svc.priceCents)})
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted">
                <ChevronDownIcon size={17} />
              </span>
            </div>
            {selectedService ? (
              <p className="text-[0.8125rem] text-muted">
                {formatServiceModeLabel(
                  selectedService.mode,
                  selectedService.capacity
                )}
              </p>
            ) : null}
          </div>

          {/* Especialista o espacio */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`${formIdPrefix}-resource`}
              className="text-[0.875rem] font-semibold text-primary"
            >
              Especialista o espacio
            </label>
            <div className="relative">
              <select
                id={`${formIdPrefix}-resource`}
                disabled={isSavingManual}
                value={resourceId}
                onChange={(event) => {
                  setResourceId(event.target.value);
                  setConflictMessage(null);
                  clearFieldError("resourceId");
                }}
                className="touch-target min-h-[48px] w-full appearance-none rounded-xl border border-strong bg-surface py-2.5 pl-3.5 pr-10 text-base text-primary"
              >
                {activeResources.map((res) => (
                  <option key={res.id} value={res.id}>
                    {res.name}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted">
                <ChevronDownIcon size={17} />
              </span>
            </div>
          </div>

          {/* Fecha y hora */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={`${formIdPrefix}-date`}
                className="text-[0.875rem] font-semibold text-primary"
              >
                Fecha
              </label>
              <input
                id={`${formIdPrefix}-date`}
                type="date"
                required
                disabled={isSavingManual}
                value={dateIso}
                aria-invalid={shouldShowError("dateIso") ? "true" : "false"}
                onChange={(event) => {
                  setDateIso(event.target.value);
                  setConflictMessage(null);
                  clearFieldError("dateIso");
                }}
                className="touch-target tabular-nums min-h-[48px] w-full rounded-xl border border-strong bg-surface px-3 py-2.5 text-base text-primary"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={`${formIdPrefix}-time`}
                className="text-[0.875rem] font-semibold text-primary"
              >
                Hora de inicio
              </label>
              <input
                id={`${formIdPrefix}-time`}
                type="time"
                step={300}
                required
                disabled={isSavingManual}
                value={timeHm}
                aria-invalid={shouldShowError("timeHm") ? "true" : "false"}
                onChange={(event) => {
                  setTimeHm(event.target.value);
                  setConflictMessage(null);
                  clearFieldError("timeHm");
                }}
                className="touch-target tabular-nums min-h-[48px] w-full rounded-xl border border-strong bg-surface px-3 py-2.5 text-base text-primary"
              />
            </div>
          </div>

          {computedPreviewInterval && selectedService ? (
            <div className="tabular-nums flex items-center justify-between rounded-xl border border-subtle bg-accent-soft px-3.5 py-2 text-[0.8125rem] font-medium text-primary">
              <span>Horario reservado:</span>
              <strong className="font-semibold text-accent">
                {timeHm} – {computedPreviewInterval.endTimeHm} (
                {selectedService.durationMinutes} min)
              </strong>
            </div>
          ) : null}

          {/* Nombre del cliente */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`${formIdPrefix}-name`}
              className="text-[0.875rem] font-semibold text-primary"
            >
              Nombre del cliente
            </label>
            <input
              id={`${formIdPrefix}-name`}
              type="text"
              autoComplete="name"
              required
              maxLength={MAX_NAME_LEN}
              disabled={isSavingManual}
              value={customerName}
              placeholder="Ej. Mariana Vega"
              aria-invalid={shouldShowError("customerName") ? "true" : "false"}
              aria-describedby={
                shouldShowError("customerName")
                  ? `${formIdPrefix}-name-err`
                  : undefined
              }
              onBeforeInput={handleNameBeforeInput}
              onCompositionStart={handleNameCompositionStart}
              onCompositionEnd={handleNameCompositionEnd}
              onChange={handleNameChange}
              onBlur={handleNameBlur}
              className="touch-target min-h-[48px] w-full rounded-xl border border-strong bg-surface px-3.5 py-2.5 text-base text-primary"
            />
            {shouldShowError("customerName") ? (
              <p
                id={`${formIdPrefix}-name-err`}
                className="text-[0.8125rem] font-medium text-state-conflict"
              >
                {fieldErrors.customerName}
              </p>
            ) : null}
          </div>

          {/* Teléfono con CountryCodeSelect */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`${formIdPrefix}-phone`}
              className="text-[0.875rem] font-semibold text-primary"
            >
              Teléfono (WhatsApp)
            </label>
            <div className="flex items-stretch gap-2">
              <CountryCodeSelect
                id={`${formIdPrefix}-country`}
                value={phoneCountryIso}
                onChange={handlePhoneCountryChange}
                disabled={isSavingManual}
                hasError={shouldShowError("customerPhone")}
              />
              <input
                id={`${formIdPrefix}-phone`}
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                required
                maxLength={maxLocalDigits}
                disabled={isSavingManual}
                value={localPhone}
                placeholder="5512345678"
                aria-invalid={
                  shouldShowError("customerPhone") ? "true" : "false"
                }
                aria-describedby={
                  shouldShowError("customerPhone")
                    ? `${formIdPrefix}-phone-err`
                    : undefined
                }
                onBeforeInput={handlePhoneBeforeInput}
                onPaste={handlePhonePaste}
                onChange={handlePhoneChange}
                onBlur={handlePhoneBlur}
                className="touch-target tabular-nums min-h-[48px] min-w-0 flex-1 rounded-xl border border-strong bg-surface px-3.5 py-2.5 text-base text-primary"
              />
            </div>
            {shouldShowError("customerPhone") ? (
              <p
                id={`${formIdPrefix}-phone-err`}
                className="text-[0.8125rem] font-medium text-state-conflict"
              >
                {fieldErrors.customerPhone}
              </p>
            ) : null}
          </div>

          {/* Estado inicial */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[0.875rem] font-semibold text-primary">
              Estado de la cita
            </span>
            <div
              role="group"
              aria-label="Estado inicial de la cita"
              className="grid grid-cols-2 gap-1.5 rounded-xl border border-subtle bg-subtle p-1"
            >
              <button
                type="button"
                aria-pressed={initialStatus === "confirmed"}
                disabled={isSavingManual}
                onClick={() => setInitialStatus("confirmed")}
                className={`ui-press min-h-[40px] rounded-lg px-3 py-1.5 text-[0.875rem] font-semibold ${
                  initialStatus === "confirmed"
                    ? "bg-accent text-accent-contrast"
                    : "text-primary hover:bg-surface"
                }`}
              >
                Confirmada
              </button>
              <button
                type="button"
                aria-pressed={initialStatus === "pending"}
                disabled={isSavingManual}
                onClick={() => setInitialStatus("pending")}
                className={`ui-press min-h-[40px] rounded-lg px-3 py-1.5 text-[0.875rem] font-semibold ${
                  initialStatus === "pending"
                    ? "bg-accent text-accent-contrast"
                    : "text-primary hover:bg-surface"
                }`}
              >
                Pendiente
              </button>
            </div>
          </div>

          {/* Nota opcional */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor={`${formIdPrefix}-note`}
                className="text-[0.875rem] font-semibold text-primary"
              >
                Motivo breve (opcional)
              </label>
              <span className="tabular-nums text-[0.75rem] text-muted">
                {generalNote.length}/160
              </span>
            </div>
            <textarea
              id={`${formIdPrefix}-note`}
              rows={2}
              maxLength={160}
              disabled={isSavingManual}
              value={generalNote}
              placeholder="Ej. Primera visita o sesión de valoración"
              aria-invalid={shouldShowError("generalNote") ? "true" : "false"}
              aria-describedby={
                shouldShowError("generalNote")
                  ? `${formIdPrefix}-note-err`
                  : undefined
              }
              onChange={handleNoteChange}
              onBlur={handleNoteBlur}
              className="w-full rounded-xl border border-strong bg-surface px-3.5 py-2.5 text-base text-primary"
            />
            {shouldShowError("generalNote") ? (
              <p
                id={`${formIdPrefix}-note-err`}
                className="text-[0.8125rem] font-medium text-state-conflict"
              >
                {fieldErrors.generalNote}
              </p>
            ) : null}
          </div>

          <button
            type="submit"
            disabled={isSavingManual}
            className="ui-press touch-target mt-1 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-base font-semibold text-accent-contrast hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            <PlusIcon size={18} />
            <span>
              {isSavingManual ? "Guardando cita..." : "Guardar cita en la agenda"}
            </span>
          </button>
        </form>
      );
    }

    // Idle state (desktop lateral default when no booking selected)
    return (
      <div className="flex flex-col gap-4">
        <div className="rounded-xl border border-subtle bg-subtle p-4">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-surface text-accent">
            <CalendarIcon size={20} />
          </span>
          <h3 className="mt-3 text-[1.0625rem] font-semibold text-primary">
            Hoja de detalle y mostrador
          </h3>
          <p className="mt-1 text-[0.875rem] leading-[1.5] text-muted">
            Toca cualquier cita de la hoja central para revisar teléfono, notas
            o confirmarla, o aparta un lugar manual para un cliente en mostrador.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onRequestStartCreate({
              dateIso: anchorDate || todayIso,
              timeHm: "09:00"
            })
          }
          className="ui-press touch-target inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-base font-semibold text-accent-contrast hover:bg-accent-hover"
        >
          <PlusIcon size={18} />
          <span>+ Anotar cita</span>
        </button>
      </div>
    );
  };

  return (
    <>
      {isDesktopXl ? (
        <aside
          aria-label="Panel de detalle y registro rápido"
          className="w-full shrink-0 xl:w-[23rem] 2xl:w-[24.5rem]"
        >
          <div className="sticky top-6 flex flex-col gap-4 rounded-2xl border border-subtle bg-surface p-5">
            <div className="flex items-center justify-between gap-2 border-b border-subtle pb-3.5">
              <div>
                <h2 className="font-serif text-[1.375rem] leading-tight text-primary">
                  {headingTitle}
                </h2>
                <p className="mt-0.5 text-[0.8125rem] text-muted">
                  {mode === "create"
                    ? "Aparta un horario directo desde el mostrador"
                    : mode === "detail"
                      ? "Datos del cliente y estado de la reserva"
                      : formatShortDateLabel(anchorDate, timezone)}
                </p>
              </div>

              {mode !== "idle" ? (
                <button
                  type="button"
                  onClick={onCloseInspector}
                  aria-label="Cerrar panel de detalle"
                  className="ui-press inline-flex h-9 w-9 items-center justify-center rounded-xl border border-subtle bg-subtle text-primary hover:border-strong"
                >
                  <CloseIcon size={16} />
                </button>
              ) : null}
            </div>

            {renderBody()}
          </div>
        </aside>
      ) : (
        <dialog
          ref={mobileDialogRef}
          aria-labelledby={mobileTitleId}
          onCancel={(event) => {
            if (isSavingManual || isConfirming || isCancelling) {
              event.preventDefault();
              return;
            }
            onCloseMobile();
          }}
          onClose={() => {
            if (mobileDialogRef.current) {
              mobileDialogRef.current.returnValue = "";
            }
            if (isMobileOpen && !isSavingManual && !isConfirming && !isCancelling) {
              onCloseMobile();
            }
          }}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          {...closedByProps}
          className="mb-0 mt-auto w-full max-w-none rounded-b-none rounded-t-2xl border border-subtle bg-surface p-0 text-primary sm:m-auto sm:w-[calc(100%-2rem)] sm:max-w-lg sm:rounded-2xl backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-primary/45 [&:modal]:overscroll-contain"
        >
          <div className="flex max-h-[88dvh] flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-subtle bg-subtle px-5 py-3.5">
              <h2
                id={mobileTitleId}
                className="font-serif text-[1.375rem] leading-tight text-primary"
              >
                {headingTitle}
              </h2>
              <button
                type="button"
                disabled={isSavingManual || isConfirming || isCancelling}
                onClick={onCloseMobile}
                aria-label="Cerrar hoja de detalle"
                className="ui-press touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-strong bg-surface text-primary hover:bg-subtle"
              >
                <CloseIcon size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">{renderBody()}</div>
          </div>
        </dialog>
      )}

      {/* Diálogo nativo de confirmación para Confirmar cita */}
      <ConfirmActionDialog
        open={pendingActionDialog === "confirm" && selectedBooking !== null}
        title="¿Confirmar esta cita?"
        description={
          selectedBooking
            ? `La cita de ${selectedBooking.customerName} (${formatShortDateLabel(
                selectedBooking.localDate,
                timezone
              )}, ${selectedBooking.localStart} – ${selectedBooking.localEnd}) quedará marcada como confirmada en tu agenda.`
            : ""
        }
        confirmLabel="Sí, confirmar cita"
        cancelLabel="Volver"
        tone="primary"
        isPending={isConfirming}
        onConfirm={() => {
          if (!selectedBooking) {
            return;
          }
          void onConfirmBooking(selectedBooking).finally(() => {
            setPendingActionDialog(null);
          });
        }}
        onCancel={() => {
          if (!isConfirming) {
            setPendingActionDialog(null);
          }
        }}
      />

      {/* Diálogo nativo de confirmación para Cancelar cita */}
      <ConfirmActionDialog
        open={pendingActionDialog === "cancel" && selectedBooking !== null}
        title="¿Cancelar esta cita?"
        description={
          selectedBooking
            ? `Se cancelará la cita de ${selectedBooking.customerName} (${formatShortDateLabel(
                selectedBooking.localDate,
                timezone
              )}, ${selectedBooking.localStart} – ${selectedBooking.localEnd}) y ese horario volverá a quedar libre en tu enlace público.`
            : ""
        }
        confirmLabel="Sí, cancelar cita"
        cancelLabel="Conservar cita"
        tone="danger"
        isPending={isCancelling}
        onConfirm={() => {
          if (!selectedBooking) {
            return;
          }
          void onCancelBooking(selectedBooking).finally(() => {
            setPendingActionDialog(null);
          });
        }}
        onCancel={() => {
          if (!isCancelling) {
            setPendingActionDialog(null);
          }
        }}
      />
    </>
  );
}
