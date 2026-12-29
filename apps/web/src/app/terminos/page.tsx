import type { Metadata } from "next";
import Link from "next/link";
import {
  CURRENT_LEGAL_EFFECTIVE_DATE,
  CURRENT_LEGAL_VERSION,
  getTermsSections
} from "../../lib/legal";
import { SITE_CONFIG } from "../../lib/site-config";

export const metadata: Metadata = {
  title: {
    absolute: `Términos y condiciones de uso | ${SITE_CONFIG.brandName}`
  },
  description:
    "Condiciones claras de uso, reservas, avisos por WhatsApp y transparencia electrónica conforme a la legislación mexicana."
};

export default function TermsOfServicePage() {
  const sections = getTermsSections();

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-primary">
      <header className="border-b border-subtle bg-canvas">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link
            href="/"
            className="touch-target inline-flex min-h-[44px] items-center gap-2.5 rounded-xl pr-2 text-base font-semibold tracking-tight text-primary"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <rect x="4" y="3.5" width="16" height="17" rx="2.5" />
                <path d="M8 3.5v17" />
                <path d="M13 3.5v6l2-1.5 2 1.5v-6" />
              </svg>
            </span>
            <span>{SITE_CONFIG.brandName}</span>
          </Link>

          <nav
            aria-label="Navegación legal"
            className="flex flex-wrap items-center gap-2"
          >
            <Link
              href="/"
              className="touch-target inline-flex min-h-[44px] items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:bg-subtle hover:text-primary"
            >
              Volver al inicio
            </Link>
            <Link
              href="/privacidad"
              className="touch-target inline-flex min-h-[44px] items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:bg-subtle hover:text-primary"
            >
              Aviso de privacidad
            </Link>
            <Link
              href="/registro"
              className="touch-target inline-flex min-h-[44px] items-center justify-center rounded-xl border border-subtle bg-surface px-3.5 text-sm font-semibold text-accent hover:bg-subtle"
            >
              Crear cuenta
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        <article className="rounded-2xl border border-subtle bg-surface p-6 sm:p-10">
          <div className="border-b border-subtle pb-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              Transparencia en medios electrónicos
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-primary sm:text-3xl">
              Términos y condiciones de uso
            </h1>
            <p className="mt-3 max-w-[65ch] text-base leading-relaxed text-muted">
              Reglas claras sobre el funcionamiento de la agenda, confirmaciones
              de citas, mensajería operativa por WhatsApp y responsabilidades de
              cada establecimiento.
            </p>
            <dl className="mt-5 grid grid-cols-1 gap-3 rounded-xl border border-subtle bg-canvas p-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="font-medium text-muted">Versión documental</dt>
                <dd className="mt-0.5 font-semibold text-primary">
                  {CURRENT_LEGAL_VERSION}
                </dd>
              </div>
              <div>
                <dt className="font-medium text-muted">Vigencia y revisión</dt>
                <dd className="mt-0.5 font-semibold text-primary">
                  {CURRENT_LEGAL_EFFECTIVE_DATE}
                </dd>
              </div>
              <div>
                <dt className="font-medium text-muted">Atención y soporte</dt>
                <dd className="mt-0.5 break-all font-semibold text-accent">
                  <a
                    href={`mailto:${SITE_CONFIG.contactEmail}`}
                    className="underline underline-offset-2"
                  >
                    {SITE_CONFIG.contactEmail}
                  </a>
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-8 space-y-8">
            {sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                aria-labelledby={`${section.id}-heading`}
                className="space-y-3"
              >
                <h2
                  id={`${section.id}-heading`}
                  className="text-lg font-semibold tracking-tight text-primary sm:text-xl"
                >
                  {section.title}
                </h2>
                {section.paragraphs.map((paragraph, index) => (
                  <p
                    key={`${section.id}-p-${index}`}
                    className="text-[0.96875rem] leading-relaxed text-muted"
                  >
                    {paragraph}
                  </p>
                ))}
                {section.bullets ? (
                  <ul className="mt-2 list-disc space-y-2 pl-5 text-[0.96875rem] leading-relaxed text-muted">
                    {section.bullets.map((bullet, index) => (
                      <li key={`${section.id}-b-${index}`}>{bullet}</li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))}
          </div>

          <footer className="mt-10 flex flex-col gap-4 border-t border-subtle pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm text-muted">
              <p className="font-medium text-primary">
                {SITE_CONFIG.legalControllerName}
              </p>
              <p>{SITE_CONFIG.businessLocation}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/"
                className="touch-target inline-flex min-h-[44px] items-center justify-center rounded-xl border border-subtle bg-canvas px-4 text-sm font-medium text-primary hover:bg-subtle"
              >
                Ir a la portada
              </Link>
              <Link
                href="/registro"
                className="touch-target inline-flex min-h-[44px] items-center justify-center rounded-xl bg-accent px-4 text-sm font-semibold text-accent-contrast hover:bg-accent-hover"
              >
                Crear cuenta de negocio
              </Link>
            </div>
          </footer>
        </article>
      </main>
    </div>
  );
}
