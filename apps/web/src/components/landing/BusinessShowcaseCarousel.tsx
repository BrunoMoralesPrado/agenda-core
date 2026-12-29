"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BusinessNicheIcon,
  type BusinessNicheKind
} from "@/components/brand/AgendaIllustrations";

interface ShowcaseSlide {
  readonly id: string;
  readonly title: string;
  readonly businessName: string;
  readonly badge: string;
  readonly description: string;
  readonly sampleSlots: readonly string[];
  readonly href: string;
  readonly ctaLabel: string;
  readonly icon: BusinessNicheKind;
}

const SHOWCASE_SLIDES: readonly ShowcaseSlide[] = [
  {
    id: "estudio-fitness",
    title: "Estudio Fitness",
    businessName: "Estudio Pulso Fitness",
    badge: "Demostración activa",
    description:
      "Sesiones individuales y valoraciones físicas asignadas por entrenador, evitando sobrecupo en sala.",
    sampleSlots: [
      "07:00 Funcional 1 a 1",
      "09:00 Valoración física",
      "18:00 Fuerza guiada"
    ],
    href: "/estudio-pulso-fitness",
    ctaLabel: "Abrir agenda de Estudio Pulso",
    icon: "fitness"
  },
  {
    id: "consultorio-bienestar",
    title: "Consultorio de Bienestar",
    businessName: "Consultorio Norte Demo",
    badge: "Demostración activa",
    description:
      "Consultas por especialista con duración exacta, motivo breve de visita y confirmación inmediata en pantalla.",
    sampleSlots: [
      "09:30 Consulta inicial",
      "11:00 Seguimiento",
      "16:30 Valoración"
    ],
    href: "/consultorio-norte-demo",
    ctaLabel: "Abrir agenda de Consultorio Norte",
    icon: "clinic"
  },
  {
    id: "salon-barberia",
    title: "Salón y Barbería",
    businessName: "Formato para estética o barbería",
    badge: "Adaptable a tu negocio",
    description:
      "Cortes, barba o color con tiempos distintos por sillón para que un servicio largo nunca pise al siguiente turno.",
    sampleSlots: [
      "10:00 Corte clásico · 40 min",
      "11:00 Color y diseño · 90 min",
      "17:30 Barba · 30 min"
    ],
    href: "/registro",
    ctaLabel: "Crear una agenda para mi salón",
    icon: "salon"
  },
  {
    id: "clases-grupales",
    title: "Clases Grupales",
    businessName: "Talleres, pilates y grupos con cupo",
    badge: "Cupos en tiempo real",
    description:
      "Define cuántas personas caben por hora. Cada reserva descuenta un lugar en vivo y cierra el grupo al llenarse.",
    sampleSlots: [
      "08:00 Grupo matutino · 2 libres",
      "10:30 Fuerza · 4 de 6 ocupados",
      "19:00 Vespertino · Completo"
    ],
    href: "/estudio-pulso-fitness",
    ctaLabel: "Probar cupos en vivo",
    icon: "group"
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

export function BusinessShowcaseCarousel() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const pendingTargetRef = useRef<number | null>(null);
  const settledIndexRef = useRef<number>(0);

  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>("");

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

  return (
    <section
      id="ejemplos"
      aria-roledescription="carousel"
      aria-label="Ejemplos de negocios que reservan con Agenda Core"
      className="scroll-mt-20 border-y border-subtle bg-subtle/50 py-14 sm:py-20"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <h2 className="font-serif text-[2rem] leading-[1.12] text-primary sm:text-[2.45rem]">
              Pruébala en vivo según el giro de tu negocio
            </h2>
            <p className="mt-2.5 max-w-[60ch] text-[1rem] leading-[1.55] text-muted">
              Desliza las tarjetas y entra a una agenda funcionando para ver lo
              mismo que verán tus clientes al reservar.
            </p>
          </div>

          {/* Controles Anterior / Siguiente antes de la pista en orden DOM */}
          <div className="flex items-center gap-2 self-start sm:self-auto">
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

        {/* Pista desplazable con CSS scroll-snap-x mandatory */}
        <div
          ref={trackRef}
          tabIndex={0}
          role="group"
          aria-label="Tarjetas de ejemplos por giro"
          className="carousel-track mt-8 gap-4 pb-2 sm:gap-5"
        >
          {SHOWCASE_SLIDES.map((slide, index) => (
            <div
              key={slide.id}
              ref={(node) => {
                slideRefs.current[index] = node;
              }}
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} de ${SHOWCASE_SLIDES.length}: ${slide.title}`}
              className="w-[88%] shrink-0 snap-center sm:w-[27rem] lg:w-[29rem]"
            >
              <article className="flex h-full flex-col justify-between rounded-2xl border border-subtle bg-surface p-6">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-spine text-spine-ink">
                      <BusinessNicheIcon kind={slide.icon} size={22} />
                    </span>
                    <span className="rounded-full border border-subtle bg-subtle px-3 py-1 text-[0.75rem] font-medium text-muted">
                      {slide.badge}
                    </span>
                  </div>

                  <h3 className="mt-4 text-[1.25rem] font-semibold leading-snug text-primary">
                    {slide.title}
                  </h3>
                  <p className="mt-0.5 text-[0.875rem] font-medium text-accent">
                    {slide.businessName}
                  </p>
                  <p className="mt-3 text-[0.9375rem] leading-[1.55] text-muted">
                    {slide.description}
                  </p>

                  <ul
                    aria-label={`Horarios de muestra para ${slide.title}`}
                    className="mt-4 flex flex-wrap gap-1.5"
                  >
                    {slide.sampleSlots.map((slot) => (
                      <li
                        key={slot}
                        className="tabular-nums rounded-lg border border-subtle bg-canvas px-2.5 py-1 text-[0.8125rem] text-primary"
                      >
                        {slot}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 border-t border-subtle pt-4">
                  <Link
                    href={slide.href}
                    className="ui-press touch-target inline-flex min-h-[48px] w-full items-center justify-center rounded-xl border border-strong bg-canvas px-4 py-2.5 text-[0.9375rem] font-semibold text-primary hover:border-accent hover:bg-accent hover:text-accent-contrast"
                  >
                    {slide.ctaLabel}
                  </Link>
                </div>
              </article>
            </div>
          ))}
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
