export const THEME_IDS = [
  "lino-salvia",
  "niebla-pizarra",
  "piedra-pino",
  "arcilla-cacao",
  "arena-olivo",
  "marfil-marino",
  "bruma-petroleo",
  "papel-grafito",
] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export const COLOR_MODES = ["light", "dark", "system"] as const;

export type ColorMode = (typeof COLOR_MODES)[number];

export const DEFAULT_THEME_ID: ThemeId = "lino-salvia";

export const DEFAULT_COLOR_MODE: ColorMode = "light";

export interface ThemeSwatches {
  readonly bg: string;
  readonly surface: string;
  readonly spine: string;
  readonly accent: string;
  readonly marker: string;
}

export interface ThemeDefinition {
  readonly id: ThemeId;
  readonly name: string;
  readonly description: string;
  readonly lightSwatches: ThemeSwatches;
  readonly darkSwatches: ThemeSwatches;
}

const LINO_SALVIA_THEME: ThemeDefinition = {
  id: "lino-salvia",
  name: "Lino y salvia",
  description:
    "Papel cálido con acentos verde salvia, pensado para jornadas largas frente a la pantalla.",
  lightSwatches: {
    bg: "#f7f6f2",
    surface: "#ffffff",
    spine: "#223835",
    accent: "#0d6e66",
    marker: "#c47d46",
  },
  darkSwatches: {
    bg: "#121817",
    surface: "#1a2220",
    spine: "#263835",
    accent: "#39a89e",
    marker: "#d89560",
  },
};

const NIEBLA_PIZARRA_THEME: ThemeDefinition = {
  id: "niebla-pizarra",
  name: "Niebla y pizarra",
  description:
    "Grises suaves y azul pizarra sobrio, ideal para consultorios y despachos.",
  lightSwatches: {
    bg: "#f3f5f7",
    surface: "#ffffff",
    spine: "#23303d",
    accent: "#2b5b7a",
    marker: "#b87d4b",
  },
  darkSwatches: {
    bg: "#12161b",
    surface: "#1a2027",
    spine: "#273442",
    accent: "#5d96ba",
    marker: "#cfa06e",
  },
};

const PIEDRA_PINO_THEME: ThemeDefinition = {
  id: "piedra-pino",
  name: "Piedra y pino",
  description:
    "Tonos minerales con verde bosque profundo que transmiten calma y orden.",
  lightSwatches: {
    bg: "#f4f3ef",
    surface: "#fbfbf9",
    spine: "#1f3329",
    accent: "#1f6346",
    marker: "#b98045",
  },
  darkSwatches: {
    bg: "#131715",
    surface: "#1b211e",
    spine: "#25382e",
    accent: "#4aa37b",
    marker: "#cf985f",
  },
};

const ARCILLA_CACAO_THEME: ThemeDefinition = {
  id: "arcilla-cacao",
  name: "Arcilla y cacao",
  description:
    "Tierra suave y café tostado para estudios creativos, salones y bienestar.",
  lightSwatches: {
    bg: "#f7f3ef",
    surface: "#fffdfb",
    spine: "#3a2922",
    accent: "#8c4a32",
    marker: "#c48a47",
  },
  darkSwatches: {
    bg: "#181412",
    surface: "#221c19",
    spine: "#3b2c25",
    accent: "#cf7e61",
    marker: "#d9a362",
  },
};

const ARENA_OLIVO_THEME: ThemeDefinition = {
  id: "arena-olivo",
  name: "Arena y olivo",
  description:
    "Crema natural y verde olivo suave con lectura cómoda de día y de noche.",
  lightSwatches: {
    bg: "#f6f4ec",
    surface: "#fdfcf8",
    spine: "#313624",
    accent: "#536830",
    marker: "#bf8343",
  },
  darkSwatches: {
    bg: "#161712",
    surface: "#1f211a",
    spine: "#313626",
    accent: "#8ca65b",
    marker: "#d49a5d",
  },
};

const MARFIL_MARINO_THEME: ThemeDefinition = {
  id: "marfil-marino",
  name: "Marfil y marino",
  description:
    "Hoja marfil con tinta azul marino clásica, limpia y fácil de leer.",
  lightSwatches: {
    bg: "#f6f5f0",
    surface: "#ffffff",
    spine: "#1b2a40",
    accent: "#1f4b7a",
    marker: "#c27d44",
  },
  darkSwatches: {
    bg: "#11161f",
    surface: "#19212e",
    spine: "#253449",
    accent: "#5c8ec4",
    marker: "#d6955e",
  },
};

const BRUMA_PETROLEO_THEME: ThemeDefinition = {
  id: "bruma-petroleo",
  name: "Bruma y petróleo",
  description:
    "Fondo fresco con azul petróleo sereno para una agenda clara y despejada.",
  lightSwatches: {
    bg: "#f2f6f6",
    surface: "#ffffff",
    spine: "#1c3338",
    accent: "#175e6e",
    marker: "#bd7e48",
  },
  darkSwatches: {
    bg: "#11181a",
    surface: "#192225",
    spine: "#24373c",
    accent: "#4ca3b5",
    marker: "#d39763",
  },
};

const PAPEL_GRAFITO_THEME: ThemeDefinition = {
  id: "papel-grafito",
  name: "Papel y grafito",
  description:
    "Contraste editorial en tinta grafito sobre papel suave, sin distracciones.",
  lightSwatches: {
    bg: "#f5f5f3",
    surface: "#ffffff",
    spine: "#252726",
    accent: "#383d3b",
    marker: "#b87b44",
  },
  darkSwatches: {
    bg: "#141515",
    surface: "#1d1f1e",
    spine: "#2c2f2e",
    accent: "#9aa39f",
    marker: "#cf935c",
  },
};

const THEME_BY_ID: Readonly<Record<ThemeId, ThemeDefinition>> = {
  "lino-salvia": LINO_SALVIA_THEME,
  "niebla-pizarra": NIEBLA_PIZARRA_THEME,
  "piedra-pino": PIEDRA_PINO_THEME,
  "arcilla-cacao": ARCILLA_CACAO_THEME,
  "arena-olivo": ARENA_OLIVO_THEME,
  "marfil-marino": MARFIL_MARINO_THEME,
  "bruma-petroleo": BRUMA_PETROLEO_THEME,
  "papel-grafito": PAPEL_GRAFITO_THEME,
};

export const THEME_CATALOG: readonly ThemeDefinition[] = [
  LINO_SALVIA_THEME,
  NIEBLA_PIZARRA_THEME,
  PIEDRA_PINO_THEME,
  ARCILLA_CACAO_THEME,
  ARENA_OLIVO_THEME,
  MARFIL_MARINO_THEME,
  BRUMA_PETROLEO_THEME,
  PAPEL_GRAFITO_THEME,
];

const THEME_ID_SET: ReadonlySet<string> = new Set(THEME_IDS);
const COLOR_MODE_SET: ReadonlySet<string> = new Set(COLOR_MODES);

export function isThemeId(value: string): value is ThemeId {
  return THEME_ID_SET.has(value);
}

export function isColorMode(value: string): value is ColorMode {
  return COLOR_MODE_SET.has(value);
}

export function getThemeDefinition(id?: string | null): ThemeDefinition {
  if (typeof id === "string" && isThemeId(id)) {
    return THEME_BY_ID[id];
  }
  return LINO_SALVIA_THEME;
}
