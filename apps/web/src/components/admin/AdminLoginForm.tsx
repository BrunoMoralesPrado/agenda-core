"use client";

import {
  adminLoginInputSchema,
  adminSessionResponseSchema,
  type PublicTenantResponse
} from "@agenda-core/api";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type FormEvent
} from "react";
import { parseApiErrorMessage } from "./admin-format";
import {
  AlertCircleIcon,
  ChevronDownIcon,
  LockIcon
} from "./admin-icons";

export interface ActiveSessionPreview {
  readonly tenantSlug: string;
  readonly tenantName: string;
  readonly userEmail: string;
}

export interface AdminLoginFormProps {
  readonly tenants: readonly PublicTenantResponse[];
  readonly initialTenantSlug: string;
  readonly activeSession?: ActiveSessionPreview | null;
}

type LoginFieldName = "tenantSlug" | "email" | "password";

type LoginFieldErrors = Partial<Record<LoginFieldName, string>>;

const EMAIL_BASIC_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

function validateLoginValues(values: {
  readonly tenantSlug: string;
  readonly email: string;
  readonly password: string;
}): LoginFieldErrors {
  const errors: LoginFieldErrors = {};

  if (values.tenantSlug.trim().length === 0) {
    errors.tenantSlug = "Selecciona el negocio al que deseas entrar.";
  }

  const normalizedEmail = values.email.trim();
  if (normalizedEmail.length === 0) {
    errors.email = "Escribe tu correo electrónico.";
  } else if (!EMAIL_BASIC_PATTERN.test(normalizedEmail)) {
    errors.email = "Ingresa un correo electrónico válido.";
  }

  if (values.password.length === 0) {
    errors.password = "Escribe tu contraseña.";
  } else if (values.password.length > 128) {
    errors.password = "La contraseña no puede superar 128 caracteres.";
  }

  return errors;
}

const DEMO_ACCOUNTS = [
  {
    tenantSlug: "estudio-pulso-fitness",
    label: "Estudio Pulso Fitness",
    email: "admin@estudio-pulso-demo.example"
  },
  {
    tenantSlug: "consultorio-norte-demo",
    label: "Consultorio Norte Demo",
    email: "admin@consultorio-norte-demo.example"
  }
] as const;

export function AdminLoginForm({
  tenants,
  initialTenantSlug,
  activeSession = null
}: AdminLoginFormProps) {
  const router = useRouter();

  const resolvedInitialSlug =
    tenants.some((item) => item.slug === initialTenantSlug)
      ? initialTenantSlug
      : (tenants[0]?.slug ?? "");

  const [tenantSlug, setTenantSlug] = useState<string>(resolvedInitialSlug);
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);

  const [touched, setTouched] = useState<Record<LoginFieldName, boolean>>({
    tenantSlug: false,
    email: false,
    password: false
  });
  const [hasSubmitted, setHasSubmitted] = useState<boolean>(false);
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const tenantSelectRef = useRef<HTMLSelectElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const alertRef = useRef<HTMLDivElement | null>(null);

  const shouldShowError = (field: LoginFieldName): boolean =>
    Boolean((hasSubmitted || touched[field]) && fieldErrors[field]);

  const handleFieldBlur = (
    event: FocusEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const field = event.currentTarget.dataset.field as
      | LoginFieldName
      | undefined;
    if (!field) {
      return;
    }

    setTouched((prev) => ({ ...prev, [field]: true }));
    const nextErrors = validateLoginValues({ tenantSlug, email, password });
    setFieldErrors((prev) => ({
      ...prev,
      [field]: nextErrors[field]
    }));
  };

  const handleTenantChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextValue = event.target.value;
    setTenantSlug(nextValue);
    setSubmitError(null);

    if (fieldErrors.tenantSlug) {
      const nextErrors = validateLoginValues({
        tenantSlug: nextValue,
        email,
        password
      });
      setFieldErrors((prev) => ({
        ...prev,
        tenantSlug: nextErrors.tenantSlug
      }));
    }
  };

  const handleEmailChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextValue = event.target.value;
    setEmail(nextValue);
    setSubmitError(null);

    if (fieldErrors.email) {
      const nextErrors = validateLoginValues({
        tenantSlug,
        email: nextValue,
        password
      });
      setFieldErrors((prev) => ({
        ...prev,
        email: nextErrors.email
      }));
    }
  };

  const handlePasswordChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextValue = event.target.value;
    setPassword(nextValue);
    setSubmitError(null);

    if (fieldErrors.password) {
      const nextErrors = validateLoginValues({
        tenantSlug,
        email,
        password: nextValue
      });
      setFieldErrors((prev) => ({
        ...prev,
        password: nextErrors.password
      }));
    }
  };

  const handleQuickFillDemo = (demoSlug: string, demoEmail: string) => {
    if (tenants.some((item) => item.slug === demoSlug)) {
      setTenantSlug(demoSlug);
    }
    setEmail(demoEmail);
    setFieldErrors((prev) => ({
      ...prev,
      tenantSlug: undefined,
      email: undefined
    }));
    setSubmitError(null);
    passwordInputRef.current?.focus();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setHasSubmitted(true);
    setSubmitError(null);

    const validationErrors = validateLoginValues({
      tenantSlug,
      email,
      password
    });
    setFieldErrors(validationErrors);

    if (validationErrors.tenantSlug) {
      tenantSelectRef.current?.focus();
      return;
    }
    if (validationErrors.email) {
      emailInputRef.current?.focus();
      return;
    }
    if (validationErrors.password) {
      passwordInputRef.current?.focus();
      return;
    }

    const parsedPayload = adminLoginInputSchema.safeParse({
      tenantSlug,
      email,
      password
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
      const response = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(parsedPayload.data)
      });

      const rawJson: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const message = parseApiErrorMessage(
          rawJson,
          response.status === 401
            ? "Correo, negocio o contraseña incorrectos."
            : "No pudimos iniciar sesión en este momento. Inténtalo de nuevo."
        );
        setSubmitError(message);
        setIsSubmitting(false);
        requestAnimationFrame(() => {
          alertRef.current?.focus();
        });
        return;
      }

      const parsedSession = adminSessionResponseSchema.safeParse(rawJson);
      const targetSlug = parsedSession.success
        ? parsedSession.data.tenant.slug
        : parsedPayload.data.tenantSlug;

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

  const tenantErrorVisible = shouldShowError("tenantSlug");
  const emailErrorVisible = shouldShowError("email");
  const passwordErrorVisible = shouldShowError("password");

  return (
    <div className="flex flex-col gap-5">
      <div className="border-b border-subtle pb-4 sm:pr-8">
        <h2 className="text-[1.375rem] font-semibold leading-tight text-primary">
          Iniciar sesión
        </h2>
        <p className="mt-1 text-[0.9375rem] text-muted">
          Elige tu negocio e ingresa con el correo y contraseña de tu cuenta.
        </p>
      </div>

      {activeSession ? (
        <div className="ui-reveal flex flex-col gap-2.5 rounded-xl border border-subtle bg-subtle px-4 py-3.5 text-[0.9375rem] text-primary sm:flex-row sm:items-center sm:justify-between">
          <p className="leading-[1.45]">
            Sesión abierta como{" "}
            <span className="font-semibold">{activeSession.userEmail}</span> en{" "}
            <span className="font-semibold">{activeSession.tenantName}</span>.
          </p>
          <Link
            href={`/${activeSession.tenantSlug}/admin`}
            className="ui-press touch-target inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-xl border border-strong bg-surface px-3.5 py-2 text-[0.9375rem] font-semibold text-accent hover:border-accent hover:bg-accent-soft"
          >
            Volver a mi agenda
          </Link>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {submitError ? (
          <div
            ref={alertRef}
            role="alert"
            tabIndex={-1}
            className="ui-reveal flex items-start gap-3 rounded-xl border border-state-conflict-border bg-state-conflict-bg px-4 py-3.5 text-[0.9375rem] leading-[1.45] text-state-conflict"
          >
            <AlertCircleIcon size={18} className="mt-0.5 shrink-0" />
            <span>{submitError}</span>
          </div>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="admin-tenant"
            className="text-[0.9375rem] font-semibold text-primary"
          >
            Negocio
          </label>
          <div className="relative">
            <select
              ref={tenantSelectRef}
              id="admin-tenant"
              name="organization"
              data-field="tenantSlug"
              autoComplete="organization"
              required
              disabled={isSubmitting || tenants.length === 0}
              value={tenantSlug}
              aria-invalid={tenantErrorVisible ? "true" : "false"}
              aria-describedby={
                tenantErrorVisible ? "admin-tenant-error" : undefined
              }
              onChange={handleTenantChange}
              onBlur={handleFieldBlur}
              className="touch-target min-h-[48px] w-full appearance-none rounded-xl border border-strong bg-surface py-2.5 pl-3.5 pr-10 text-base text-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {tenants.length === 0 ? (
                <option value="">No hay negocios registrados</option>
              ) : null}
              {tenants.map((tenant) => (
                <option key={tenant.id} value={tenant.slug}>
                  {tenant.name}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted">
              <ChevronDownIcon size={18} />
            </span>
          </div>
          {tenantErrorVisible ? (
            <p
              id="admin-tenant-error"
              className="text-[0.875rem] font-medium text-state-conflict"
            >
              {fieldErrors.tenantSlug}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="admin-email"
            className="text-[0.9375rem] font-semibold text-primary"
          >
            Correo electrónico
          </label>
          <input
            ref={emailInputRef}
            id="admin-email"
            name="email"
            data-field="email"
            type="email"
            autoComplete="username"
            spellCheck={false}
            enterKeyHint="next"
            required
            disabled={isSubmitting}
            value={email}
            placeholder="nombre@negocio.example"
            aria-invalid={emailErrorVisible ? "true" : "false"}
            aria-describedby={
              emailErrorVisible ? "admin-email-error" : undefined
            }
            onChange={handleEmailChange}
            onBlur={handleFieldBlur}
            className="touch-target min-h-[48px] w-full rounded-xl border border-strong bg-surface px-3.5 py-2.5 text-base text-primary placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-60"
          />
          {emailErrorVisible ? (
            <p
              id="admin-email-error"
              className="text-[0.875rem] font-medium text-state-conflict"
            >
              {fieldErrors.email}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="admin-password"
            className="text-[0.9375rem] font-semibold text-primary"
          >
            Contraseña
          </label>
          <div className="flex items-center gap-2">
            <input
              ref={passwordInputRef}
              id="admin-password"
              name="password"
              data-field="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              enterKeyHint="done"
              required
              disabled={isSubmitting}
              value={password}
              aria-invalid={passwordErrorVisible ? "true" : "false"}
              aria-describedby={
                passwordErrorVisible ? "admin-password-error" : undefined
              }
              onChange={handlePasswordChange}
              onBlur={handleFieldBlur}
              className="touch-target min-h-[48px] min-w-0 flex-1 rounded-xl border border-strong bg-surface px-3.5 py-2.5 text-base text-primary disabled:cursor-not-allowed disabled:opacity-60"
            />
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={
                showPassword
                  ? "Ocultar contraseña escrita"
                  : "Mostrar contraseña escrita"
              }
              className="ui-press touch-target inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-xl border border-strong bg-surface px-3.5 py-2.5 text-[0.9375rem] font-medium text-primary hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
            >
              {showPassword ? "Ocultar" : "Mostrar"}
            </button>
          </div>
          {passwordErrorVisible ? (
            <p
              id="admin-password-error"
              className="text-[0.875rem] font-medium text-state-conflict"
            >
              {fieldErrors.password}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={isSubmitting || tenants.length === 0}
          className="ui-press touch-target mt-1 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3 text-base font-semibold text-accent-contrast hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          <LockIcon size={18} />
          <span>{isSubmitting ? "Iniciando sesión..." : "Iniciar sesión"}</span>
        </button>
      </form>

      <p className="text-center text-[0.9375rem] text-muted">
        <Link
          href="/registro"
          className="font-semibold text-accent underline decoration-accent/45 underline-offset-4 hover:decoration-accent"
        >
          ¿Nuevo negocio? Crear cuenta
        </Link>
      </p>

      <aside
        aria-label="Cuentas sintéticas de demostración"
        className="rounded-2xl border border-subtle bg-subtle px-4 py-4 text-[0.8125rem] leading-[1.5] text-muted sm:px-5"
      >
        <p className="font-semibold text-primary">
          Cuentas de prueba para entorno local
        </p>
        <p className="mt-1">
          Toca un negocio de ejemplo para rellenar su nombre y correo:
        </p>
        <ul className="mt-2.5 flex flex-col gap-2">
          {DEMO_ACCOUNTS.map((account) => (
            <li key={account.email}>
              <button
                type="button"
                onClick={() =>
                  handleQuickFillDemo(account.tenantSlug, account.email)
                }
                className="ui-press touch-target flex min-h-[48px] w-full flex-col items-start justify-center rounded-xl border border-subtle bg-surface px-3.5 py-2 text-left hover:border-accent hover:bg-accent-soft sm:flex-row sm:items-center sm:justify-between sm:gap-3"
              >
                <span className="text-[0.875rem] font-semibold text-primary">
                  {account.label}
                </span>
                <span className="font-mono text-[0.8125rem] text-accent">
                  {account.email}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3">
          Contraseña de demostración definida en{" "}
          <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-primary">
            DEMO_ADMIN_PASSWORD
          </code>
          .
        </p>
      </aside>
    </div>
  );
}
