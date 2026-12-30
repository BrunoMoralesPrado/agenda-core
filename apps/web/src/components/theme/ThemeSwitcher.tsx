"use client";

import {
  THEME_CATALOG,
  getThemeDefinition,
  type ColorMode,
  type ThemeDefinition,
  type ThemeId
} from "@agenda-core/core";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTheme, type ResolvedColorMode } from "./ThemeProvider";

export interface ThemeSwitcherProps {
  readonly variant?: "compact" | "inline";
  readonly align?: "right" | "left";
  readonly themeId?: ThemeId;
  readonly colorMode?: ColorMode;
  readonly onThemeChange?: (themeId: ThemeId) => void;
  readonly onColorModeChange?: (colorMode: ColorMode) => void;
  readonly syncGlobalPreview?: boolean;
  readonly className?: string;
}

const COLOR_MODE_OPTIONS: readonly {
  readonly id: ColorMode;
  readonly label: string;
}[] = [
  { id: "light", label: "Claro" },
  { id: "dark", label: "Oscuro" },
  { id: "system", label: "Sistema" }
];

function SunIcon({ size = 16 }: { readonly size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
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

function MoonIcon({ size = 16 }: { readonly size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />
    </svg>
  );
}

function SystemMonitorIcon({ size = 16 }: { readonly size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="3" y="4" width="18" height="12.5" rx="2" />
      <path d="M8.5 20h7" />
      <path d="M12 16.5V20" />
    </svg>
  );
}

function CheckIcon() {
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
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function ModeIcon({ mode }: { readonly mode: ColorMode }) {
  if (mode === "light") {
    return <SunIcon size={15} />;
  }
  if (mode === "dark") {
    return <MoonIcon size={15} />;
  }
  return <SystemMonitorIcon size={15} />;
}

function SwatchMiniBar({
  theme,
  resolvedMode
}: {
  readonly theme: ThemeDefinition;
  readonly resolvedMode: ResolvedColorMode;
}) {
  const swatches =
    resolvedMode === "dark" ? theme.darkSwatches : theme.lightSwatches;

  return (
    <span
      className="inline-flex h-4 w-12 shrink-0 overflow-hidden rounded-md border border-strong/40"
      aria-hidden="true"
    >
      <span
        className="h-full w-4"
        style={{ backgroundColor: swatches.spine }}
      />
      <span
        className="h-full w-5"
        style={{ backgroundColor: swatches.accent }}
      />
      <span
        className="h-full w-3"
        style={{ backgroundColor: swatches.marker }}
      />
    </span>
  );
}

interface ThemeSelectionControlsProps {
  readonly activeThemeId: ThemeId;
  readonly activeColorMode: ColorMode;
  readonly resolvedMode: ResolvedColorMode;
  readonly showDescriptions: boolean;
  readonly onSelectTheme: (themeId: ThemeId) => void;
  readonly onSelectMode: (mode: ColorMode) => void;
}

function ThemeSelectionControls({
  activeThemeId,
  activeColorMode,
  resolvedMode,
  showDescriptions,
  onSelectTheme,
  onSelectMode
}: ThemeSelectionControlsProps) {
  const modeGroupLabelId = useId();
  const paletteGroupLabelId = useId();

  return (
    <div className="flex flex-col gap-4">
      <div>
        <span
          id={modeGroupLabelId}
          className="block text-[0.875rem] font-medium text-primary"
        >
          Modo de luz
        </span>
        <div
          role="group"
          aria-labelledby={modeGroupLabelId}
          className="mt-2 grid grid-cols-3 gap-1.5 rounded-xl border border-subtle bg-subtle p-1"
        >
          {COLOR_MODE_OPTIONS.map((option) => {
            const isSelected = activeColorMode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectMode(option.id)}
                className={`ui-press inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[0.875rem] font-medium ${
                  isSelected
                    ? "border border-accent bg-surface font-semibold text-primary"
                    : "border border-transparent text-muted hover:text-primary"
                }`}
              >
                <ModeIcon mode={option.id} />
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <span
          id={paletteGroupLabelId}
          className="block text-[0.875rem] font-medium text-primary"
        >
          Paleta de color
        </span>
        <div
          role="group"
          aria-labelledby={paletteGroupLabelId}
          className={`mt-2 grid gap-2 ${
            showDescriptions ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
          }`}
        >
          {THEME_CATALOG.map((theme) => {
            const isSelected = activeThemeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectTheme(theme.id)}
                className={`ui-press flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left ${
                  isSelected
                    ? "border-accent bg-accent-soft/65 text-primary ring-1 ring-accent"
                    : "border-subtle bg-surface text-primary hover:border-strong"
                }`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <SwatchMiniBar theme={theme} resolvedMode={resolvedMode} />
                  <span className="min-w-0">
                    <span className="block truncate text-[0.9375rem] font-medium leading-snug text-primary">
                      {theme.name}
                    </span>
                    {showDescriptions ? (
                      <span className="mt-0.5 block text-[0.8125rem] leading-snug text-muted">
                        {theme.description}
                      </span>
                    ) : null}
                  </span>
                </span>
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                    isSelected ? "text-accent" : "text-transparent"
                  }`}
                >
                  <CheckIcon />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const DESKTOP_PANEL_WIDTH_PX = 328;
const VIEWPORT_MARGIN_PX = 16;

interface DesktopPanelPosition {
  readonly top: number;
  readonly left: number;
  readonly maxHeight: number;
}

function computeDesktopPanelPosition(
  trigger: HTMLElement,
  align: "right" | "left"
): DesktopPanelPosition {
  const rect = trigger.getBoundingClientRect();
  const rawLeft =
    align === "left" ? rect.left : rect.right - DESKTOP_PANEL_WIDTH_PX;
  const left = Math.max(
    VIEWPORT_MARGIN_PX,
    Math.min(
      rawLeft,
      window.innerWidth - DESKTOP_PANEL_WIDTH_PX - VIEWPORT_MARGIN_PX
    )
  );

  const spaceBelow = window.innerHeight - rect.bottom - 24;
  const spaceAbove = rect.top - 24;

  if (spaceBelow >= 280 || spaceBelow >= spaceAbove) {
    return {
      top: rect.bottom + 8,
      left,
      maxHeight: Math.min(512, Math.max(200, spaceBelow))
    };
  }

  const maxHeight = Math.min(512, Math.max(200, spaceAbove));
  return {
    top: Math.max(VIEWPORT_MARGIN_PX, rect.top - maxHeight - 8),
    left,
    maxHeight
  };
}

export function ThemeSwitcher({
  variant = "compact",
  align = "right",
  themeId: controlledThemeId,
  colorMode: controlledColorMode,
  onThemeChange,
  onColorModeChange,
  syncGlobalPreview = true,
  className = ""
}: ThemeSwitcherProps) {
  const globalTheme = useTheme();
  const [isMounted, setIsMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isSmallViewport, setIsSmallViewport] = useState(false);
  const [desktopPosition, setDesktopPosition] =
    useState<DesktopPanelPosition | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const panelId = useId();

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const activeThemeId = controlledThemeId ?? globalTheme.themeId;
  const activeColorMode = controlledColorMode ?? globalTheme.colorMode;
  const resolvedMode: ResolvedColorMode =
    activeColorMode === "system"
      ? globalTheme.resolvedColorMode
      : activeColorMode;

  const activeTheme = getThemeDefinition(activeThemeId);

  const handleSelectTheme = (nextThemeId: ThemeId) => {
    if (syncGlobalPreview || controlledThemeId === undefined) {
      globalTheme.setThemeId(nextThemeId);
    }
    onThemeChange?.(nextThemeId);
  };

  const handleSelectMode = (nextMode: ColorMode) => {
    if (syncGlobalPreview || controlledColorMode === undefined) {
      globalTheme.setColorMode(nextMode);
    }
    onColorModeChange?.(nextMode);
  };

  const updateDesktopPosition = useCallback(() => {
    if (typeof window === "undefined" || !triggerRef.current) {
      return;
    }
    setDesktopPosition(computeDesktopPanelPosition(triggerRef.current, align));
  }, [align]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    if (typeof window.matchMedia !== "function") {
      setIsSmallViewport(window.innerWidth < 640);
      return;
    }

    const mediaQuery = window.matchMedia("(min-width: 640px)");
    const syncViewport = () => {
      setIsSmallViewport(!mediaQuery.matches);
    };

    syncViewport();
    mediaQuery.addEventListener("change", syncViewport);
    return () => {
      mediaQuery.removeEventListener("change", syncViewport);
    };
  }, []);

  useEffect(() => {
    if (
      !isMounted ||
      !isOpen ||
      variant !== "compact" ||
      isSmallViewport ||
      typeof window === "undefined"
    ) {
      return;
    }

    updateDesktopPosition();

    let rafId: number | null = null;
    const scheduleUpdate = () => {
      if (rafId !== null) {
        return;
      }
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        updateDesktopPosition();
      });
    };

    const handleScroll = (event: Event) => {
      if (panelRef.current && event.target === panelRef.current) {
        return;
      }
      scheduleUpdate();
    };

    window.addEventListener("resize", scheduleUpdate, { passive: true });
    window.addEventListener("scroll", handleScroll, {
      passive: true,
      capture: true
    });

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener("resize", scheduleUpdate);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [isMounted, isOpen, isSmallViewport, updateDesktopPosition, variant]);

  useEffect(() => {
    if (!isOpen || variant !== "compact") {
      return;
    }

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (!(event.target instanceof Node)) {
        return;
      }
      const container = containerRef.current;
      const panel = panelRef.current;
      if (container?.contains(event.target) || panel?.contains(event.target)) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, variant]);

  if (variant === "inline") {
    return (
      <div className={className}>
        <ThemeSelectionControls
          activeThemeId={activeThemeId}
          activeColorMode={activeColorMode}
          resolvedMode={resolvedMode}
          showDescriptions={true}
          onSelectTheme={handleSelectTheme}
          onSelectMode={handleSelectMode}
        />
      </div>
    );
  }

  const activeSwatches =
    resolvedMode === "dark"
      ? activeTheme.darkSwatches
      : activeTheme.lightSwatches;

  const resolvedDesktopPosition: DesktopPanelPosition =
    desktopPosition ??
    (typeof window !== "undefined" && triggerRef.current
      ? computeDesktopPanelPosition(triggerRef.current, align)
      : { top: 64, left: VIEWPORT_MARGIN_PX, maxHeight: 512 });

  const panelNode = isOpen ? (
    <div
      ref={panelRef}
      id={panelId}
      role="region"
      aria-label="Selector de paleta y modo de luz"
      className={
        isSmallViewport
          ? "ui-reveal fixed inset-x-4 bottom-4 z-[70] mx-auto max-h-[min(78dvh,32rem)] w-auto max-w-[20.5rem] overflow-y-auto rounded-2xl border border-strong bg-surface surface-elevated p-4 text-primary"
          : "ui-reveal fixed z-[70] w-[20.5rem] overflow-y-auto rounded-2xl border border-strong bg-surface surface-elevated p-4 text-primary"
      }
      style={
        isSmallViewport
          ? undefined
          : {
              top: `${resolvedDesktopPosition.top}px`,
              left: `${resolvedDesktopPosition.left}px`,
              maxHeight: `${resolvedDesktopPosition.maxHeight}px`
            }
      }
    >
      <ThemeSelectionControls
        activeThemeId={activeThemeId}
        activeColorMode={activeColorMode}
        resolvedMode={resolvedMode}
        showDescriptions={false}
        onSelectTheme={handleSelectTheme}
        onSelectMode={handleSelectMode}
      />
    </div>
  ) : null;

  const handleToggleOpen = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (
        next &&
        !isSmallViewport &&
        typeof window !== "undefined" &&
        triggerRef.current
      ) {
        setDesktopPosition(
          computeDesktopPanelPosition(triggerRef.current, align)
        );
      }
      return next;
    });
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label={`Tema visual: ${activeTheme.name}, modo ${
          resolvedMode === "dark" ? "oscuro" : "claro"
        }`}
        onClick={handleToggleOpen}
        className="ui-press inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-subtle bg-surface px-3 py-2 text-[0.875rem] font-medium text-primary hover:border-strong"
      >
        <span
          className="inline-flex h-4 w-4 shrink-0 overflow-hidden rounded-full border border-strong/40"
          aria-hidden="true"
        >
          <span
            className="h-full w-1/2"
            style={{ backgroundColor: activeSwatches.spine }}
          />
          <span
            className="h-full w-1/2"
            style={{ backgroundColor: activeSwatches.accent }}
          />
        </span>
        <span className="text-muted">
          {resolvedMode === "dark" ? (
            <MoonIcon size={16} />
          ) : (
            <SunIcon size={16} />
          )}
        </span>
        <span className="hidden md:inline">Tema</span>
      </button>

      {isMounted &&
      isOpen &&
      variant === "compact" &&
      typeof document !== "undefined" &&
      panelNode
        ? createPortal(panelNode, document.body)
        : null}
    </div>
  );
}
