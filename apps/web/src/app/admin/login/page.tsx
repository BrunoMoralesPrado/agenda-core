import {
  publicTenantSchema,
  type PublicTenantResponse
} from "@agenda-core/api";
import { listPublicTenants } from "@agenda-core/db";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminLoginForm } from "../../../components/admin/AdminLoginForm";
import { getAuthenticatedAdminSession } from "../../../lib/admin-auth";
import { getWebDb } from "../../../lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    absolute: "Panel del negocio — Iniciar sesión | Agenda Core"
  },
  description:
    "Accede al panel operativo de tu negocio para gestionar citas, catálogo y horarios de atención."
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
      <header className="border-b border-subtle bg-canvas">
        <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link
            href="/"
            className="touch-target inline-flex items-center gap-2.5 rounded-xl pr-2"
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
          </Link>

          <Link
            href="/"
            className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center rounded-xl px-3 text-[0.9375rem] font-medium text-muted hover:bg-subtle hover:text-primary"
          >
            Portada pública
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-12">
        <div className="ui-enter">
          <h1 className="text-[1.75rem] font-bold leading-[1.2] tracking-[-0.025em] text-primary sm:text-[2rem]">
            Entra al panel de tu negocio
          </h1>
          <p className="mt-2.5 max-w-[60ch] text-base leading-[1.55] text-muted">
            Revisa la agenda en vivo, confirma o cancela citas y ajusta tus
            horarios de atención.
          </p>
        </div>

        <div className="ui-enter mt-6">
          <AdminLoginForm
            tenants={tenants}
            initialTenantSlug={initialTenantSlug}
            activeSession={activeSession}
          />
        </div>
      </main>
    </div>
  );
}
