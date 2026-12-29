import { describe, expect, it } from "vitest";
import {
  COLOR_MODES,
  DEFAULT_COLOR_MODE,
  DEFAULT_THEME_ID,
  getThemeDefinition,
  isColorMode,
  isThemeId,
  RateLimitExceededError,
  THEME_CATALOG,
  THEME_IDS,
  type ThemeSwatches,
} from "./index";

const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

function assertValidSwatches(swatches: ThemeSwatches): void {
  expect(swatches.bg).toMatch(HEX_COLOR_PATTERN);
  expect(swatches.surface).toMatch(HEX_COLOR_PATTERN);
  expect(swatches.spine).toMatch(HEX_COLOR_PATTERN);
  expect(swatches.accent).toMatch(HEX_COLOR_PATTERN);
  expect(swatches.marker).toMatch(HEX_COLOR_PATTERN);
}

describe("theme catalog and helpers", () => {
  it("defines 8 unique themes aligned with THEME_IDS and valid hex swatches", () => {
    expect(THEME_IDS).toEqual([
      "lino-salvia",
      "niebla-pizarra",
      "piedra-pino",
      "arcilla-cacao",
      "arena-olivo",
      "marfil-marino",
      "bruma-petroleo",
      "papel-grafito",
    ]);
    expect(COLOR_MODES).toEqual(["light", "dark", "system"]);
    expect(DEFAULT_THEME_ID).toBe("lino-salvia");
    expect(DEFAULT_COLOR_MODE).toBe("light");

    expect(THEME_CATALOG).toHaveLength(8);

    const seenIds = new Set<string>();
    const seenNames = new Set<string>();

    for (const theme of THEME_CATALOG) {
      expect(isThemeId(theme.id)).toBe(true);
      expect(seenIds.has(theme.id)).toBe(false);
      seenIds.add(theme.id);

      expect(theme.name.trim().length).toBeGreaterThan(2);
      expect(seenNames.has(theme.name)).toBe(false);
      seenNames.add(theme.name);

      expect(theme.description.trim().length).toBeGreaterThan(10);
      assertValidSwatches(theme.lightSwatches);
      assertValidSwatches(theme.darkSwatches);
      expect(theme.lightSwatches.bg).not.toBe(theme.darkSwatches.bg);
    }

    expect([...seenIds]).toEqual([...THEME_IDS]);
  });

  it("validates ThemeId and ColorMode values and falls back to DEFAULT_THEME_ID", () => {
    for (const id of THEME_IDS) {
      expect(isThemeId(id)).toBe(true);
      expect(getThemeDefinition(id).id).toBe(id);
    }

    expect(isThemeId("")).toBe(false);
    expect(isThemeId("neon-violeta")).toBe(false);

    expect(getThemeDefinition().id).toBe(DEFAULT_THEME_ID);
    expect(getThemeDefinition(null).id).toBe(DEFAULT_THEME_ID);
    expect(getThemeDefinition("inexistente").id).toBe(DEFAULT_THEME_ID);

    for (const mode of COLOR_MODES) {
      expect(isColorMode(mode)).toBe(true);
    }
    expect(isColorMode("auto")).toBe(false);
    expect(isColorMode("")).toBe(false);
  });

  it("exposes RateLimitExceededError with status 429 and retryAfterSeconds", () => {
    const defaultError = new RateLimitExceededError(45);
    expect(defaultError.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(defaultError.httpStatus).toBe(429);
    expect(defaultError.retryAfterSeconds).toBe(45);
    expect(defaultError.message).toBe(
      "Hiciste demasiados intentos seguidos. Espera un momento antes de volver a intentarlo.",
    );

    const customError = new RateLimitExceededError(12.2, "Espera unos segundos.");
    expect(customError.retryAfterSeconds).toBe(13);
    expect(customError.message).toBe("Espera unos segundos.");
  });
});
