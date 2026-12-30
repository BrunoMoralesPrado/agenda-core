"use client";

import { THEME_CATALOG, getThemeDefinition } from "@agenda-core/core";
import Link from "next/link";
import { useState } from "react";
import { useTheme } from "@/components/theme/ThemeProvider";

function SunMiniIcon() {
  return (
    <svg
      width={15}
      height={15}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.25" />
      <path d="M12 19.25v2.25" />
      <path d="M4.93 4.93l1.6 1.6" />
      <path d="M17.47 17.47l1.6 1.6" />
      <path d="M2.5 12h2.25" />
      <path d="M19.25 12h2.25" />
      <path d="M4.93 19.07l1.6-1.6" />
      <path d="M17.47 6.53l1.6-1.6" />
    </svg>
  );
}

function MoonMiniIcon() {
  return (
    <svg
      width={15}
      height={15}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />
    </svg>
  );
}

export function HeroAgendaPreview() {
  const [isSlotReserved, setIsSlotReserved] = useState(false);
  const { themeId, colorMode, resolvedColorMode, setThemeId, setColorMode } =
    useTheme();

  const activeTheme = getThemeDefinition(themeId);
  const isDark = resolvedColorMode === "dark";
  const registerHref = `/registro?theme=${encodeURIComponent(themeId)}&mode=${encodeURIComponent(colorMode)}`;

  const handleToggleLightDark = () => {
    setColorMode(isDark ? "light" : "dark");
  };

  return (
    <div className="relative mx-auto w-full max-w-[32rem]">
      {/* Micro-insignias flotantes discretas sin cubrir contenido en móvil ni escritorio */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-0.5">
        <span className="ui-float-gentle surface-elevated inline-flex items-center gap-2 rounded-full border border-subtle bg-surface px-3 py-1.5 text-[0.75rem] font-medium text-primary">
          <span
            className="live-dot-pulse h-2 w-2 rounded-full bg-state-success"
            aria-hidden="true"
          />
          <span>Confirmación por WhatsApp</span>
        </span>
        <span
          className="ui-float-gentle surface-elevated inline-flex items-center gap-2 rounded-full border border-subtle bg-surface px-3 py-1.5 text-[0.75rem] font-medium text-primary"
          style={{ animationDelay: "1.4s" }}
        >
          <span
            className="h-2 w-2 rounded-full bg-marker"
            aria-hidden="true"
          />
          <span>Cero citas encimadas</span>
        </span>
      </div>

      {/* Cuaderno físico moderno elevado con lomo izquierdo y listón marcapáginas */}
      <div className="surface-elevated relative flex overflow-hidden rounded-2xl border border-subtle bg-surface">
        {/* Lomo encuadernado */}
        <div
          aria-hidden="true"
          className="flex w-9 shrink-0 flex-col items-center justify-between bg-spine py-6 text-spine-muted sm:w-11"
        >
          <span className="h-5 w-[2px] rounded-full bg-current opacity-60" />
          <span className="h-6 w-[2px] rounded-full bg-current opacity-60" />
          <span className="h-6 w-[2px] rounded-full bg-current opacity-60" />
          <span className="h-5 w-[2px] rounded-full bg-current opacity-60" />
        </div>

        {/* Listón marcapáginas superior */}
        <svg
          width="28"
          height="42"
          viewBox="0 0 28 42"
          fill="none"
          aria-hidden="true"
          focusable="false"
          className="pointer-events-none absolute right-5 top-0"
        >
          <path
            d="M4 0H24V37L14 30L4 37V0Z"
            fill="var(--marker)"
            opacity="0.9"
          />
          <path
            d="M10.5 14.5L13 17L18 11.5"
            stroke="var(--bg-surface)"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {/* Hoja principal */}
        <div className="min-w-0 flex-1 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-subtle pb-4 pr-8">
            <div>
              <p className="font-serif text-[1.625rem] leading-[1.1] text-primary sm:text-[1.85rem]">
                Jueves 14 de mayo
              </p>
              <p className="mt-1 text-[0.875rem] text-muted">
                Estudio Pulso · Hoja del día
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-state-success-border bg-state-success-bg px-2.5 py-1 text-[0.75rem] font-medium text-state-success">
              <span
                className="live-dot-pulse h-2 w-2 rounded-full bg-state-success"
                aria-hidden="true"
              />
              En línea
            </span>
          </div>

          <div className="mt-4 flex flex-col gap-2.5">
            {/* Bloque 1: Cita individual confirmada */}
            <div className="flex items-start gap-3 rounded-xl border border-subtle bg-subtle/65 px-3.5 py-3">
              <span className="tabular-nums pt-0.5 text-[0.875rem] font-semibold text-primary">
                09:00
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <p className="text-[0.9375rem] font-semibold text-primary">
                    Valoración física inicial
                  </p>
                  <span className="rounded-md border border-subtle bg-surface px-2 py-0.5 text-[0.75rem] font-medium text-muted">
                    Confirmada
                  </span>
                </div>
                <p className="tabular-nums mt-0.5 text-[0.8125rem] text-muted">
                  Mariana Vega · 50 min · Sala 1
                </p>
              </div>
            </div>

            {/* Bloque 2: Clase grupal con cupo */}
            <div className="flex items-start gap-3 rounded-xl border border-subtle bg-surface px-3.5 py-3">
              <span className="tabular-nums pt-0.5 text-[0.875rem] font-semibold text-primary">
                10:30
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <p className="text-[0.9375rem] font-semibold text-primary">
                    Sesión grupal de fuerza
                  </p>
                  <span className="tabular-nums rounded-md bg-accent-soft px-2 py-0.5 text-[0.75rem] font-semibold text-accent">
                    2 de 6 libres
                  </span>
                </div>
                <p className="tabular-nums mt-0.5 text-[0.8125rem] text-muted">
                  Instructor Diego · 60 min · Cupo controlado
                </p>
              </div>
            </div>

            {/* Bloque 3: Hueco libre interactivo */}
            {!isSlotReserved ? (
              <button
                type="button"
                onClick={() => setIsSlotReserved(true)}
                aria-pressed={false}
                className="ui-press group flex min-h-[64px] w-full items-start gap-3 rounded-xl border border-dashed border-strong bg-canvas/75 px-3.5 py-3 text-left hover:border-accent hover:bg-accent-soft/55"
              >
                <span className="tabular-nums pt-0.5 text-[0.875rem] font-semibold text-accent">
                  12:00
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[0.9375rem] font-semibold text-primary group-hover:text-accent">
                      Horario libre para reservar
                    </span>
                    <span className="rounded-md bg-accent px-2.5 py-0.5 text-[0.75rem] font-semibold text-accent-contrast">
                      Apartar ejemplo
                    </span>
                  </span>
                  <span className="mt-0.5 block text-[0.8125rem] text-muted">
                    Toca aquí para ver cómo se bloquea al instante en tu hoja.
                  </span>
                </span>
              </button>
            ) : (
              <div className="ui-reveal flex items-start gap-3 rounded-xl border border-accent bg-accent-soft/75 px-3.5 py-3">
                <span className="tabular-nums pt-0.5 text-[0.875rem] font-semibold text-accent">
                  12:00
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <p className="text-[0.9375rem] font-semibold text-primary">
                      Apartado por Sofía Herrera
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsSlotReserved(false)}
                      className="ui-press rounded-md border border-strong bg-surface px-2 py-0.5 text-[0.75rem] font-medium text-primary hover:bg-subtle"
                    >
                      Liberar hueco
                    </button>
                  </div>
                  <p className="mt-0.5 text-[0.8125rem] text-muted">
                    El horario desaparece del enlace público y avisa por WhatsApp.
                  </p>
                </div>
              </div>
            )}

            {/* Bloque 4: Horario reservado de descanso */}
            <div className="flex items-center gap-3 rounded-xl border border-subtle bg-subtle/40 px-3.5 py-2.5 text-muted">
              <span className="tabular-nums text-[0.875rem] font-medium">
                13:30
              </span>
              <span className="text-[0.8125rem]">
                Pausa de comida · Bloqueado por el negocio
              </span>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-3.5 text-[0.8125rem] text-muted">
            <span>Vista interactiva de muestra</span>
            <Link
              href="/estudio-pulso-fitness"
              className="font-semibold text-accent underline decoration-accent/45 underline-offset-4 hover:decoration-accent"
            >
              Abrir agenda real de prueba
            </Link>
          </div>
        </div>
      </div>

      {/* Barra en vivo de las 8 paletas + toggle Claro/Oscuro */}
      <div className="surface-elevated mt-3.5 rounded-2xl border border-subtle bg-surface px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[0.8125rem] font-semibold text-primary">
              Prueba las 8 paletas en vivo
            </p>
            <p className="text-[0.75rem] text-muted">
              Estilo activo:{" "}
              <span className="font-medium text-primary">
                {activeTheme.name}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleLightDark}
            aria-pressed={isDark}
            aria-label={
              isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"
            }
            className="ui-press inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-subtle bg-canvas px-3 py-1.5 text-[0.8125rem] font-medium text-primary hover:border-strong"
          >
            <span className="text-muted">
              {isDark ? <SunMiniIcon /> : <MoonMiniIcon />}
            </span>
            <span>{isDark ? "Claro" : "Oscuro"}</span>
          </button>
        </div>

        <div
          role="group"
          aria-label="Selector rápido de paletas de color"
          className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-8"
        >
          {THEME_CATALOG.map((theme) => {
            const isSelected = theme.id === themeId;
            const swatches = isDark ? theme.darkSwatches : theme.lightSwatches;
            return (
              <button
                key={theme.id}
                type="button"
                aria-pressed={isSelected}
                aria-label={`Aplicar paleta ${theme.name}`}
                title={theme.name}
                onClick={() => setThemeId(theme.id)}
                className={`ui-press inline-flex min-h-[44px] items-center justify-center rounded-xl border p-1.5 ${
                  isSelected
                    ? "border-accent bg-accent-soft ring-2 ring-accent/40"
                    : "border-subtle bg-canvas hover:border-strong"
                }`}
              >
                <span
                  className="inline-flex h-5 w-full max-w-[2.4rem] overflow-hidden rounded-md border border-strong/30"
                  aria-hidden="true"
                >
                  <span
                    className="h-full w-1/3"
                    style={{ backgroundColor: swatches.spine }}
                  />
                  <span
                    className="h-full w-1/3"
                    style={{ backgroundColor: swatches.accent }}
                  />
                  <span
                    className="h-full w-1/3"
                    style={{ backgroundColor: swatches.marker }}
                  />
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-subtle pt-2.5 text-[0.8125rem]">
          <span className="text-muted">
            Tu agenda hereda este estilo desde el primer minuto.
          </span>
          <Link
            href={registerHref}
            className="shrink-0 font-semibold text-accent underline decoration-accent/45 underline-offset-4 hover:decoration-accent"
          >
            Crear cuenta con este estilo
          </Link>
        </div>
      </div>
    </div>
  );
}
