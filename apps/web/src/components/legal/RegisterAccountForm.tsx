"use client";

import {
  adminRegisterInputSchema,
  adminSessionResponseSchema,
  RESERVED_TENANT_SLUGS
} from "@agenda-core/api";
import {
  DEFAULT_TIMEZONE,
  THEME_CATALOG,
  type ColorMode,
  type TenantNiche,
  type ThemeId
} from "@agenda-core/core";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type FormEvent
} from "react";
import { getSimplifiedPrivacyNotice } from "../../lib/legal";
import { useTheme } from "../theme/ThemeProvider";

type RegisterFieldName =
  | "businessName"
  | "slug"
  | "displayName"
  | "email"
  | "password"
  | "acceptTerms"
  | "acceptPrivacy";

type RegisterFieldErrors = Partial<Record<RegisterFieldName, string>>;

const EMAIL_BASIC_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PASSWORD_LETTER_PATTERN = /\p{L}/u;
const PASSWORD_DIGIT_PATTERN = /\d/;
const RESERVED_SLUG_SET: ReadonlySet<string> = new Set(RESERVED_TENANT_SLUGS);

const NICHE_OPTIONS: readonly {
  readonly value: TenantNiche;
  readonly title: string;
  readonly description: string;
}[] = [
  {
    value: "fitness",
    title: "Estudio, entrenamiento o clases",
    description: "Sesiones individuales o grupales con control de cupo."
  },
  {
    value: "clinic",
    title: "Consultorio, bienestar o servicios 1 a 1",
    description: "Atención personalizada por especialista, cabina o sillón."
  }
];

export function slugifyBusinessName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

function extractApiError(
  payload: unknown,
  fallback: string
): { readonly code?: string; readonly message: string } {
  if (typeof payload === "object" && payload !== null) {
    const code =
      "code" in payload && typeof payload.code === "string"
        ? payload.code
        : undefined;

    if (
      "details" in payload &&
      Array.isArray(payload.details) &&
      payload.details.length > 0
    ) {
      const firstIssue = payload.details[0] as unknown;
      if (
        typeof firstIssue === "object" &&
        firstIssue !== null &&
        "message" in firstIssue &&
        typeof firstIssue.message === "string" &&
        firstIssue.message.trim().length > 0
      ) {
        return { code, message: firstIssue.message.trim() };
      }
    }

    if (
      "message" in payload &&
      typeof payload.message === "string" &&
      payload.message.trim().length > 0
    ) {
      return { code, message: payload.message.trim() };
    }
  }

  return { message: fallback };
}

function validateRegisterValues(values: {
  readonly businessName: string;
  readonly slug: string;
  readonly displayName: string;
  readonly email: string;
  readonly password: string;
  readonly acceptTerms: boolean;
  readonly acceptPrivacy: boolean;
}): RegisterFieldErrors {
  const errors: RegisterFieldErrors = {};

  const trimmedBusiness = values.businessName.trim();
  if (trimmedBusiness.length < 2) {
    errors.businessName =
      "Escribe el nombre de tu negocio (mínimo 2 caracteres).";
  } else if (trimmedBusiness.length > 120) {
    errors.businessName =
      "El nombre del negocio no puede superar 120 caracteres.";
  }

  const normalizedSlug = values.slug.trim().toLowerCase();
  if (normalizedSlug.length < 3) {
    errors.slug = "El enlace debe tener al menos 3 caracteres.";
  } else if (normalizedSlug.length > 60) {
    errors.slug = "El enlace no puede superar 60 caracteres.";
  } else if (!SLUG_PATTERN.test(normalizedSlug)) {
    errors.slug =
      "Usa solo letras minúsculas, números y guiones intermedios (por ejemplo, estudio-central).";
  } else if (RESERVED_SLUG_SET.has(normalizedSlug)) {
    errors.slug =
      "Ese identificador está reservado por el sistema. Elige otro nombre.";
  }

  const trimmedDisplayName = values.displayName.trim();
  if (trimmedDisplayName.length < 2) {
    errors.displayName = "Escribe tu nombre (mínimo 2 caracteres).";
  } else if (trimmedDisplayName.length > 120) {
    errors.displayName = "Tu nombre no puede superar 120 caracteres.";
  }

  const trimmedEmail = values.email.trim();
  if (trimmedEmail.length === 0) {
    errors.email = "Escribe tu correo electrónico.";
  } else if (!EMAIL_BASIC_PATTERN.test(trimmedEmail)) {
    errors.email = "Ingresa un correo electrónico válido.";
  }

  if (values.password.length < 10) {
    errors.password = "La contraseña debe tener al menos 10 caracteres.";
  } else if (values.password.length > 128) {
    errors.password = "La contraseña no puede superar 128 caracteres.";
  } else if (
    !PASSWORD_LETTER_PATTERN.test(values.password) ||
    !PASSWORD_DIGIT_PATTERN.test(values.password)
  ) {
    errors.password =
      "La contraseña debe incluir al menos una letra y un número.";
  }

  if (!values.acceptTerms) {
    errors.acceptTerms =
      "Debes aceptar los términos y condiciones para crear tu cuenta.";
  }

  if (!values.acceptPrivacy) {
    errors.acceptPrivacy =
      "Debes aceptar el aviso de privacidad para crear tu cuenta.";
  }

  return errors;
}

export interface RegisterAccountFormProps {
  readonly initialThemeId?: ThemeId;
  readonly initialColorMode?: ColorMode;
  readonly initialNiche?: TenantNiche;
}

export function RegisterAccountForm({
  initialThemeId,
  initialColorMode,
  initialNiche
}: RegisterAccountFormProps = {}) {
  const router = useRouter();
  const globalTheme = useTheme();
  const simplifiedPrivacy = getSimplifiedPrivacyNotice();

  const [businessName, setBusinessName] = useState<string>("");
  const [slug, setSlug] = useState<string>("");
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] =
    useState<boolean>(false);
  const [niche, setNiche] = useState<TenantNiche>(initialNiche ?? "fitness");
  const [displayName, setDisplayName] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [themeId, setThemeId] = useState<ThemeId>(
    initialThemeId ?? globalTheme.themeId
  );
  const [colorMode, setColorMode] = useState<ColorMode>(
    initialColorMode ?? globalTheme.colorMode
  );
  const [acceptTerms, setAcceptTerms] = useState<boolean>(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState<boolean>(false);
  const didApplyInitialFromUrlRef = useRef<boolean>(false);
  const pendingInitialThemeRef = useRef<ThemeId | null>(initialThemeId ?? null);
  const pendingInitialColorModeRef = useRef<ColorMode | null>(
    initialColorMode ?? null
  );

  useEffect(() => {
    if (didApplyInitialFromUrlRef.current) {
      return;
    }
    didApplyInitialFromUrlRef.current = true;
    if (initialThemeId) {
      globalTheme.setThemeId(initialThemeId);
    }
    if (initialColorMode) {
      globalTheme.setColorMode(initialColorMode);
    }
  }, [globalTheme, initialThemeId, initialColorMode]);

  useEffect(() => {
    if (pendingInitialThemeRef.current !== null) {
      if (globalTheme.themeId === pendingInitialThemeRef.current) {
        pendingInitialThemeRef.current = null;
      }
      return;
    }
    setThemeId(globalTheme.themeId);
  }, [globalTheme.themeId]);

  useEffect(() => {
    if (pendingInitialColorModeRef.current !== null) {
      if (globalTheme.colorMode === pendingInitialColorModeRef.current) {
        pendingInitialColorModeRef.current = null;
      }
      return;
    }
    setColorMode(globalTheme.colorMode);
  }, [globalTheme.colorMode]);

  const [touched, setTouched] = useState<Record<RegisterFieldName, boolean>>({
    businessName: false,
    slug: false,
    displayName: false,
    email: false,
    password: false,
    acceptTerms: false,
    acceptPrivacy: false
  });
  const [hasSubmitted, setHasSubmitted] = useState<boolean>(false);
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const businessNameRef = useRef<HTMLInputElement | null>(null);
  const slugRef = useRef<HTMLInputElement | null>(null);
  const displayNameRef = useRef<HTMLInputElement | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);
  const acceptTermsRef = useRef<HTMLInputElement | null>(null);
  const acceptPrivacyRef = useRef<HTMLInputElement | null>(null);
  const alertRef = useRef<HTMLDivElement | null>(null);

  const passwordHasMinLength = password.length >= 10;
  const passwordHasLetter = PASSWORD_LETTER_PATTERN.test(password);
  const passwordHasDigit = PASSWORD_DIGIT_PATTERN.test(password);

  const getCurrentValues = (
    overrides?: Partial<{
      businessName: string;
      slug: string;
      displayName: string;
      email: string;
      password: string;
      acceptTerms: boolean;
      acceptPrivacy: boolean;
    }>
  ) => ({
    businessName,
    slug,
    displayName,
    email,
    password,
    acceptTerms,
    acceptPrivacy,
    ...overrides
  });

  const shouldShowError = (field: RegisterFieldName): boolean =>
    Boolean((hasSubmitted || touched[field]) && fieldErrors[field]);

  const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
    const field = event.currentTarget.dataset.field as
      | RegisterFieldName
      | undefined;
    if (!field) {
      return;
    }

    setTouched((prev) => ({ ...prev, [field]: true }));
    const nextErrors = validateRegisterValues(getCurrentValues());
    setFieldErrors((prev) => ({
      ...prev,
      [field]: nextErrors[field]
    }));
  };

  const handleBusinessNameChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextBusinessName = event.target.value;
    const nextSlug = isSlugManuallyEdited
      ? slug
      : slugifyBusinessName(nextBusinessName);

    setBusinessName(nextBusinessName);
    if (!isSlugManuallyEdited) {
      setSlug(nextSlug);
    }
    setSubmitError(null);

    if (fieldErrors.businessName || fieldErrors.slug) {
      const nextErrors = validateRegisterValues(
        getCurrentValues({
          businessName: nextBusinessName,
          slug: nextSlug
        })
      );
      setFieldErrors((prev) => ({
        ...prev,
        businessName: nextErrors.businessName,
        ...(!isSlugManuallyEdited ? { slug: nextErrors.slug } : {})
      }));
    }
  };

  const handleSlugChange = (event: ChangeEvent<HTMLInputElement>) => {
    const sanitized = event.target.value
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "");
    setSlug(sanitized);
    setIsSlugManuallyEdited(sanitized.length > 0);
    setSubmitError(null);

    if (fieldErrors.slug) {
      const nextErrors = validateRegisterValues(
        getCurrentValues({ slug: sanitized })
      );
      setFieldErrors((prev) => ({
        ...prev,
        slug: nextErrors.slug
      }));
    }
  };

  const handleResetSuggestedSlug = () => {
    const suggested = slugifyBusinessName(businessName);
    setSlug(suggested);
    setIsSlugManuallyEdited(false);
    const nextErrors = validateRegisterValues(
      getCurrentValues({ slug: suggested })
    );
    setFieldErrors((prev) => ({
      ...prev,
      slug: nextErrors.slug
    }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setHasSubmitted(true);
    setSubmitError(null);

    const validationErrors = validateRegisterValues(getCurrentValues());
    setFieldErrors(validationErrors);

    if (validationErrors.businessName) {
      businessNameRef.current?.focus();
      return;
    }
    if (validationErrors.slug) {
      slugRef.current?.focus();
      return;
    }
    if (validationErrors.displayName) {
      displayNameRef.current?.focus();
      return;
    }
    if (validationErrors.email) {
      emailRef.current?.focus();
      return;
    }
    if (validationErrors.password) {
      passwordRef.current?.focus();
      return;
    }
    if (validationErrors.acceptTerms) {
      acceptTermsRef.current?.focus();
      return;
    }
    if (validationErrors.acceptPrivacy) {
      acceptPrivacyRef.current?.focus();
      return;
    }

    const browserTimeZone = (() => {
      try {
        const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
        return resolved && resolved.trim().length > 0
          ? resolved
          : DEFAULT_TIMEZONE;
      } catch {
        return DEFAULT_TIMEZONE;
      }
    })();

    const parsedPayload = adminRegisterInputSchema.safeParse({
      businessName,
      slug: slug.trim().toLowerCase(),
      niche,
      timezone: browserTimeZone,
      displayName,
      email,
      password,
      acceptTerms,
      acceptPrivacy,
      themeId,
      colorMode
    });

    if (!parsedPayload.success) {
      setSubmitError(
        parsedPayload.error.issues[0]?.message ??
          "Revisa los datos capturados antes de continuar."
      );
      requestAnimationFrame(() => {
        alertRef.current?.focus();
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/admin/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(parsedPayload.data)
      });

      const rawJson: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const apiErr = extractApiError(
          rawJson,
          "No pudimos crear tu cuenta en este momento. Inténtalo de nuevo."
        );

        if (response.status === 409 || apiErr.code === "SLUG_TAKEN") {
          setFieldErrors((prev) => ({
            ...prev,
            slug: apiErr.message
          }));
          setTouched((prev) => ({ ...prev, slug: true }));
          setIsSubmitting(false);
          slugRef.current?.focus();
          return;
        }

        setSubmitError(apiErr.message);
        setIsSubmitting(false);
        requestAnimationFrame(() => {
          alertRef.current?.focus();
        });
        return;
      }

      const parsedSession = adminSessionResponseSchema.safeParse(rawJson);
      const targetSlug = parsedSession.success
        ? parsedSession.data.tenant.slug
        : parsedPayload.data.slug;

      router.push(`/${targetSlug}/admin`);
      router.refresh();
    } catch {
      setSubmitError(
        "No pudimos conectar con el servidor. Verifica tu conexión e inténtalo de nuevo."
      );
      setIsSubmitting(false);
      requestAnimationFrame(() => {
        alertRef.current?.focus();
      });
    }
  };

  const selectedTheme =
    THEME_CATALOG.find((item) => item.id === themeId) ?? THEME_CATALOG[0];

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-col gap-6 rounded-2xl border border-subtle bg-surface p-5 sm:p-8"
    >
      {submitError ? (
        <div
          ref={alertRef}
          role="alert"
          tabIndex={-1}
          className="rounded-xl border border-state-conflict-border bg-state-conflict-bg px-4 py-3.5 text-[0.9375rem] leading-relaxed text-state-conflict"
        >
          {submitError}
        </div>
      ) : null}

      {/* 1. Datos del negocio */}
      <section aria-labelledby="registro-negocio-heading" className="space-y-4">
        <div>
          <h2
            id="registro-negocio-heading"
            className="text-lg font-semibold tracking-tight text-primary"
          >
            Datos de tu negocio
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            Así verán tus clientes el encabezado y el enlace de tu agenda.
          </p>
        </div>

        <div>
          <label
            htmlFor="register-business-name"
            className="block text-sm font-medium text-primary"
          >
            Nombre del negocio
          </label>
          <input
            ref={businessNameRef}
            id="register-business-name"
            name="businessName"
            data-field="businessName"
            type="text"
            required
            maxLength={120}
            autoComplete="organization"
            placeholder="Ej. Estudio Botánico Reforma"
            value={businessName}
            onChange={handleBusinessNameChange}
            onBlur={handleBlur}
            aria-invalid={shouldShowError("businessName")}
            aria-describedby={
              shouldShowError("businessName")
                ? "register-business-name-error"
                : undefined
            }
            className="mt-1.5 block min-h-[48px] w-full rounded-xl border border-subtle bg-canvas px-3.5 py-2.5 text-base text-primary placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
          {shouldShowError("businessName") ? (
            <p
              id="register-business-name-error"
              role="alert"
              className="mt-1.5 text-sm font-medium text-state-conflict"
            >
              {fieldErrors.businessName}
            </p>
          ) : null}
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="register-slug"
              className="block text-sm font-medium text-primary"
            >
              Enlace público para reservar
            </label>
            {isSlugManuallyEdited && businessName.trim().length >= 2 ? (
              <button
                type="button"
                onClick={handleResetSuggestedSlug}
                className="text-xs font-semibold text-accent underline underline-offset-2 hover:text-accent-hover"
              >
                Usar sugerencia automática
              </button>
            ) : null}
          </div>
          <div className="mt-1.5 flex min-h-[48px] items-center rounded-xl border border-subtle bg-canvas px-3.5 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
            <span className="select-none pr-1 text-sm text-muted">/</span>
            <input
              ref={slugRef}
              id="register-slug"
              name="slug"
              data-field="slug"
              type="text"
              required
              maxLength={60}
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              placeholder="estudio-botanico-reforma"
              value={slug}
              onChange={handleSlugChange}
              onBlur={handleBlur}
              aria-invalid={shouldShowError("slug")}
              aria-describedby={
                shouldShowError("slug")
                  ? "register-slug-error register-slug-hint"
                  : "register-slug-hint"
              }
              className="block min-h-[46px] w-full bg-transparent py-2 text-base font-medium text-primary placeholder:font-normal placeholder:text-muted focus:outline-none"
            />
          </div>
          <p id="register-slug-hint" className="mt-1 text-xs text-muted">
            Tu agenda quedará disponible en{" "}
            <span className="font-medium text-primary">
              /{slug.trim() || "tu-negocio"}
            </span>{" "}
            y tu panel en{" "}
            <span className="font-medium text-primary">
              /{slug.trim() || "tu-negocio"}/admin
            </span>
            .
          </p>
          {shouldShowError("slug") ? (
            <p
              id="register-slug-error"
              role="alert"
              className="mt-1.5 text-sm font-medium text-state-conflict"
            >
              {fieldErrors.slug}
            </p>
          ) : null}
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-primary">
            Tipo principal de atención
          </legend>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {NICHE_OPTIONS.map((option) => {
              const isSelected = niche === option.value;
              return (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                    isSelected
                      ? "border-accent bg-accent-soft"
                      : "border-subtle bg-canvas hover:bg-subtle"
                  }`}
                >
                  <input
                    type="radio"
                    name="niche"
                    value={option.value}
                    checked={isSelected}
                    onChange={() => setNiche(option.value)}
                    className="mt-1 h-4 w-4 accent-current text-accent"
                  />
                  <span className="block">
                    <span className="block text-sm font-semibold text-primary">
                      {option.title}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                      {option.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      </section>

      <hr className="border-subtle" />

      {/* 2. Cuenta del titular */}
      <section aria-labelledby="registro-titular-heading" className="space-y-4">
        <div>
          <h2
            id="registro-titular-heading"
            className="text-lg font-semibold tracking-tight text-primary"
          >
            Tu acceso como titular
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            Con estos datos entrarás a configurar horarios, servicios y citas.
          </p>
        </div>

        <div>
          <label
            htmlFor="register-display-name"
            className="block text-sm font-medium text-primary"
          >
            Tu nombre
          </label>
          <input
            ref={displayNameRef}
            id="register-display-name"
            name="displayName"
            data-field="displayName"
            type="text"
            required
            maxLength={120}
            autoComplete="name"
            placeholder="Ej. Valeria Méndez"
            value={displayName}
            onChange={(event) => {
              const nextValue = event.target.value;
              setDisplayName(nextValue);
              setSubmitError(null);
              if (fieldErrors.displayName) {
                const nextErrors = validateRegisterValues(
                  getCurrentValues({ displayName: nextValue })
                );
                setFieldErrors((prev) => ({
                  ...prev,
                  displayName: nextErrors.displayName
                }));
              }
            }}
            onBlur={handleBlur}
            aria-invalid={shouldShowError("displayName")}
            aria-describedby={
              shouldShowError("displayName")
                ? "register-display-name-error"
                : undefined
            }
            className="mt-1.5 block min-h-[48px] w-full rounded-xl border border-subtle bg-canvas px-3.5 py-2.5 text-base text-primary placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
          {shouldShowError("displayName") ? (
            <p
              id="register-display-name-error"
              role="alert"
              className="mt-1.5 text-sm font-medium text-state-conflict"
            >
              {fieldErrors.displayName}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="register-email"
            className="block text-sm font-medium text-primary"
          >
            Correo electrónico
          </label>
          <input
            ref={emailRef}
            id="register-email"
            name="email"
            data-field="email"
            type="email"
            inputMode="email"
            required
            spellCheck={false}
            autoCapitalize="none"
            autoComplete="email"
            placeholder="nombre@tunegocio.mx"
            value={email}
            onChange={(event) => {
              const nextValue = event.target.value;
              setEmail(nextValue);
              setSubmitError(null);
              if (fieldErrors.email) {
                const nextErrors = validateRegisterValues(
                  getCurrentValues({ email: nextValue })
                );
                setFieldErrors((prev) => ({
                  ...prev,
                  email: nextErrors.email
                }));
              }
            }}
            onBlur={handleBlur}
            aria-invalid={shouldShowError("email")}
            aria-describedby={
              shouldShowError("email") ? "register-email-error" : undefined
            }
            className="mt-1.5 block min-h-[48px] w-full rounded-xl border border-subtle bg-canvas px-3.5 py-2.5 text-base text-primary placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
          {shouldShowError("email") ? (
            <p
              id="register-email-error"
              role="alert"
              className="mt-1.5 text-sm font-medium text-state-conflict"
            >
              {fieldErrors.email}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="register-password"
            className="block text-sm font-medium text-primary"
          >
            Contraseña
          </label>
          <div className="mt-1.5 flex min-h-[48px] items-center rounded-xl border border-subtle bg-canvas pr-2 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
            <input
              ref={passwordRef}
              id="register-password"
              name="password"
              data-field="password"
              type={showPassword ? "text" : "password"}
              required
              minLength={10}
              maxLength={128}
              autoComplete="new-password"
              placeholder="Mínimo 10 caracteres con letra y número"
              value={password}
              onChange={(event) => {
                const nextValue = event.target.value;
                setPassword(nextValue);
                setSubmitError(null);
                if (fieldErrors.password) {
                  const nextErrors = validateRegisterValues(
                    getCurrentValues({ password: nextValue })
                  );
                  setFieldErrors((prev) => ({
                    ...prev,
                    password: nextErrors.password
                  }));
                }
              }}
              onBlur={handleBlur}
              aria-invalid={shouldShowError("password")}
              aria-describedby="register-password-rules register-password-error"
              className="block min-h-[46px] w-full bg-transparent px-3.5 py-2 text-base text-primary placeholder:text-muted focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="touch-target inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-lg px-3 text-xs font-semibold text-muted hover:bg-subtle hover:text-primary"
            >
              {showPassword ? "Ocultar" : "Mostrar"}
            </button>
          </div>

          <ul
            id="register-password-rules"
            aria-live="polite"
            className="mt-2 grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-3"
          >
            <li
              className={`flex items-center gap-1.5 ${
                passwordHasMinLength
                  ? "font-semibold text-accent"
                  : "text-muted"
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-2 w-2 rounded-full ${
                  passwordHasMinLength ? "bg-accent" : "bg-strong"
                }`}
              />
              <span>10 caracteres o más</span>
            </li>
            <li
              className={`flex items-center gap-1.5 ${
                passwordHasLetter ? "font-semibold text-accent" : "text-muted"
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-2 w-2 rounded-full ${
                  passwordHasLetter ? "bg-accent" : "bg-strong"
                }`}
              />
              <span>Al menos una letra</span>
            </li>
            <li
              className={`flex items-center gap-1.5 ${
                passwordHasDigit ? "font-semibold text-accent" : "text-muted"
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-2 w-2 rounded-full ${
                  passwordHasDigit ? "bg-accent" : "bg-strong"
                }`}
              />
              <span>Al menos un número</span>
            </li>
          </ul>

          {shouldShowError("password") ? (
            <p
              id="register-password-error"
              role="alert"
              className="mt-1.5 text-sm font-medium text-state-conflict"
            >
              {fieldErrors.password}
            </p>
          ) : null}
        </div>
      </section>

      <hr className="border-subtle" />

      {/* 3. Paleta inicial (8 temas) */}
      <fieldset className="space-y-3">
        <legend className="text-base font-semibold tracking-tight text-primary">
          Color inicial de tu agenda
        </legend>
        <p className="text-sm text-muted">
          Puedes cambiarlo después en cualquier momento desde tu panel.
          {selectedTheme ? ` Seleccionado: ${selectedTheme.name}.` : ""}
        </p>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {THEME_CATALOG.map((theme) => {
            const isSelected = theme.id === themeId;
            return (
              <label
                key={theme.id}
                className={`flex min-h-[64px] cursor-pointer flex-col justify-between rounded-xl border p-3 transition-colors ${
                  isSelected
                    ? "border-accent bg-accent-soft"
                    : "border-subtle bg-canvas hover:bg-subtle"
                }`}
              >
                <input
                  type="radio"
                  name="themeId"
                  value={theme.id}
                  checked={isSelected}
                  onChange={() => {
                    pendingInitialThemeRef.current = null;
                    setThemeId(theme.id);
                    globalTheme.setThemeId(theme.id);
                  }}
                  className="sr-only"
                />
                <span className="flex items-center gap-1.5" aria-hidden="true">
                  <span
                    className="h-4 w-4 rounded-full border border-black/15"
                    style={{ backgroundColor: theme.lightSwatches.bg }}
                  />
                  <span
                    className="h-4 w-4 rounded-full border border-black/15"
                    style={{ backgroundColor: theme.lightSwatches.spine }}
                  />
                  <span
                    className="h-4 w-4 rounded-full border border-black/15"
                    style={{ backgroundColor: theme.lightSwatches.accent }}
                  />
                  <span
                    className="h-3 w-3 rounded-full border border-black/15"
                    style={{ backgroundColor: theme.lightSwatches.marker }}
                  />
                </span>
                <span className="mt-2 block text-xs font-semibold text-primary">
                  {theme.name}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <hr className="border-subtle" />

      {/* 4. Aviso de privacidad simplificado y consentimiento expreso */}
      <section aria-labelledby="registro-legal-heading" className="space-y-4">
        <div className="rounded-xl border border-subtle bg-canvas p-4 text-xs leading-relaxed text-muted">
          <h2
            id="registro-legal-heading"
            className="text-sm font-semibold text-primary"
          >
            {simplifiedPrivacy.heading}
          </h2>
          <p className="mt-1.5">{simplifiedPrivacy.summary}</p>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            {simplifiedPrivacy.points.map((point, index) => (
              <li key={`privacy-point-${index}`}>{point}</li>
            ))}
          </ul>
          <p className="mt-2">
            Consulta el documento completo antes de continuar en{" "}
            <Link
              href="/privacidad"
              className="font-semibold text-accent underline underline-offset-2"
            >
              Aviso de privacidad integral
            </Link>
            .
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <label
              htmlFor="register-accept-terms"
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-subtle bg-canvas px-3.5 py-3 text-sm leading-relaxed text-primary hover:bg-subtle"
            >
              <input
                ref={acceptTermsRef}
                id="register-accept-terms"
                name="acceptTerms"
                data-field="acceptTerms"
                type="checkbox"
                checked={acceptTerms}
                onChange={(event) => {
                  const nextChecked = event.target.checked;
                  setAcceptTerms(nextChecked);
                  setTouched((prev) => ({ ...prev, acceptTerms: true }));
                  const nextErrors = validateRegisterValues(
                    getCurrentValues({ acceptTerms: nextChecked })
                  );
                  setFieldErrors((prev) => ({
                    ...prev,
                    acceptTerms: nextErrors.acceptTerms
                  }));
                }}
                aria-invalid={shouldShowError("acceptTerms")}
                aria-describedby={
                  shouldShowError("acceptTerms")
                    ? "register-accept-terms-error"
                    : undefined
                }
                className="mt-1 h-4 w-4 shrink-0 rounded accent-current text-accent"
              />
              <span>
                He leído y acepto los{" "}
                <Link
                  href="/terminos"
                  className="font-semibold text-accent underline underline-offset-2"
                >
                  Términos y condiciones de uso
                </Link>
                .
              </span>
            </label>
            {shouldShowError("acceptTerms") ? (
              <p
                id="register-accept-terms-error"
                role="alert"
                className="mt-1.5 text-sm font-medium text-state-conflict"
              >
                {fieldErrors.acceptTerms}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="register-accept-privacy"
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-subtle bg-canvas px-3.5 py-3 text-sm leading-relaxed text-primary hover:bg-subtle"
            >
              <input
                ref={acceptPrivacyRef}
                id="register-accept-privacy"
                name="acceptPrivacy"
                data-field="acceptPrivacy"
                type="checkbox"
                checked={acceptPrivacy}
                onChange={(event) => {
                  const nextChecked = event.target.checked;
                  setAcceptPrivacy(nextChecked);
                  setTouched((prev) => ({ ...prev, acceptPrivacy: true }));
                  const nextErrors = validateRegisterValues(
                    getCurrentValues({ acceptPrivacy: nextChecked })
                  );
                  setFieldErrors((prev) => ({
                    ...prev,
                    acceptPrivacy: nextErrors.acceptPrivacy
                  }));
                }}
                aria-invalid={shouldShowError("acceptPrivacy")}
                aria-describedby={
                  shouldShowError("acceptPrivacy")
                    ? "register-accept-privacy-error"
                    : undefined
                }
                className="mt-1 h-4 w-4 shrink-0 rounded accent-current text-accent"
              />
              <span>
                He leído y otorgo mi consentimiento conforme al{" "}
                <Link
                  href="/privacidad"
                  className="font-semibold text-accent underline underline-offset-2"
                >
                  Aviso de privacidad integral
                </Link>
                .
              </span>
            </label>
            {shouldShowError("acceptPrivacy") ? (
              <p
                id="register-accept-privacy-error"
                role="alert"
                className="mt-1.5 text-sm font-medium text-state-conflict"
              >
                {fieldErrors.acceptPrivacy}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-3 pt-1">
        <button
          type="submit"
          disabled={isSubmitting}
          className="ui-press touch-target inline-flex min-h-[50px] w-full items-center justify-center rounded-xl bg-accent px-5 py-3 text-base font-semibold text-accent-contrast transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting
            ? "Creando tu agenda..."
            : "Crear cuenta y abrir mi panel"}
        </button>

        <p className="text-center text-sm text-muted">
          ¿Ya tienes una cuenta creada?{" "}
          <Link
            href="/admin/login"
            className="font-semibold text-accent underline underline-offset-2 hover:text-accent-hover"
          >
            Entrar a mi panel
          </Link>
        </p>
      </div>
    </form>
  );
}
