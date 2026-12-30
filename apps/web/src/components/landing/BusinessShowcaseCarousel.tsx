"use client";

import type { TenantNiche, ThemeId } from "@agenda-core/core";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BusinessNicheIcon,
  type BusinessNicheKind
} from "@/components/brand/AgendaIllustrations";
import { useTheme } from "@/components/theme/ThemeProvider";

interface ShowcaseSlide {
  readonly id: string;
  readonly tabLabel: string;
  readonly title: string;
  readonly businessName: string;
  readonly badge: string;
  readonly themeId: ThemeId;
  readonly niche: TenantNiche;
  readonly serviceName: string;
  readonly priceSummary: string;
  readonly sampleSlots: readonly string[];
  readonly demoHref: string;
  readonly demoLabel: string;
  readonly styleHref: string;
  readonly icon: BusinessNicheKind;
}

const AUTO_ROTATE_INTERVAL_MS = 4200;

const SHOWCASE_SLIDES: readonly ShowcaseSlide[] = [
  {
    id: "estudio-fitness",
    tabLabel: "Fitness",
    title: "Estudio Fitness",
    businessName: "Estudio Pulso Fitness",
    badge: "En vivo",
    themeId: "piedra-pino",
    niche: "fitness",
    serviceName: "Valoración física inicial",
    priceSummary: "$450 · 50 min",
    sampleSlots: ["09:00", "11:00", "17:30"],
    demoHref: "/estudio-pulso-fitness",
    demoLabel: "Probar demo",
    styleHref: "/registro?theme=piedra-pino&niche=fitness",
    icon: "fitness"
  },
  {
    id: "consultorio-bienestar",
    tabLabel: "Consultorio",
    title: "Consultorio de Bienestar",
    businessName: "Consultorio Norte Demo",
    badge: "En vivo",
    themeId: "niebla-pizarra",
    niche: "clinic",
    serviceName: "Consulta de primera vez",
    priceSummary: "$650 · 45 min",
    sampleSlots: ["09:00", "11:00", "17:30"],
    demoHref: "/consultorio-norte-demo",
    demoLabel: "Probar demo",
    styleHref: "/registro?theme=niebla-pizarra&niche=clinic",
    icon: "clinic"
  },
  {
    id: "salon-barberia",
    tabLabel: "Salón",
    title: "Salón y Barbería",
    businessName: "Estudio Bruma Salón",
    badge: "Estilo listo",
    themeId: "arcilla-cacao",
    niche: "clinic",
    serviceName: "Corte clásico y diseño",
    priceSummary: "$380 · 45 min",
    sampleSlots: ["09:00", "11:00", "17:30"],
    demoHref: "/consultorio-norte-demo",
    demoLabel: "Probar demo",
    styleHref: "/registro?theme=arcilla-cacao&niche=clinic",
    icon: "salon"
  },
  {
    id: "clases-grupales",
    tabLabel: "Grupales",
    title: "Clases Grupales",
    businessName: "Indoor Cycling · Cupo en vivo",
    badge: "Cupo en vivo",
    themeId: "lino-salvia",
    niche: "fitness",
    serviceName: "Sesión grupal · 2 lugares libres",
    priceSummary: "$220 · 60 min",
    sampleSlots: ["09:00", "11:00", "17:30"],
    demoHref: "/estudio-pulso-fitness",
    demoLabel: "Probar demo",
    styleHref: "/registro?theme=lino-salvia&niche=fitness",
    icon: "group"
  },
  {
    id: "pilates-movimiento",
    tabLabel: "Pilates",
    title: "Pilates y Movimiento",
    businessName: "Sala Arena Pilates",
    badge: "Estilo listo",
    themeId: "arena-olivo",
    niche: "fitness",
    serviceName: "Pilates reformer guiado",
    priceSummary: "$350 · 50 min",
    sampleSlots: ["09:00", "11:00", "17:30"],
    demoHref: "/estudio-pulso-fitness",
    demoLabel: "Probar demo",
    styleHref: "/registro?theme=arena-olivo&niche=fitness",
    icon: "fitness"
  }
];

function ChevronLeftIcon() {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M9 18l6-6-6-6" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg
      width={15}
      height={15}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M9 6v12" />
      <path d="M15 6v12" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg
      width={15}
      height={15}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M8 5.5l11 6.5-11 6.5v-13z" />
    </svg>
  );
}

export function BusinessShowcaseCarousel() {
  const { resolvedColorMode } = useTheme();

  const trackRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const pendingTargetRef = useRef<number | null>(null);
  const settledIndexRef = useRef<number>(0);
  const activeIndexRef = useRef<number>(0);

  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>("");
  const [isManuallyPaused, setIsManuallyPaused] = useState<boolean>(false);
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [isFocusedWithin, setIsFocusedWithin] = useState<boolean>(false);
  const [isUserInteracting, setIsUserInteracting] = useState<boolean>(false);

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mediaQuery.matches) {
      setIsManuallyPaused(true);
    }

    const handleChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setIsManuallyPaused(true);
      }
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => {
      mediaQuery.removeEventListener("change", handleChange);
    };
  }, []);

  const isPaused =
    isManuallyPaused || isHovered || isFocusedWithin || isUserInteracting;
  const isStoppedByUser = isManuallyPaused || isUserInteracting;

  const findNearestIndex = useCallback((): number => {
    const track = trackRef.current;
    if (!track) {
      return 0;
    }
    const trackCenter = track.scrollLeft + track.clientWidth / 2;
    let bestIndex = 0;
    let bestDistance = Number.POSITIVE_INFINITY;

    slideRefs.current.forEach((slide, index) => {
      if (!slide) {
        return;
      }
      const slideCenter = slide.offsetLeft + slide.offsetWidth / 2;
      const distance = Math.abs(slideCenter - trackCenter);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    });

    return bestIndex;
  }, []);

  const scrollToSlide = useCallback((targetIndex: number) => {
    const track = trackRef.current;
    const total = SHOWCASE_SLIDES.length;
    const normalized = ((targetIndex % total) + total) % total;
    const targetSlide = slideRefs.current[normalized];
    if (!track || !targetSlide) {
      return;
    }

    pendingTargetRef.current = normalized;
    activeIndexRef.current = normalized;
    setActiveIndex(normalized);

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const targetLeft =
      targetSlide.offsetLeft -
      (track.clientWidth - targetSlide.offsetWidth) / 2;

    track.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: prefersReducedMotion ? "auto" : "smooth"
    });
  }, []);

  useEffect(() => {
    if (isPaused) {
      return;
    }

    const timer = window.setInterval(() => {
      const next = (activeIndexRef.current + 1) % SHOWCASE_SLIDES.length;
      scrollToSlide(next);
    }, AUTO_ROTATE_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [isPaused, scrollToSlide]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) {
      return;
    }

    let rafId = 0;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const supportsScrollEnd = "onscrollend" in window;

    const handleSettle = () => {
      const nearest = findNearestIndex();
      pendingTargetRef.current = null;
      setActiveIndex(nearest);

      if (nearest !== settledIndexRef.current) {
        settledIndexRef.current = nearest;
        const slide = SHOWCASE_SLIDES[nearest];
        if (slide) {
          setLiveAnnouncement(
            `Ejemplo ${nearest + 1} de ${SHOWCASE_SLIDES.length}: ${slide.title}`
          );
        }
      }
    };

    const handleScroll = () => {
      if (pendingTargetRef.current === null && rafId === 0) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          const nearest = findNearestIndex();
          setActiveIndex((prev) => (prev === nearest ? prev : nearest));
        });
      }

      if (!supportsScrollEnd) {
        if (debounceTimer !== null) {
          clearTimeout(debounceTimer);
        }
        debounceTimer = setTimeout(handleSettle, 140);
      }
    };

    track.addEventListener("scroll", handleScroll, { passive: true });
    if (supportsScrollEnd) {
      track.addEventListener("scrollend", handleSettle);
    }

    return () => {
      track.removeEventListener("scroll", handleScroll);
      if (supportsScrollEnd) {
        track.removeEventListener("scrollend", handleSettle);
      }
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      if (debounceTimer !== null) {
        clearTimeout(debounceTimer);
      }
    };
  }, [findNearestIndex]);

  const handleStep = (delta: number) => {
    const base =
      pendingTargetRef.current !== null
        ? pendingTargetRef.current
        : activeIndex;
    scrollToSlide(base + delta);
  };

  const handleTogglePause = () => {
    if (isStoppedByUser) {
      setIsManuallyPaused(false);
      setIsUserInteracting(false);
    } else {
      setIsManuallyPaused(true);
    }
  };

  return (
    <section
      id="ejemplos"
      aria-roledescription="carousel"
      aria-label="Ejemplos de negocios que reservan con Agenda Core"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsFocusedWithin(true)}
      onBlur={(event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          setIsFocusedWithin(false);
        }
      }}
      className="scroll-mt-20 border-y border-subtle bg-subtle/55 py-16 sm:py-24"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <h2 className="font-serif text-[2.1rem] leading-[1.1] text-primary sm:text-[2.65rem]">
              Cada negocio luce su propia paleta desde el primer enlace
            </h2>
            <p className="mt-2.5 max-w-[58ch] text-[1rem] leading-[1.55] text-muted">
              Explora cómo se adapta la misma hoja limpia a distintos rubros y
              abre una agenda funcionando con tu estilo preferido.
            </p>
          </div>

          {/* Controles Pausar / Anterior / Siguiente antes de la pista en orden DOM */}
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={handleTogglePause}
              aria-pressed={isStoppedByUser}
              className="ui-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-strong bg-surface px-3.5 text-[0.875rem] font-medium text-primary hover:border-accent hover:text-accent"
            >
              {isStoppedByUser ? <PlayIcon /> : <PauseIcon />}
              <span>{isStoppedByUser ? "Reanudar" : "Pausar"}</span>
            </button>
            <button
              type="button"
              onClick={() => handleStep(-1)}
              aria-label="Ejemplo anterior"
              className="ui-press inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-strong bg-surface px-3 text-primary hover:border-accent hover:text-accent"
            >
              <ChevronLeftIcon />
            </button>
            <button
              type="button"
              onClick={() => handleStep(1)}
              aria-label="Siguiente ejemplo"
              className="ui-press inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-strong bg-surface px-3 text-primary hover:border-accent hover:text-accent"
            >
              <ChevronRightIcon />
            </button>
          </div>
        </div>

        {/* Pestañas rápidas por rubro con barra de progreso animada */}
        <div
          role="group"
          aria-label="Elegir rubro del carrusel"
          className="mt-6 flex flex-wrap items-center gap-2"
        >
          {SHOWCASE_SLIDES.map((slide, index) => {
            const isCurrent = activeIndex === index;
            return (
              <button
                key={slide.id}
                type="button"
                aria-pressed={isCurrent}
                onClick={() => scrollToSlide(index)}
                className={`ui-press relative inline-flex min-h-[44px] items-center overflow-hidden rounded-xl border px-3.5 py-2 text-[0.875rem] font-medium ${
                  isCurrent
                    ? "border-accent bg-surface font-semibold text-primary"
                    : "border-subtle bg-canvas/80 text-muted hover:border-strong hover:text-primary"
                }`}
              >
                <span>{slide.tabLabel}</span>
                {isCurrent ? (
                  <span
                    key={`progress-${slide.id}-${activeIndex}`}
                    data-paused={isPaused ? "true" : "false"}
                    aria-hidden="true"
                    className="showcase-progress-bar pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-accent"
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Pista desplazable con CSS scroll-snap-x mandatory */}
        <div
          ref={trackRef}
          tabIndex={0}
          role="group"
          aria-label="Tarjetas de ejemplos por giro"
          onPointerDown={() => setIsUserInteracting(true)}
          onTouchStart={() => setIsUserInteracting(true)}
          className="carousel-track mt-6 gap-4 pb-3 pt-1 sm:gap-5"
        >
          {SHOWCASE_SLIDES.map((slide, index) => {
            const isCurrent = activeIndex === index;

            return (
              <div
                key={slide.id}
                ref={(node) => {
                  slideRefs.current[index] = node;
                }}
                role="group"
                aria-roledescription="slide"
                aria-label={`${index + 1} de ${SHOWCASE_SLIDES.length}: ${slide.title}`}
                className="w-[88%] shrink-0 snap-center sm:w-[24.5rem] lg:w-[26rem]"
              >
                <article
                  data-theme={slide.themeId}
                  data-color-mode={resolvedColorMode}
                  className={`flex h-full flex-col overflow-hidden rounded-2xl border border-subtle bg-surface text-primary transition-[transform,opacity] duration-300 ${
                    isCurrent
                      ? "surface-elevated scale-[1.01] opacity-100"
                      : "scale-100 opacity-90"
                  }`}
                >
                  {/* Franja superior con lomo propio de la paleta */}
                  <div className="flex items-start justify-between gap-3 bg-spine px-5 py-4 text-spine-ink">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-spine-ink">
                        <BusinessNicheIcon kind={slide.icon} size={20} />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-[1.0625rem] font-semibold leading-snug text-spine-ink">
                          {slide.businessName}
                        </h3>
                        <p className="text-[0.8125rem] text-spine-muted">
                          {slide.title}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 text-[0.75rem] font-medium text-spine-ink">
                      <span
                        className="live-dot-pulse h-1.5 w-1.5 rounded-full bg-marker"
                        aria-hidden="true"
                      />
                      <span>{slide.badge}</span>
                    </span>
                  </div>

                  {/* Cuerpo compacto y escaneable */}
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="rounded-xl border border-subtle bg-canvas px-4 py-3.5">
                        <p className="text-[0.9375rem] font-semibold text-primary">
                          {slide.serviceName}
                        </p>
                        <p className="tabular-nums mt-1 text-[0.875rem] font-medium text-accent">
                          {slide.priceSummary}
                        </p>
                      </div>

                      <div className="mt-4">
                        <p className="text-[0.75rem] font-medium text-muted">
                          Horarios libres hoy
                        </p>
                        <ul
                          aria-label={`Horarios de muestra para ${slide.title}`}
                          className="mt-2 grid grid-cols-3 gap-2"
                        >
                          {slide.sampleSlots.map((slot, slotIndex) => (
                            <li
                              key={`${slide.id}-${slot}`}
                              className={`tabular-nums rounded-xl border px-2.5 py-2 text-center text-[0.875rem] font-semibold ${
                                slotIndex === 1
                                  ? "border-accent bg-accent-soft text-accent"
                                  : "border-subtle bg-canvas text-primary"
                              }`}
                            >
                              {slot}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-subtle pt-4">
                      <Link
                        href={slide.demoHref}
                        className="ui-press touch-target inline-flex min-h-[44px] items-center justify-center rounded-xl border border-strong bg-canvas px-3 py-2 text-center text-[0.875rem] font-semibold text-primary hover:border-accent hover:text-accent"
                      >
                        {slide.demoLabel}
                      </Link>
                      <Link
                        href={slide.styleHref}
                        className="ui-press touch-target inline-flex min-h-[44px] items-center justify-center rounded-xl bg-accent px-3 py-2 text-center text-[0.875rem] font-semibold text-accent-contrast hover:bg-accent-hover"
                      >
                        Usar este estilo
                      </Link>
                    </div>
                  </div>
                </article>
              </div>
            );
          })}
        </div>

        <p className="visually-hidden" role="status" aria-live="polite">
          {liveAnnouncement}
        </p>

        {/* Puntos indicadores con objetivo táctil >= 44px y distinción por forma + borde + color */}
        <nav
          aria-label="Ir a un ejemplo específico"
          className="mt-4 flex items-center justify-center gap-1"
        >
          {SHOWCASE_SLIDES.map((slide, index) => {
            const isCurrent = activeIndex === index;
            return (
              <button
                key={slide.id}
                type="button"
                aria-label={`Ir al ejemplo ${index + 1}: ${slide.title}`}
                aria-current={isCurrent ? "true" : undefined}
                onClick={() => scrollToSlide(index)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
              >
                <span
                  aria-hidden="true"
                  className={`block h-2.5 rounded-full border transition-all duration-150 ${
                    isCurrent
                      ? "w-8 border-accent bg-accent"
                      : "w-2.5 border-strong bg-surface"
                  }`}
                />
              </button>
            );
          })}
        </nav>
      </div>
    </section>
  );
}
