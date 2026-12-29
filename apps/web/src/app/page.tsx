import Link from "next/link";
import type { CSSProperties } from "react";

const DEMO_TENANTS = [
  {
    slug: "estudio-pulso-fitness",
    name: "Estudio Pulso Fitness",
    category: "Estudio fitness · demostración",
    summary:
      "Sesiones individuales de entrenamiento funcional y valoración física por instructor.",
    icon: "fitness" as const
  },
  {
    slug: "consultorio-norte-demo",
    name: "Consultorio Norte Demo",
    category: "Consultorio · demostración",
    summary:
      "Consultas individuales programadas por especialista con confirmación inmediata.",
    icon: "clinic" as const
  }
];

function TenantIcon({ kind }: { kind: "fitness" | "clinic" }) {
  if (kind === "fitness") {
    return (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M6.5 6.5v11" />
        <path d="M17.5 6.5v11" />
        <path d="M3.5 9v6" />
        <path d="M20.5 9v6" />
        <path d="M6.5 12h11" />
      </svg>
    );
  }

  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" />
      <path d="M8 2.75v3.5" />
      <path d="M16 2.75v3.5" />
      <path d="M3.5 9.5h17" />
      <path d="M12 12.75v4.5" />
      <path d="M9.75 15h4.5" />
    </svg>
  );
}

type EnterDelayStyle = CSSProperties & {
  readonly "--enter-delay"?: string;
};

function enterDelay(ms: number): EnterDelayStyle {
  return { "--enter-delay": `${ms}ms` };
}

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-primary">
      <header className="border-b border-subtle bg-canvas">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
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
                <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" />
                <path d="M8 2.75v3.5" />
                <path d="M16 2.75v3.5" />
                <path d="M3.5 9.5h17" />
                <path d="M8.5 14l2.25 2.25L15.5 11.5" />
              </svg>
            </span>
            <span className="text-base font-semibold tracking-tight text-primary">
              Agenda Core
            </span>
          </div>

          <Link
            href="/admin/login"
            className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center rounded-xl border border-subtle bg-surface px-3.5 py-2 text-[0.9375rem] font-medium text-primary hover:border-accent hover:bg-accent-soft/45"
          >
            Panel del negocio
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-10 sm:px-6 sm:py-14">
        <div className="ui-enter" style={enterDelay(0)}>
          <h1 className="text-[1.75rem] font-bold leading-[1.2] tracking-[-0.025em] text-primary sm:text-[2rem]">
            Reserva tu lugar sin esperas
          </h1>
          <p className="mt-3 max-w-[65ch] text-base leading-[1.55] text-muted">
            Abre cualquiera de los espacios de prueba para consultar horarios
            libres en tiempo real y apartar una cita desde tu teléfono.
          </p>
        </div>

        <ul
          className="mt-8 flex flex-col gap-3.5"
          aria-label="Espacios de demostración disponibles"
        >
          {DEMO_TENANTS.map((tenant, index) => (
            <li
              key={tenant.slug}
              className="ui-enter"
              style={enterDelay(60 + index * 60)}
            >
              <Link
                href={`/${tenant.slug}`}
                className="ui-press touch-target group flex items-center justify-between gap-4 rounded-2xl border border-subtle bg-surface px-4 py-4 hover:border-accent hover:bg-accent-soft/45 sm:px-5"
              >
                <div className="flex items-start gap-3.5">
                  <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-subtle text-accent transition-colors group-hover:bg-accent-soft">
                    <TenantIcon kind={tenant.icon} />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-[1.125rem] font-semibold leading-[1.35] text-primary">
                      {tenant.name}
                    </span>
                    <span className="mt-0.5 block text-[0.9375rem] font-medium text-accent">
                      {tenant.category}
                    </span>
                    <span className="mt-1.5 block max-w-[60ch] text-[0.9375rem] leading-[1.5] text-muted">
                      {tenant.summary}
                    </span>
                  </div>
                </div>

                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors group-hover:text-accent">
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.75}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <p
          className="ui-enter mt-8 text-[0.8125rem] leading-[1.45] text-muted"
          style={enterDelay(180)}
        >
          Ambos negocios utilizan servicios, horarios y registros ficticios
          exclusivamente con fines de demostración.
        </p>
      </main>
    </div>
  );
}
