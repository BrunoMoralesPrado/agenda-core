"use client";

import type { TenantNiche, ThemeId } from "@agenda-core/core";
import Link from "next/link";
import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from "react";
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

interface RenderedShowcaseSlide {
  readonly key: string;
  readonly renderIndex: number;
  readonly setIndex: 0 | 1 | 2;
  readonly slideIndex: number;
  readonly isCanonical: boolean;
  readonly slide: ShowcaseSlide;
}

interface CarouselMetrics {
  readonly singleSetWidth: number;
  readonly viewportWidth: number;
  readonly canonicalCenters: readonly number[];
}

interface TweenState {
  readonly startOffset: number;
  readonly deltaOffset: number;
  readonly startTime: number;
  readonly durationMs: number;
  readonly targetIndex: number;
}

interface DragState {
  isPointerDown: boolean;
  pointerId: number;
  hasMoved: boolean;
  suppressNextClick: boolean;
  startX: number;
  startY: number;
  lastX: number;
  lastTime: number;
  velocityPxPerMs: number;
}

const DRIFT_SPEED_PX_PER_SEC = 38;
const MAX_FRAME_DT_MS = 50;
const JUMP_DURATION_MS = 480;
const DRAG_THRESHOLD_PX = 6;
const DEFAULT_PROGRESS_DURATION_MS = 11000;

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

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
    businessName: "Indoor Cycling",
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

const SLIDE_COUNT = SHOWCASE_SLIDES.length;

// 3 juegos contiguos: [clonesBefore (5), canonical (5), clonesAfter (5)] = 15 tarjetas
const RENDERED_SLIDES: readonly RenderedShowcaseSlide[] = (
  [0, 1, 2] as const
).flatMap((setIndex) =>
  SHOWCASE_SLIDES.map((slide, slideIndex) => ({
    key:
      setIndex === 1
        ? `canonical-${slide.id}`
        : `clone-${setIndex}-${slide.id}`,
    renderIndex: setIndex * SLIDE_COUNT + slideIndex,
    setIndex,
    slideIndex,
    isCanonical: setIndex === 1,
    slide
  }))
);

function easeOutCubic(progress: number): number {
  return 1 - Math.pow(1 - progress, 3);
}

/**
 * Envuelve `offset` exactamente módulo `singleSetWidth` dentro de
 * `[singleSetWidth, 2 * singleSetWidth)` para mantener siempre un juego completo
 * renderizado a izquierda y derecha sin costura visual.
 */
function wrapIntoSingleSet(offset: number, singleSetWidth: number): number {
  if (singleSetWidth <= 0) {
    return 0;
  }
  const mod =
    (((offset - singleSetWidth) % singleSetWidth) + singleSetWidth) %
    singleSetWidth;
  return singleSetWidth + mod;
}

/**
 * Distancia firmada más corta en el anillo circular de circunferencia `singleSetWidth`.
 * Así `Pilates -> Fitness` avanza hacia la derecha (+1 paso) en lugar de rebobinar.
 */
function shortestSignedRingDelta(
  fromOffset: number,
  toOffset: number,
  singleSetWidth: number
): number {
  if (singleSetWidth <= 0) {
    return 0;
  }
  let delta = (toOffset - fromOffset) % singleSetWidth;
  if (delta > singleSetWidth / 2) {
    delta -= singleSetWidth;
  } else if (delta < -singleSetWidth / 2) {
    delta += singleSetWidth;
  }
  return delta;
}

function findNearestCanonicalIndex(
  offset: number,
  metrics: CarouselMetrics
): number {
  let bestIndex = 0;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (let index = 0; index < metrics.canonicalCenters.length; index += 1) {
    const centerOffset = metrics.canonicalCenters[index] ?? 0;
    const distance = Math.abs(
      shortestSignedRingDelta(offset, centerOffset, metrics.singleSetWidth)
    );
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = index;
    }
  }

  return bestIndex;
}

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

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<(HTMLElement | null)[]>([]);
  const metricsRef = useRef<CarouselMetrics | null>(null);
  const offsetRef = useRef<number>(0);
  const tweenRef = useRef<TweenState | null>(null);
  const pendingTargetRef = useRef<number | null>(null);
  const activeIndexRef = useRef<number>(0);
  const prefersReducedMotionRef = useRef<boolean>(false);
  const dragRef = useRef<DragState>({
    isPointerDown: false,
    pointerId: -1,
    hasMoved: false,
    suppressNextClick: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    velocityPxPerMs: 0
  });

  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>("");
  const [prefersReducedMotion, setPrefersReducedMotion] =
    useState<boolean>(false);
  const [isManuallyPaused, setIsManuallyPaused] = useState<boolean>(false);
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [isFocusedWithin, setIsFocusedWithin] = useState<boolean>(false);
  const [isPointerActive, setIsPointerActive] = useState<boolean>(false);
  const [isTouchActive, setIsTouchActive] = useState<boolean>(false);
  const [isTweening, setIsTweening] = useState<boolean>(false);
  const [progressDurationMs, setProgressDurationMs] = useState<number>(
    DEFAULT_PROGRESS_DURATION_MS
  );

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  const applyTrackTransform = useCallback((offsetPx: number) => {
    const track = trackRef.current;
    if (!track) {
      return;
    }
    track.style.transform = `translate3d(${-offsetPx}px, 0, 0)`;
  }, []);

  const measureMetrics = useCallback((): CarouselMetrics | null => {
    const viewport = viewportRef.current;
    const firstClone = itemRefs.current[0];
    const firstCanonical = itemRefs.current[SLIDE_COUNT];

    if (!viewport || !firstClone || !firstCanonical) {
      return null;
    }

    const singleSetWidth = firstCanonical.offsetLeft - firstClone.offsetLeft;
    const viewportWidth = viewport.clientWidth;

    if (singleSetWidth <= 0 || viewportWidth <= 0) {
      metricsRef.current = null;
      return null;
    }

    const canonicalCenters: number[] = [];
    for (let index = 0; index < SLIDE_COUNT; index += 1) {
      const canonicalEl = itemRefs.current[SLIDE_COUNT + index];
      const rawCenter = canonicalEl
        ? canonicalEl.offsetLeft +
          canonicalEl.offsetWidth / 2 -
          viewportWidth / 2
        : singleSetWidth;

      const wrappedCenter =
        Math.abs(rawCenter - singleSetWidth) < 2
          ? singleSetWidth
          : wrapIntoSingleSet(rawCenter, singleSetWidth);

      canonicalCenters.push(wrappedCenter);
    }

    const nextMetrics: CarouselMetrics = {
      singleSetWidth,
      viewportWidth,
      canonicalCenters
    };
    metricsRef.current = nextMetrics;

    const estimatedSlidePassMs = Math.round(
      (singleSetWidth / SLIDE_COUNT / DRIFT_SPEED_PX_PER_SEC) * 1000
    );
    if (estimatedSlidePassMs > 1000) {
      setProgressDurationMs((prev) =>
        Math.abs(prev - estimatedSlidePassMs) > 150
          ? estimatedSlidePassMs
          : prev
      );
    }

    return nextMetrics;
  }, []);

  // Sincronización inicial antes del primer pintado y al redimensionar el viewport
  useIsomorphicLayoutEffect(() => {
    const syncPositionWithLayout = () => {
      const metrics = measureMetrics();
      if (!metrics) {
        return;
      }

      if (offsetRef.current === 0) {
        const initialOffset =
          metrics.canonicalCenters[activeIndexRef.current] ??
          metrics.singleSetWidth;
        offsetRef.current = initialOffset;
        applyTrackTransform(initialOffset);
        return;
      }

      if (tweenRef.current === null && !dragRef.current.isPointerDown) {
        const nextOffset = wrapIntoSingleSet(
          offsetRef.current,
          metrics.singleSetWidth
        );
        offsetRef.current = nextOffset;
        applyTrackTransform(nextOffset);
      }
    };

    syncPositionWithLayout();

    const viewport = viewportRef.current;
    if (!viewport || typeof ResizeObserver === "undefined") {
      return;
    }

    const observer = new ResizeObserver(() => {
      syncPositionWithLayout();
    });
    observer.observe(viewport);

    return () => {
      observer.disconnect();
    };
  }, [applyTrackTransform, measureMetrics]);

  // Detección reactiva de prefers-reduced-motion: pausado por defecto bajo reduce
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    prefersReducedMotionRef.current = mediaQuery.matches;
    setPrefersReducedMotion(mediaQuery.matches);
    if (mediaQuery.matches) {
      setIsManuallyPaused(true);
    }

    const handleChange = (event: MediaQueryListEvent) => {
      prefersReducedMotionRef.current = event.matches;
      setPrefersReducedMotion(event.matches);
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
    isManuallyPaused ||
    isHovered ||
    isFocusedWithin ||
    isPointerActive ||
    isTouchActive;

  const jumpToSlide = useCallback(
    (targetIndex: number, announce = true) => {
      const normalized =
        ((targetIndex % SLIDE_COUNT) + SLIDE_COUNT) % SLIDE_COUNT;

      pendingTargetRef.current = normalized;
      activeIndexRef.current = normalized;
      setActiveIndex(normalized);

      if (announce) {
        const targetSlide = SHOWCASE_SLIDES[normalized];
        if (targetSlide) {
          setLiveAnnouncement(
            `Ejemplo ${normalized + 1} de ${SLIDE_COUNT}: ${targetSlide.title}`
          );
        }
      }

      const metrics = metricsRef.current ?? measureMetrics();
      if (!metrics) {
        tweenRef.current = null;
        pendingTargetRef.current = null;
        setIsTweening(false);
        return;
      }

      const targetOffset =
        metrics.canonicalCenters[normalized] ?? metrics.singleSetWidth;
      const currentOffset = wrapIntoSingleSet(
        offsetRef.current || metrics.singleSetWidth,
        metrics.singleSetWidth
      );
      offsetRef.current = currentOffset;

      const delta = shortestSignedRingDelta(
        currentOffset,
        targetOffset,
        metrics.singleSetWidth
      );

      const reducedMotionNow =
        prefersReducedMotionRef.current ||
        (typeof window !== "undefined" &&
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches);

      if (reducedMotionNow || Math.abs(delta) < 0.5) {
        tweenRef.current = null;
        pendingTargetRef.current = null;
        offsetRef.current = targetOffset;
        applyTrackTransform(targetOffset);
        setIsTweening(false);
        return;
      }

      tweenRef.current = {
        startOffset: currentOffset,
        deltaOffset: delta,
        startTime: performance.now(),
        durationMs: JUMP_DURATION_MS,
        targetIndex: normalized
      };
      setIsTweening(true);
    },
    [applyTrackTransform, measureMetrics]
  );

  // Motor RAF: tween suave (~480ms ease-out cubic) o deslizamiento continuo (~38 px/s)
  useEffect(() => {
    const shouldDrift = !isPaused && !prefersReducedMotion;
    if (!shouldDrift && !isTweening) {
      return;
    }

    let rafId = 0;
    let lastFrameTime: number | null = null;

    const tick = (now: number) => {
      const metrics = metricsRef.current ?? measureMetrics();
      if (!metrics) {
        tweenRef.current = null;
        pendingTargetRef.current = null;
        setIsTweening(false);
        return;
      }

      if (dragRef.current.isPointerDown) {
        lastFrameTime = now;
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const activeTween = tweenRef.current;
      if (activeTween !== null) {
        const elapsed = Math.max(0, now - activeTween.startTime);
        const progress = Math.min(1, elapsed / activeTween.durationMs);
        const eased = easeOutCubic(progress);
        const interpolated = wrapIntoSingleSet(
          activeTween.startOffset + activeTween.deltaOffset * eased,
          metrics.singleSetWidth
        );

        offsetRef.current = interpolated;
        applyTrackTransform(interpolated);

        if (progress >= 1) {
          const settledOffset =
            metrics.canonicalCenters[activeTween.targetIndex] ?? interpolated;
          offsetRef.current = settledOffset;
          applyTrackTransform(settledOffset);
          activeIndexRef.current = activeTween.targetIndex;
          setActiveIndex((prev) =>
            prev === activeTween.targetIndex ? prev : activeTween.targetIndex
          );
          tweenRef.current = null;
          pendingTargetRef.current = null;
          lastFrameTime = now;
          setIsTweening(false);

          if (!shouldDrift) {
            return;
          }
        }

        rafId = window.requestAnimationFrame(tick);
        return;
      }

      if (!shouldDrift) {
        return;
      }

      const rawDtMs = lastFrameTime === null ? 0 : now - lastFrameTime;
      const dtMs = Math.min(MAX_FRAME_DT_MS, Math.max(0, rawDtMs));
      lastFrameTime = now;

      const baseOffset =
        offsetRef.current > 0 ? offsetRef.current : metrics.singleSetWidth;
      const nextOffset = wrapIntoSingleSet(
        baseOffset + (DRIFT_SPEED_PX_PER_SEC * dtMs) / 1000,
        metrics.singleSetWidth
      );

      offsetRef.current = nextOffset;
      applyTrackTransform(nextOffset);

      const nearest = findNearestCanonicalIndex(nextOffset, metrics);
      if (nearest !== activeIndexRef.current) {
        activeIndexRef.current = nearest;
        setActiveIndex(nearest);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [
    applyTrackTransform,
    isPaused,
    isTweening,
    measureMetrics,
    prefersReducedMotion
  ]);

  const handleStep = (delta: number) => {
    const base =
      pendingTargetRef.current !== null
        ? pendingTargetRef.current
        : activeIndexRef.current;
    jumpToSlide(base + delta);
  };

  const handleTogglePause = () => {
    setIsManuallyPaused((prev) => !prev);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }

    tweenRef.current = null;
    pendingTargetRef.current = null;
    setIsTweening(false);
    setIsPointerActive(true);

    dragRef.current = {
      isPointerDown: true,
      pointerId: event.pointerId,
      hasMoved: false,
      suppressNextClick: false,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastTime: performance.now(),
      velocityPxPerMs: 0
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.isPointerDown || event.pointerId !== drag.pointerId) {
      return;
    }

    const totalDx = event.clientX - drag.startX;
    const totalDy = event.clientY - drag.startY;

    if (!drag.hasMoved) {
      if (
        Math.abs(totalDx) < DRAG_THRESHOLD_PX &&
        Math.abs(totalDy) < DRAG_THRESHOLD_PX
      ) {
        return;
      }

      // En móvil, si el gesto inicial es predominantemente vertical, cedemos a pan-y
      if (Math.abs(totalDy) > Math.abs(totalDx)) {
        drag.isPointerDown = false;
        setIsPointerActive(false);
        return;
      }

      drag.hasMoved = true;
      drag.suppressNextClick = true;
      if (typeof event.currentTarget.setPointerCapture === "function") {
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Ignorar si el puntero ya no está activo en el navegador
        }
      }
    }

    const metrics = metricsRef.current ?? measureMetrics();
    if (!metrics) {
      return;
    }

    const now = performance.now();
    const stepDx = event.clientX - drag.lastX;
    const dt = Math.max(1, now - drag.lastTime);
    const instantVelocity = stepDx / dt;
    drag.velocityPxPerMs = drag.velocityPxPerMs * 0.6 + instantVelocity * 0.4;
    drag.lastX = event.clientX;
    drag.lastTime = now;

    const currentBase =
      offsetRef.current > 0 ? offsetRef.current : metrics.singleSetWidth;
    const nextOffset = wrapIntoSingleSet(
      currentBase - stepDx,
      metrics.singleSetWidth
    );

    offsetRef.current = nextOffset;
    applyTrackTransform(nextOffset);

    const nearest = findNearestCanonicalIndex(nextOffset, metrics);
    if (nearest !== activeIndexRef.current) {
      activeIndexRef.current = nearest;
      setActiveIndex(nearest);
    }
  };

  const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.isPointerDown || event.pointerId !== drag.pointerId) {
      return;
    }

    if (
      drag.hasMoved &&
      typeof event.currentTarget.releasePointerCapture === "function"
    ) {
      try {
        if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignorar si la captura ya fue liberada
      }
    }

    const wasDragging = drag.hasMoved;
    const releaseVelocity = drag.velocityPxPerMs;
    drag.isPointerDown = false;
    drag.hasMoved = false;
    setIsPointerActive(false);

    if (!wasDragging) {
      return;
    }

    const metrics = metricsRef.current ?? measureMetrics();
    if (!metrics) {
      return;
    }

    const cardStride = metrics.singleSetWidth / SLIDE_COUNT;
    const maxProjection = cardStride * 0.6;
    const projectedMomentum = Math.max(
      -maxProjection,
      Math.min(maxProjection, -releaseVelocity * 140)
    );
    const projectedOffset = wrapIntoSingleSet(
      offsetRef.current + projectedMomentum,
      metrics.singleSetWidth
    );
    const settleTarget = findNearestCanonicalIndex(projectedOffset, metrics);
    jumpToSlide(settleTarget);
  };

  const handleClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (dragRef.current.suppressNextClick) {
      dragRef.current.suppressNextClick = false;
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const handleViewportKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      handleStep(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      handleStep(1);
    }
  };

  const progressStyle = {
    "--showcase-duration": `${progressDurationMs}ms`
  } as CSSProperties;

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
              aria-pressed={isManuallyPaused}
              className="ui-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-strong bg-surface px-3.5 text-[0.875rem] font-medium text-primary hover:border-accent hover:text-accent"
            >
              {isManuallyPaused ? <PlayIcon /> : <PauseIcon />}
              <span>{isManuallyPaused ? "Reanudar" : "Pausar"}</span>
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
                onClick={() => jumpToSlide(index)}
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
                    data-paused={
                      isPaused || prefersReducedMotion ? "true" : "false"
                    }
                    aria-hidden="true"
                    style={progressStyle}
                    className="showcase-progress-bar pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-accent"
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Viewport sin scroll-snap: bucle infinito continuo de 3 juegos movido por GPU */}
        <div
          ref={viewportRef}
          tabIndex={0}
          role="group"
          aria-label="Tarjetas de ejemplos por giro"
          onKeyDown={handleViewportKeyDown}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onTouchStart={() => setIsTouchActive(true)}
          onTouchEnd={() => setIsTouchActive(false)}
          onTouchCancel={() => setIsTouchActive(false)}
          onClickCapture={handleClickCapture}
          onDragStart={(event) => event.preventDefault()}
          style={{ touchAction: "pan-y" }}
          className={`mt-6 overflow-hidden overflow-x-clip select-none touch-pan-y ${
            isPointerActive ? "cursor-grabbing" : "cursor-grab"
          }`}
        >
          <div
            ref={trackRef}
            className="relative flex gap-4 pb-5 pl-[6%] pt-1.5 will-change-transform sm:gap-5 sm:pl-[calc(50%-12.25rem)] lg:pl-[calc(50%-13rem)]"
          >
            {RENDERED_SLIDES.map((item) => {
              const { slide, slideIndex, isCanonical, renderIndex } = item;
              const isCurrent = activeIndex === slideIndex;

              return (
                <article
                  key={item.key}
                  ref={(node) => {
                    itemRefs.current[renderIndex] = node;
                  }}
                  data-carousel-slide={isCanonical ? "canonical" : undefined}
                  data-clone={isCanonical ? undefined : "true"}
                  role={isCanonical ? "group" : undefined}
                  aria-roledescription={isCanonical ? "slide" : undefined}
                  aria-label={
                    isCanonical
                      ? `${slideIndex + 1} de ${SLIDE_COUNT}: ${slide.title}`
                      : undefined
                  }
                  aria-hidden={isCanonical ? undefined : "true"}
                  data-theme={slide.themeId}
                  data-color-mode={resolvedColorMode}
                  onFocus={
                    isCanonical
                      ? () => {
                          if (
                            viewportRef.current &&
                            viewportRef.current.scrollLeft !== 0
                          ) {
                            viewportRef.current.scrollLeft = 0;
                          }
                          if (
                            !dragRef.current.isPointerDown &&
                            activeIndexRef.current !== slideIndex
                          ) {
                            jumpToSlide(slideIndex);
                          }
                        }
                      : undefined
                  }
                  className={`flex w-[88%] shrink-0 flex-col overflow-hidden rounded-2xl border border-subtle bg-surface text-primary transition-[transform,opacity] duration-300 sm:w-[24.5rem] lg:w-[26rem] ${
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
                          aria-label={
                            isCanonical
                              ? `Horarios de muestra para ${slide.title}`
                              : undefined
                          }
                          className="mt-2 grid grid-cols-3 gap-2"
                        >
                          {slide.sampleSlots.map((slot, slotIndex) => (
                            <li
                              key={`${item.key}-${slot}`}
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
                        tabIndex={isCanonical ? undefined : -1}
                        className="ui-press touch-target inline-flex min-h-[44px] items-center justify-center rounded-xl border border-strong bg-canvas px-3 py-2 text-center text-[0.875rem] font-semibold text-primary hover:border-accent hover:text-accent"
                      >
                        {slide.demoLabel}
                      </Link>
                      <Link
                        href={slide.styleHref}
                        tabIndex={isCanonical ? undefined : -1}
                        className="ui-press touch-target inline-flex min-h-[44px] items-center justify-center rounded-xl bg-accent px-3 py-2 text-center text-[0.875rem] font-semibold text-accent-contrast hover:bg-accent-hover"
                      >
                        Usar este estilo
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        <p className="visually-hidden" role="status" aria-live="polite">
          {liveAnnouncement}
        </p>

        {/* Puntos indicadores con objetivo táctil >= 44px y distinción por forma + borde + color */}
        <nav
          aria-label="Ir a un ejemplo específico"
          className="mt-3 flex items-center justify-center gap-1"
        >
          {SHOWCASE_SLIDES.map((slide, index) => {
            const isCurrent = activeIndex === index;
            return (
              <button
                key={slide.id}
                type="button"
                aria-label={`Ir al ejemplo ${index + 1}: ${slide.title}`}
                aria-current={isCurrent ? "true" : undefined}
                onClick={() => jumpToSlide(index)}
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
