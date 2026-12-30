import {
  publicTenantSchema,
  type PublicTenantResponse
} from "@agenda-core/api";
import { listPublicTenants } from "@agenda-core/db";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminLoginForm } from "../../../components/admin/AdminLoginForm";
import { BrandLogo } from "../../../components/brand/BrandLogo";
import { ThemeSwitcher } from "../../../components/theme/ThemeSwitcher";
import { getAuthenticatedAdminSession } from "../../../lib/admin-auth";
import { getWebDb } from "../../../lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    absolute: "Panel del negocio — Iniciar sesión | Agenda Core"
  },
  description:
    "Abre el cuaderno operativo de tu negocio para revisar citas en vivo, anotar reservas manuales y compartir tu enlace por WhatsApp."
};

interface AdminLoginPageProps {
  readonly searchParams: Promise<{
    readonly tenant?: string | string[];
    readonly switch?: string | string[];
  }>;
}

function readSingleParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return (value[0] ?? "").trim();
  }
  return typeof value === "string" ? value.trim() : "";
}

export default async function AdminLoginPage({
  searchParams
}: AdminLoginPageProps) {
  const [resolvedParams, session, rawTenants] = await Promise.all([
    searchParams,
    getAuthenticatedAdminSession(),
    listPublicTenants(getWebDb())
  ]);

  const isSwitchRequested = readSingleParam(resolvedParams.switch) === "1";

  if (session && !isSwitchRequested) {
    redirect(`/${session.tenant.slug}/admin`);
  }

  const tenants: PublicTenantResponse[] = rawTenants.map((tenant) =>
    publicTenantSchema.parse(tenant)
  );
  const requestedTenantSlug = readSingleParam(resolvedParams.tenant);
  const initialTenantSlug =
    tenants.find((item) => item.slug === requestedTenantSlug)?.slug ??
    tenants[0]?.slug ??
    "";

  const activeSession =
    session && isSwitchRequested
      ? {
          tenantSlug: session.tenant.slug,
          tenantName: session.tenant.name,
          userEmail: session.user.email
        }
      : null;

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-primary">
      <header className="border-b border-subtle bg-surface">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link
            href="/"
            className="touch-target inline-flex items-center rounded-xl pr-2"
          >
            <BrandLogo size="sm" />
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <ThemeSwitcher variant="compact" />
            <Link
              href="/registro"
              className="ui-press touch-target hidden min-h-[44px] items-center justify-center rounded-xl border border-strong bg-surface px-3.5 py-2 text-[0.875rem] font-semibold text-primary hover:border-accent hover:bg-accent-soft sm:inline-flex"
            >
              Crear cuenta
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-12">
        {/* Cuaderno abierto: lomo izquierdo encuadernado + hoja derecha de acceso */}
        <div className="ui-enter grid overflow-hidden rounded-2xl border border-subtle bg-surface lg:grid-cols-[20.5rem_minmax(0,1fr)]">
          {/* Lomo encuadernado */}
          <div className="flex flex-col justify-between gap-6 bg-spine p-6 text-spine-ink sm:p-8">
            <div className="flex flex-col gap-5">
              <div className="inline-flex self-start rounded-xl border border-subtle bg-surface px-3 py-1.5 text-primary">
                <BrandLogo size="sm" />
              </div>

              <div>
                <h1 className="font-serif text-[2rem] leading-[1.1] text-spine-ink sm:text-[2.25rem]">
                  Abre el cuaderno de tu negocio
                </h1>
                <p className="mt-3 text-[0.9375rem] leading-[1.55] text-spine-muted">
                  Revisa las citas del día, anota reservas de mostrador y ajusta
                  tus horarios o días festivos en un solo lugar.
                </p>
              </div>

              <ul className="flex flex-col gap-2.5 border-t border-white/15 pt-4 text-[0.875rem] text-spine-muted">
                <li className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full bg-marker"
                  />
                  <span>Vistas por día, mes y resumen anual</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full bg-marker"
                  />
                  <span>Sincronización inmediata con tu enlace público</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full bg-marker"
                  />
                  <span>Instalable como app en tu teléfono</span>
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-white/15 bg-white/10 p-4">
              <p className="text-[0.875rem] text-spine-muted">
                ¿Aún no tienes tu enlace de reservas?
              </p>
              <Link
                href="/registro"
                className="ui-press touch-target mt-2.5 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-surface px-3.5 py-2 text-center text-[0.875rem] font-semibold text-primary hover:bg-subtle"
              >
                ¿Nuevo negocio? Crear cuenta
              </Link>
            </div>
          </div>

          {/* Hoja derecha del formulario */}
          <div className="relative p-5 sm:p-8">
            <svg
              width="26"
              height="38"
              viewBox="0 0 26 38"
              fill="none"
              aria-hidden="true"
              focusable="false"
              className="pointer-events-none absolute right-6 top-0 hidden sm:block"
            >
              <path d="M2 0H24V35L13 27.5L2 35V0Z" fill="var(--marker)" />
            </svg>

            <AdminLoginForm
              tenants={tenants}
              initialTenantSlug={initialTenantSlug}
              activeSession={activeSession}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
