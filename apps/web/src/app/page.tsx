import Link from "next/link";
import {
  ConflictGuardIllustration,
  MobileInstallIllustration,
  WhatsAppReminderIllustration
} from "@/components/brand/AgendaIllustrations";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { BusinessShowcaseCarousel } from "@/components/landing/BusinessShowcaseCarousel";
import { HeroAgendaPreview } from "@/components/landing/HeroAgendaPreview";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { InstallAppButton } from "@/components/pwa/InstallAppButton";
import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";

const HOW_IT_WORKS_STEPS = [
  {
    step: "1",
    title: "Abre tu cuenta y anota tus servicios",
    description:
      "Indica cuánto dura cada atención y en qué días y horarios recibes clientes."
  },
  {
    step: "2",
    title: "Comparte tu enlace en WhatsApp o redes",
    description:
      "Quien entra ve solo los horarios libres de hoy y aparta su lugar en segundos."
  },
  {
    step: "3",
    title: "Consulta tu día listo desde el celular",
    description:
      "Revisa quién sigue, agrega citas de mostrador o bloquea una tarde cuando lo necesites."
  }
] as const;

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-primary">
      {/* Cabecera limpia y balanceada */}
      <header className="sticky top-0 z-40 border-b border-subtle bg-canvas/95 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/"
            aria-label="Agenda Core — Inicio"
            className="rounded-xl py-1"
          >
            <BrandLogo size="md" />
          </Link>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <ThemeSwitcher variant="compact" />
            <InstallAppButton className="hidden sm:inline-flex" />
            <Link
              href="/admin/login"
              className="ui-press inline-flex min-h-[44px] items-center justify-center rounded-xl border border-subtle bg-surface px-3 py-2 text-[0.875rem] font-medium text-primary hover:border-strong sm:px-3.5"
            >
              Iniciar sesión
            </Link>
            <Link
              href="/registro"
              className="ui-press inline-flex min-h-[44px] items-center justify-center rounded-xl bg-accent px-3.5 py-2 text-[0.875rem] font-semibold text-accent-contrast hover:bg-accent-hover sm:px-4"
            >
              Crear cuenta
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero dividido editorial */}
        <section className="mx-auto w-full max-w-6xl px-4 pb-14 pt-10 sm:px-6 sm:pb-20 sm:pt-16">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="ui-enter lg:col-span-6">
              <h1 className="font-serif text-[2.45rem] leading-[1.06] tracking-[-0.015em] text-primary sm:text-[3.25rem] lg:text-[3.55rem]">
                Tu agenda de siempre, ahora reservada sola por tus clientes
              </h1>

              <p className="mt-4 max-w-[46ch] text-[1.0625rem] leading-[1.55] text-muted">
                Comparte tu enlace, recibe citas confirmadas al instante en tu
                celular y olvídate de contestar mensajes a medianoche.
              </p>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link
                  href="/registro"
                  className="ui-press touch-target inline-flex min-h-[50px] items-center justify-center rounded-xl bg-accent px-6 py-3 text-[1rem] font-semibold text-accent-contrast hover:bg-accent-hover"
                >
                  Crear cuenta gratis
                </Link>
                <a
                  href="#ejemplos"
                  className="ui-press touch-target inline-flex min-h-[50px] items-center justify-center rounded-xl border border-strong bg-surface px-5 py-3 text-[1rem] font-medium text-primary hover:border-accent hover:text-accent"
                >
                  Ver negocios de prueba
                </a>
              </div>

              <ul
                aria-label="Características principales"
                className="mt-8 grid gap-2.5 border-t border-subtle pt-6 text-[0.9375rem] text-muted sm:grid-cols-3 sm:gap-4"
              >
                <li className="flex items-start gap-2">
                  <span
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                    aria-hidden="true"
                  />
                  <span>Horarios actualizados al instante en pantalla</span>
                </li>
                <li className="flex items-start gap-2">
                  <span
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-marker"
                    aria-hidden="true"
                  />
                  <span>Confirmación y avisos directos por WhatsApp</span>
                </li>
                <li className="flex items-start gap-2">
                  <span
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                    aria-hidden="true"
                  />
                  <span>Se instala como app en Android y iPhone</span>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-6">
              <HeroAgendaPreview />
            </div>
          </div>
        </section>

        {/* Carrusel interactivo por giro de negocio */}
        <BusinessShowcaseCarousel />

        {/* Por qué elegirnos — composición editorial asimétrica */}
        <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="max-w-2xl">
            <h2 className="font-serif text-[2rem] leading-[1.12] text-primary sm:text-[2.5rem]">
              Pensada para atender gente real, no para llenar tablas complicadas
            </h2>
            <p className="mt-2.5 max-w-[56ch] text-[1rem] leading-[1.55] text-muted">
              Resuelve los tropiezos diarios del mostrador: citas que se
              empalman, clientes que olvidan la hora y cambios de último minuto.
            </p>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-12">
            {/* Tarjeta ancla oscura (lomo editorial) */}
            <article className="flex flex-col justify-between rounded-2xl bg-spine p-6 text-spine-ink sm:p-8 lg:col-span-5">
              <div>
                <span className="inline-block h-1.5 w-10 rounded-full bg-marker" />
                <h3 className="mt-5 font-serif text-[1.75rem] leading-[1.15] text-spine-ink sm:text-[2rem]">
                  Cero citas encimadas, aunque dos personas toquen la misma hora
                </h3>
                <p className="mt-3 text-[0.9375rem] leading-[1.6] text-spine-muted">
                  Si dos clientes intentan apartar las 11:00 al mismo tiempo, la
                  primera reserva cierra el lugar y la segunda recibe al
                  instante los demás horarios libres, sin borrarle su nombre ni
                  su teléfono.
                </p>
              </div>

              <div className="mt-8 rounded-xl bg-canvas p-3 text-primary">
                <ConflictGuardIllustration className="h-auto w-full" />
              </div>
            </article>

            {/* Columna derecha escalonada */}
            <div className="flex flex-col gap-6 lg:col-span-7">
              <article className="grid items-center gap-6 rounded-2xl border border-subtle bg-surface p-6 sm:grid-cols-12 sm:p-7">
                <div className="sm:col-span-7">
                  <h3 className="text-[1.25rem] font-semibold leading-snug text-primary">
                    Avisos por WhatsApp para reducir inasistencias
                  </h3>
                  <p className="mt-2.5 text-[0.9375rem] leading-[1.55] text-muted">
                    Tus clientes reciben la fecha y hora confirmadas en el chat
                    que ya revisan todos los días, sin obligarlos a crear
                    cuentas ni recordar contraseñas.
                  </p>
                </div>
                <div className="sm:col-span-5">
                  <WhatsAppReminderIllustration className="mx-auto h-auto w-full max-w-[14.5rem]" />
                </div>
              </article>

              <div className="grid gap-6 sm:grid-cols-2">
                <article className="rounded-2xl border border-subtle bg-surface p-6">
                  <h3 className="text-[1.125rem] font-semibold leading-snug text-primary">
                    Enlace propio y horarios a tu ritmo
                  </h3>
                  <p className="mt-2.5 text-[0.9375rem] leading-[1.55] text-muted">
                    Ajusta tu jornada por día de la semana, separa horarios por
                    especialista o bloquea una tarde imprevista en un par de
                    toques.
                  </p>
                </article>

                <article className="rounded-2xl border border-subtle bg-surface p-6">
                  <h3 className="text-[1.125rem] font-semibold leading-snug text-primary">
                    Datos resguardados por negocio
                  </h3>
                  <p className="mt-2.5 text-[0.9375rem] leading-[1.55] text-muted">
                    Cada cuenta mantiene sus citas y clientes completamente
                    aislados, con aceptación de aviso de privacidad integrada al
                    reservar.
                  </p>
                </article>
              </div>
            </div>
          </div>
        </section>

        {/* Así de fácil se usa (3 pasos reales) + Bloque de instalación móvil */}
        <section className="border-t border-subtle bg-subtle/40 py-16 sm:py-24">
          <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:items-start lg:gap-12">
            {/* 3 pasos claros */}
            <div className="lg:col-span-7">
              <h2 className="font-serif text-[2rem] leading-[1.12] text-primary sm:text-[2.45rem]">
                Así de fácil empiezas a recibir reservas hoy
              </h2>
              <p className="mt-2.5 max-w-[52ch] text-[1rem] leading-[1.55] text-muted">
                No necesitas instalar programas en una computadora ni pedirle a
                tus clientes que bajen nada.
              </p>

              <ol className="mt-8 flex flex-col divide-y divide-subtle rounded-2xl border border-subtle bg-surface">
                {HOW_IT_WORKS_STEPS.map((item) => (
                  <li
                    key={item.step}
                    className="flex items-start gap-4 p-5 sm:gap-5 sm:p-6"
                  >
                    <span
                      aria-hidden="true"
                      className="font-serif flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-spine text-[1.35rem] leading-none text-spine-ink"
                    >
                      {item.step}
                    </span>
                    <div>
                      <h3 className="text-[1.125rem] font-semibold leading-snug text-primary">
                        {item.title}
                      </h3>
                      <p className="mt-1.5 max-w-[52ch] text-[0.9375rem] leading-[1.55] text-muted">
                        {item.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* Bloque para descargar/instalar la app en el teléfono */}
            <aside
              aria-label="Instalar aplicación en el teléfono"
              className="overflow-hidden rounded-2xl border border-subtle bg-surface lg:col-span-5"
            >
              <div className="h-2 w-full bg-spine" aria-hidden="true" />
              <div className="p-6 sm:p-8">
                <div className="mx-auto max-w-[11.5rem]">
                  <MobileInstallIllustration className="h-auto w-full" />
                </div>

                <h2 className="mt-4 font-serif text-[1.75rem] leading-[1.15] text-primary">
                  Llévala en la pantalla de inicio de tu celular
                </h2>
                <p className="mt-2.5 text-[0.9375rem] leading-[1.55] text-muted">
                  Guarda Agenda Core como aplicación en Android o iPhone para
                  abrir tu agenda en pantalla completa y con un solo toque.
                </p>

                <div className="mt-6 flex flex-col gap-3">
                  <InstallAppButton
                    showAlways={true}
                    variant="primary"
                    label="Instalar en mi teléfono"
                    className="w-full"
                  />
                  <Link
                    href="/registro"
                    className="ui-press touch-target inline-flex min-h-[48px] w-full items-center justify-center rounded-xl border border-strong bg-canvas px-4 py-2.5 text-[0.9375rem] font-semibold text-primary hover:border-accent hover:text-accent"
                  >
                    Registrar mi negocio
                  </Link>
                </div>
              </div>
            </aside>
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  );
}
