import type { Metadata } from "next";
import Link from "next/link";
import { RegisterAccountForm } from "../../components/legal/RegisterAccountForm";
import { SITE_CONFIG } from "../../lib/site-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    absolute: `Crear cuenta de negocio | ${SITE_CONFIG.brandName}`
  },
  description:
    "Abre la agenda en línea de tu negocio en un minuto con enlace propio, horarios flexibles y protección de datos."
};

export default function RegisterPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-primary">
      <header className="border-b border-subtle bg-canvas">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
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

          <div className="flex items-center gap-2">
            <Link
              href="/admin/login"
              className="touch-target inline-flex min-h-[44px] items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:bg-subtle hover:text-primary"
            >
              Iniciar sesión
            </Link>
            <Link
              href="/"
              className="touch-target inline-flex min-h-[44px] items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:bg-subtle hover:text-primary"
            >
              Portada
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-8 sm:px-6 sm:py-12">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-primary sm:text-3xl">
            Crea la agenda en línea de tu negocio
          </h1>
          <p className="mt-2 max-w-[60ch] text-base leading-relaxed text-muted">
            Obtén un enlace propio para que tus clientes aparten horario sin
            encimarse, con horarios laborales y servicios editables desde tu
            panel.
          </p>
        </div>

        <div className="mt-6">
          <RegisterAccountForm />
        </div>
      </main>
    </div>
  );
}
