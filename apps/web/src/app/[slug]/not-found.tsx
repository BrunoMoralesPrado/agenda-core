import Link from "next/link";
import {
  AlertCircleIcon,
  ChevronLeftIcon
} from "../../components/booking/icons";

export default function TenantNotFoundPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-primary">
      <header className="border-b border-subtle bg-surface">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between px-4 py-4 sm:px-6">
          <Link
            href="/"
            className="text-base font-semibold tracking-tight text-primary"
          >
            Agenda Core
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-subtle bg-surface p-6 sm:p-8">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-subtle bg-subtle text-muted">
            <AlertCircleIcon size={22} />
          </span>

          <h1 className="mt-4 text-[1.75rem] font-bold leading-[1.2] tracking-[-0.025em] text-primary sm:text-[2rem]">
            No encontramos este negocio
          </h1>

          <p className="mt-3 max-w-[60ch] text-base leading-[1.55] text-muted">
            Revisa que la dirección esté bien escrita o vuelve al directorio
            principal para elegir uno de los espacios disponibles.
          </p>

          <div className="mt-6">
            <Link
              href="/"
              className="touch-target inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3 text-base font-semibold text-accent-contrast transition-colors hover:bg-accent-hover"
            >
              <ChevronLeftIcon size={18} />
              <span>Volver al inicio</span>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
