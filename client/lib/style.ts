// Page and section styling (colors, alignment, spacing, width). Values come from the API, which
// accepts only exact 6-digit hex colors and fixed keywords; they are checked again here before
// anything reaches a style attribute.
import type { CSSProperties } from "react";

export type Align = "left" | "center" | "right";
export type Padding = "none" | "small" | "medium" | "large";
export type Width = "narrow" | "normal" | "wide" | "full";
/** "night" = a dark band across the page, in the tone of the website's dark glass panels. */
export type Surface = "default" | "night";
/** A thin rule above or below a section. */
export type Lines = "none" | "top" | "bottom";

export type SectionStyle = {
  background: string | null;
  textColor: string | null;
  align: Align;
  padding: Padding;
  width: Width;
  surface: Surface;
  /** Kept in the editor, never shown to visitors (the API leaves it out of the website's answer). */
  hidden: boolean;
  lines: Lines;
};
export type PageStyle = { background: string | null; textColor: string | null; accent: string | null };

export const DEFAULT_SECTION_STYLE: SectionStyle = { background: null, textColor: null, align: "left", padding: "medium", width: "normal", surface: "default", hidden: false, lines: "none" };
export const DEFAULT_PAGE_STYLE: PageStyle = { background: null, textColor: null, accent: null };

/** True once anything differs from the site default (the editor then shows the Style panel open). */
export function isCustomStyle(s: SectionStyle): boolean {
  return (Object.keys(DEFAULT_SECTION_STYLE) as (keyof SectionStyle)[]).some((k) => s[k] !== DEFAULT_SECTION_STYLE[k]);
}

export const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
const hexOrNull = (v: unknown) => (isHex(v) ? v.toLowerCase() : null);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);

export function cleanSectionStyle(s: Partial<SectionStyle> | null | undefined): SectionStyle {
  return {
    background: hexOrNull(s?.background),
    textColor: hexOrNull(s?.textColor),
    align: oneOf(s?.align, ["left", "center", "right"] as const, "left"),
    padding: oneOf(s?.padding, ["none", "small", "medium", "large"] as const, "medium"),
    width: oneOf(s?.width, ["narrow", "normal", "wide", "full"] as const, "normal"),
    surface: oneOf(s?.surface, ["default", "night"] as const, "default"),
    hidden: s?.hidden === true,
    lines: oneOf(s?.lines, ["none", "top", "bottom"] as const, "none"),
  };
}

export function cleanPageStyle(s: Partial<PageStyle> | null | undefined): PageStyle {
  return { background: hexOrNull(s?.background), textColor: hexOrNull(s?.textColor), accent: hexOrNull(s?.accent) };
}

/**
 * The website's own colors (the concrete and dark glass design, globals.css › Website skin), offered
 * as presets: the concrete and the text set on it, the dark glass and its text, and the brand golds.
 */
/** Marks an English text for the admin's translations (shown with t(…), see i18n/admin/index.ts). */
const msg = (text: string) => text;

export const PALETTE: { name: string; hex: string }[] = [
  { name: msg("Concrete (page)"), hex: "#bdb8ad" },
  { name: msg("Text on concrete"), hex: "#12110f" },
  { name: msg("Soft text on concrete"), hex: "#2f2d29" },
  { name: msg("Dark glass"), hex: "#1b1a17" },
  { name: msg("Text on dark glass"), hex: "#ffffff" },
  { name: msg("Soft text on dark glass"), hex: "#e6e2d8" },
  { name: msg("Muted gold"), hex: "#b5975b" },
  { name: msg("Soft gold"), hex: "#d4ba84" },
];

/** Site defaults, used for the contrast check when a color is left empty: text on the concrete. */
export const SITE_BACKGROUND = "#bdb8ad";
export const SITE_TEXT = "#12110f";
/** A dark band's own colors: its tone over the concrete, and the white text set on it. */
export const BAND_BACKGROUND = "#2c2a26";
export const BAND_TEXT = "#ffffff";

/**
 * The text and background colors a section ends up with, for the contrast check: its own colors,
 * else a dark band's (which sets its own text color over the page's), else the page's, else the site's.
 */
export function sectionColors(s: Pick<SectionStyle, "background" | "textColor" | "surface">, page: Pick<PageStyle, "background" | "textColor">): { text: string; background: string } {
  const night = s.surface === "night";
  return {
    text: s.textColor ?? (night ? BAND_TEXT : (page.textColor ?? SITE_TEXT)),
    background: s.background ?? (night ? BAND_BACKGROUND : (page.background ?? SITE_BACKGROUND)),
  };
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colors (1–21). */
export function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
}

// Fixed classes for the keyword values (never built from user input).
export const SURFACE_CLASS: Record<Surface, string> = { default: "", night: "surface-night" };
export const LINES_CLASS: Record<Lines, string> = { none: "", top: "border-t border-line", bottom: "border-b border-line" };
// "left" and "right" are the admin's words for the side text starts and ends on: in Hebrew or
// Arabic they mirror like the rest of the page.
export const ALIGN_CLASS: Record<Align, string> = { left: "text-start", center: "text-center", right: "text-end" };
export const PADDING_CLASS: Record<Padding, string> = {
  none: "py-0",
  small: "py-[clamp(0.75rem,2vw,1.25rem)]",
  medium: "py-[clamp(1.25rem,3vw,2.25rem)]",
  large: "py-[clamp(3rem,8vw,6rem)]",
};

type CssVars = CSSProperties & Record<`--${string}`, string>;

/** Inline colors for a section: its own background, and the text color via the site's color variables. */
export function sectionColorStyle(s: SectionStyle): CssVars | undefined {
  const style: CssVars = {};
  if (isHex(s.background)) style.backgroundColor = s.background;
  if (isHex(s.textColor)) {
    style.color = s.textColor;
    style["--ink"] = s.textColor;
    style["--ink-soft"] = s.textColor;
    style["--muted"] = s.textColor;
  }
  return Object.keys(style).length ? style : undefined;
}

/**
 * Editing controls shown on top of a live page use the site's light palette whatever the page's
 * own colors (or the visitor's dark theme) are, so they always stay readable.
 */
export const CHROME_STYLE: CssVars = {
  color: "#151617",
  colorScheme: "light",
  "--paper": "#f2eee7",
  "--paper-2": "#e9e3d8",
  "--card": "#faf8f4",
  "--ink": "#151617",
  "--ink-soft": "#3f4043",
  "--muted": "#66625b",
  "--line": "rgb(21 22 23 / 0.12)",
  "--line-strong": "rgb(21 22 23 / 0.24)",
  "--accent": "#ad4e28",
  "--accent-hover": "#933f1e",
  "--accent-ink": "#fff8f2",
  "--danger": "#a3372a",
  "--danger-soft": "#f4dcd6",
  "--warn": "#855a12",
  "--warn-soft": "#f2e6cc",
  "--ok": "#3a6b4b",
};

/**
 * Inline colors for a whole page: background, text and accent. On the website the accent colors the
 * links set on the concrete (`--accent-fg`); the gold buttons and the glass panels keep their own.
 */
export function pageColorStyle(s: PageStyle): CssVars | undefined {
  const style: CssVars = {};
  if (isHex(s.background)) {
    style.backgroundColor = s.background;
    style["--paper"] = s.background;
  }
  if (isHex(s.textColor)) {
    style.color = s.textColor;
    style["--ink"] = s.textColor;
    style["--ink-soft"] = s.textColor;
    style["--muted"] = s.textColor;
  }
  if (isHex(s.accent)) {
    style["--accent"] = s.accent;
    style["--accent-hover"] = s.accent;
    style["--accent-fg"] = s.accent;
  }
  return Object.keys(style).length ? style : undefined;
}
