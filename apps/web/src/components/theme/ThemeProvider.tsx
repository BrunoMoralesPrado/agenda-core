"use client";

import {
  DEFAULT_COLOR_MODE,
  DEFAULT_THEME_ID,
  isColorMode,
  isThemeId,
  type ColorMode,
  type ThemeId
} from "@agenda-core/core";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";

export const THEME_STORAGE_KEY = "agenda-core-theme";
export const COLOR_MODE_STORAGE_KEY = "agenda-core-color-mode";

export type ResolvedColorMode = "light" | "dark";

export interface ApplyTenantDefaultOptions {
  readonly force?: boolean;
  readonly persist?: boolean;
}

export interface ThemeContextValue {
  readonly themeId: ThemeId;
  readonly colorMode: ColorMode;
  readonly resolvedColorMode: ResolvedColorMode;
  readonly setThemeId: (nextThemeId: ThemeId) => void;
  readonly setColorMode: (nextColorMode: ColorMode) => void;
  readonly applyTenantDefault: (
    tenantThemeId?: ThemeId | string | null,
    tenantColorMode?: ColorMode | string | null,
    options?: ApplyTenantDefaultOptions
  ) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readSystemColorMode(): ResolvedColorMode {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return "light";
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function resolveMode(
  mode: ColorMode,
  systemMode: ResolvedColorMode
): ResolvedColorMode {
  return mode === "system" ? systemMode : mode;
}

function readStoredValue(key: string): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStoredValue(key: string, value: string): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

function syncDocumentAttributes(
  themeId: ThemeId,
  colorMode: ColorMode,
  resolved: ResolvedColorMode
): void {
  if (typeof document === "undefined") {
    return;
  }
  const root = document.documentElement;
  root.setAttribute("data-theme", themeId);
  root.setAttribute("data-color-mode", resolved);

  const metaScheme = document.querySelector('meta[name="color-scheme"]');
  if (metaScheme instanceof HTMLMetaElement) {
    metaScheme.content = colorMode === "system" ? "light dark" : resolved;
  }
}

export function ThemeProvider({
  children
}: Readonly<{
  children: ReactNode;
}>) {
  const [themeId, setThemeIdState] = useState<ThemeId>(DEFAULT_THEME_ID);
  const [colorMode, setColorModeState] =
    useState<ColorMode>(DEFAULT_COLOR_MODE);
  const [systemMode, setSystemMode] = useState<ResolvedColorMode>("light");

  useEffect(() => {
    const detectedSystem = readSystemColorMode();
    setSystemMode(detectedSystem);

    const storedTheme = readStoredValue(THEME_STORAGE_KEY);
    const initialTheme =
      storedTheme && isThemeId(storedTheme) ? storedTheme : DEFAULT_THEME_ID;

    const storedMode = readStoredValue(COLOR_MODE_STORAGE_KEY);
    const initialMode =
      storedMode && isColorMode(storedMode) ? storedMode : DEFAULT_COLOR_MODE;

    setThemeIdState(initialTheme);
    setColorModeState(initialMode);
    syncDocumentAttributes(
      initialTheme,
      initialMode,
      resolveMode(initialMode, detectedSystem)
    );
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleMediaChange = (event: MediaQueryListEvent) => {
      setSystemMode(event.matches ? "dark" : "light");
    };

    mediaQuery.addEventListener("change", handleMediaChange);
    return () => {
      mediaQuery.removeEventListener("change", handleMediaChange);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === THEME_STORAGE_KEY &&
        event.newValue &&
        isThemeId(event.newValue)
      ) {
        setThemeIdState(event.newValue);
      }
      if (
        event.key === COLOR_MODE_STORAGE_KEY &&
        event.newValue &&
        isColorMode(event.newValue)
      ) {
        setColorModeState(event.newValue);
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const resolvedColorMode = resolveMode(colorMode, systemMode);

  useEffect(() => {
    syncDocumentAttributes(themeId, colorMode, resolvedColorMode);
  }, [themeId, colorMode, resolvedColorMode]);

  const setThemeId = useCallback((nextThemeId: ThemeId) => {
    if (!isThemeId(nextThemeId)) {
      return;
    }
    setThemeIdState(nextThemeId);
    writeStoredValue(THEME_STORAGE_KEY, nextThemeId);
  }, []);

  const setColorMode = useCallback((nextColorMode: ColorMode) => {
    if (!isColorMode(nextColorMode)) {
      return;
    }
    setColorModeState(nextColorMode);
    writeStoredValue(COLOR_MODE_STORAGE_KEY, nextColorMode);
  }, []);

  const applyTenantDefault = useCallback(
    (
      tenantThemeId?: ThemeId | string | null,
      tenantColorMode?: ColorMode | string | null,
      options?: ApplyTenantDefaultOptions
    ) => {
      const force = options?.force === true;
      const persist = options?.persist === true;

      const hasStoredTheme = readStoredValue(THEME_STORAGE_KEY) !== null;
      if (
        typeof tenantThemeId === "string" &&
        isThemeId(tenantThemeId) &&
        (force || !hasStoredTheme)
      ) {
        setThemeIdState(tenantThemeId);
        if (persist) {
          writeStoredValue(THEME_STORAGE_KEY, tenantThemeId);
        }
      }

      const hasStoredMode = readStoredValue(COLOR_MODE_STORAGE_KEY) !== null;
      if (
        typeof tenantColorMode === "string" &&
        isColorMode(tenantColorMode) &&
        (force || !hasStoredMode)
      ) {
        setColorModeState(tenantColorMode);
        if (persist) {
          writeStoredValue(COLOR_MODE_STORAGE_KEY, tenantColorMode);
        }
      }
    },
    []
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeId,
      colorMode,
      resolvedColorMode,
      setThemeId,
      setColorMode,
      applyTenantDefault
    }),
    [
      themeId,
      colorMode,
      resolvedColorMode,
      setThemeId,
      setColorMode,
      applyTenantDefault
    ]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

const FALLBACK_THEME_CONTEXT: ThemeContextValue = {
  themeId: DEFAULT_THEME_ID,
  colorMode: DEFAULT_COLOR_MODE,
  resolvedColorMode: "light",
  setThemeId: () => undefined,
  setColorMode: () => undefined,
  applyTenantDefault: () => undefined
};

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  return context ?? FALLBACK_THEME_CONTEXT;
}
