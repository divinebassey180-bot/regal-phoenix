import type { ThemeSettings } from "@/types/platform";

export type ThemeColorKey =
  | "obsidian"
  | "charcoal"
  | "antique_gold"
  | "deep_antique_gold"
  | "champagne"
  | "ivory"
  | "muted_ivory";

export interface ThemeTokenValues {
  obsidian: string;
  charcoal: string;
  antique_gold: string;
  deep_antique_gold: string;
  champagne: string;
  ivory: string;
  muted_ivory: string;
}

export const DEFAULT_THEME_TOKENS: ThemeTokenValues = {
  obsidian: "#0B0B0C",
  charcoal: "#242426",
  antique_gold: "#B08D57",
  deep_antique_gold: "#92713D",
  champagne: "#E6D5B8",
  ivory: "#F3EFE6",
  muted_ivory: "#D8D1C4",
};

export const THEME_COLOR_META: Array<{
  key: ThemeColorKey;
  label: string;
  cssVar: string;
  role: string;
}> = [
  {
    key: "obsidian",
    label: "Obsidian (Canvas)",
    cssVar: "--obsidian",
    role: "Primary workspace background and deep surface",
  },
  {
    key: "charcoal",
    label: "Charcoal (Elevated)",
    cssVar: "--charcoal",
    role: "Cards, panels, inputs, and secondary surfaces",
  },
  {
    key: "antique_gold",
    label: "Antique Gold (Primary Accent)",
    cssVar: "--antique-gold",
    role: "Primary CTAs, active indicators, and key borders",
  },
  {
    key: "deep_antique_gold",
    label: "Deep Antique Gold (Hover)",
    cssVar: "--deep-antique-gold",
    role: "Hover states, active focus rings, and emphasis",
  },
  {
    key: "champagne",
    label: "Champagne (Highlights)",
    cssVar: "--champagne",
    role: "Subtle badges, active links, and highlight text",
  },
  {
    key: "ivory",
    label: "Ivory (Primary Text)",
    cssVar: "--ivory",
    role: "Headings and high-contrast body copy",
  },
  {
    key: "muted_ivory",
    label: "Muted Ivory (Secondary Text)",
    cssVar: "--muted-ivory",
    role: "Labels, metadata, and secondary descriptions",
  },
];

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR_RE.test(value.trim());
}

export function normalizeHexColor(value: string): string {
  return value.trim().toUpperCase();
}

export function mergeThemeWithDefaults(
  theme?: Partial<ThemeSettings> | null
): ThemeTokenValues {
  return {
    obsidian:
      theme?.obsidian && isValidHexColor(theme.obsidian)
        ? normalizeHexColor(theme.obsidian)
        : DEFAULT_THEME_TOKENS.obsidian,
    charcoal:
      theme?.charcoal && isValidHexColor(theme.charcoal)
        ? normalizeHexColor(theme.charcoal)
        : DEFAULT_THEME_TOKENS.charcoal,
    antique_gold:
      theme?.antique_gold && isValidHexColor(theme.antique_gold)
        ? normalizeHexColor(theme.antique_gold)
        : DEFAULT_THEME_TOKENS.antique_gold,
    deep_antique_gold:
      theme?.deep_antique_gold && isValidHexColor(theme.deep_antique_gold)
        ? normalizeHexColor(theme.deep_antique_gold)
        : DEFAULT_THEME_TOKENS.deep_antique_gold,
    champagne:
      theme?.champagne && isValidHexColor(theme.champagne)
        ? normalizeHexColor(theme.champagne)
        : DEFAULT_THEME_TOKENS.champagne,
    ivory:
      theme?.ivory && isValidHexColor(theme.ivory)
        ? normalizeHexColor(theme.ivory)
        : DEFAULT_THEME_TOKENS.ivory,
    muted_ivory:
      theme?.muted_ivory && isValidHexColor(theme.muted_ivory)
        ? normalizeHexColor(theme.muted_ivory)
        : DEFAULT_THEME_TOKENS.muted_ivory,
  };
}

export function themeToCssVariables(
  theme?: Partial<ThemeSettings> | null
): Record<string, string> {
  const safe = mergeThemeWithDefaults(theme);
  return {
    "--obsidian": safe.obsidian,
    "--charcoal": safe.charcoal,
    "--antique-gold": safe.antique_gold,
    "--deep-antique-gold": safe.deep_antique_gold,
    "--champagne": safe.champagne,
    "--ivory": safe.ivory,
    "--muted-ivory": safe.muted_ivory,
  };
}
