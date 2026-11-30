// Page and section styling (colors, alignment, spacing, width). Values come from the API, which
// accepts only exact 6-digit hex colors and fixed keywords; they are checked again here before
// anything reaches a style attribute.
import type { CSSProperties } from "react";

export type Align = "left" | "center" | "right";
export type Padding = "none" | "small" | "medium" | "large";
export type Width = "narrow" | "normal" | "wide" | "full";
/** "night" = the site's black band (as on the About and Services pages). */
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

/** The brand palette (brand book p.14) plus the site's two derived surfaces, offered as presets. */
export const PALETTE: { name: string; hex: string }[] = [
  { name: "Black", hex: "#010101" },
  { name: "White", hex: "#ffffff" },
  { name: "Muted gold", hex: "#b5975b" },
  { name: "Orange-red", hex: "#ff4403" },
  { name: "Off-white (page)", hex: "#f2f1ec" },
  { name: "Off-white, darker", hex: "#e8e6df" },
  { name: "Grey text", hex: "#5c5b56" },
  { name: "Dark grey", hex: "#111111" },
];

/** Site defaults, used for the contrast check when a color is left empty. */
export const SITE_BACKGROUND = "#f2f1ec";
export const SITE_TEXT = "#010101";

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
export const SURFACE_CLASS: Record<Surface, string> = { default: "", night: "surface-night construction-lines" };
export const LINES_CLASS: Record<Lines, string> = { none: "", top: "border-t border-line", bottom: "border-b border-line" };
export const ALIGN_CLASS: Record<Align, string> = { left: "text-left", center: "text-center", right: "text-right" };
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

/** Inline colors for a whole page: background, text and accent (links, buttons). */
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
  }
  return Object.keys(style).length ? style : undefined;
}
