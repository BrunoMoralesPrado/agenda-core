import {
  isColorMode,
  isThemeId,
  type ColorMode,
  type TenantNiche,
  type ThemeId
} from "@agenda-core/core";
import type { Metadata } from "next";
import Link from "next/link";
import { BrandLogo } from "../../components/brand/BrandLogo";
import { RegisterAccountForm } from "../../components/legal/RegisterAccountForm";
import { ThemeSwitcher } from "../../components/theme/ThemeSwitcher";
import { SITE_CONFIG } from "../../lib/site-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    absolute: `Crear cuenta de negocio | ${SITE_CONFIG.brandName}`
  },
  description:
    "Abre la agenda en línea de tu negocio en un minuto con enlace propio, horarios flexibles y protección de datos."
};

interface RegisterPageProps {
  readonly searchParams: Promise<{
    readonly theme?: string;
    readonly mode?: string;
    readonly niche?: string;
  }>;
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const params = await searchParams;

  const initialThemeId: ThemeId | undefined =
    typeof params.theme === "string" && isThemeId(params.theme)
      ? params.theme
      : undefined;

  const initialColorMode: ColorMode | undefined =
    typeof params.mode === "string" && isColorMode(params.mode)
      ? params.mode
      : undefined;

  const initialNiche: TenantNiche | undefined =
    params.niche === "fitness" || params.niche === "clinic"
      ? params.niche
      : undefined;

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-primary">
      <header className="sticky top-0 z-40 border-b border-subtle bg-canvas/95 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link
            href="/"
            aria-label={`${SITE_CONFIG.brandName} — Inicio`}
            className="touch-target inline-flex min-h-[44px] items-center rounded-xl pr-2"
          >
            <BrandLogo size="sm" />
          </Link>

          <div className="flex items-center gap-2">
            <ThemeSwitcher variant="compact" />
            <Link
              href="/admin/login"
              className="touch-target inline-flex min-h-[44px] items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:bg-subtle hover:text-primary"
            >
              Iniciar sesión
            </Link>
            <Link
              href="/"
              className="touch-target hidden min-h-[44px] items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:bg-subtle hover:text-primary sm:inline-flex"
            >
              Portada
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-8 sm:px-6 sm:py-12">
        <div>
          <h1 className="font-serif text-[2rem] leading-[1.12] tracking-tight text-primary sm:text-[2.45rem]">
            Crea la agenda en línea de tu negocio
          </h1>
          <p className="mt-2 max-w-[60ch] text-base leading-relaxed text-muted">
            Obtén un enlace propio para que tus clientes aparten horario sin
            encimarse, con horarios laborales y servicios editables desde tu
            panel.
          </p>
        </div>

        <div className="mt-6">
          <RegisterAccountForm
            initialThemeId={initialThemeId}
            initialColorMode={initialColorMode}
            initialNiche={initialNiche}
          />
        </div>
      </main>
    </div>
  );
}
