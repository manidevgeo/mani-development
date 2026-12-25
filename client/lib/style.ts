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
  /** The look of single texts and containers in the section, by their place ("title", "items.2"). */
  elements?: ElementStyles;
};
export type PageStyle = { background: string | null; textColor: string | null; accent: string | null; elements?: ElementStyles };

/** Where a photo added to a container stands (the API has the same list, server/src/modules/content/style.ts). */
export const IMAGE_PLACES = ["top", "bottom", "start", "end", "background", "free"] as const;
export type ImagePlace = (typeof IMAGE_PLACES)[number];
export const MAX_BOX_IMAGES = 6;

/** A photo the admin added to a container, card or section. */
export type BoxImage = {
  id: string;
  place: ImagePlace;
  /** Its width in percent of the container, 5–100. */
  size?: number;
  /** In px, cropped to fill it; without one the photo keeps its proportions. */
  height?: number;
  align?: Align;
  /** Percent from the left and top: where a "free" photo stands, or which part of a "background" one shows. */
  x?: number;
  y?: number;
  src: string;
  /** The file's own size. */
  w: number;
  h: number;
  alt: string;
};

/** The look of one text (color, size, weight…), icon (color, size, drawing) or container (background, size, photos), chosen by the admin. */
export type ElementStyle = {
  color?: string;
  background?: string;
  /** Percent of the text's normal size, 50–300. */
  size?: number;
  weight?: "normal" | "semibold" | "bold";
  italic?: true;
  underline?: true;
  align?: Align;
  /** An icon: another one of the library (lib/icons.ts) in place of the design's. */
  icon?: string;
  /** An icon: the admin's own photo in its place. */
  photo?: { id: string; src: string };
  /** A container's width in percent of its place, 10–100, and its least height in px (it grows with its content). */
  width?: number;
  height?: number;
  /** A card in a grid that takes two columns, or the whole row. */
  span?: "two" | "full";
  /** The space around a text that is a container itself, in px. */
  pad?: number;
  images?: BoxImage[];
};
export type ElementStyles = Record<string, ElementStyle>;
/** A change to an element's look; null takes that part back to the design. */
export type ElementStylePatch = { [K in keyof ElementStyle]?: ElementStyle[K] | null };

export const TEXT_SIZE = { min: 50, max: 300, step: 10 } as const;
export const BOX_WIDTH = { min: 10, max: 100, step: 5 } as const;
export const BOX_HEIGHT = { min: 20, max: 2000, step: 20 } as const;
export const TEXT_PAD = { min: 0, max: 120, step: 4 } as const;
export const IMAGE_SIZE = { min: 5, max: 100, step: 5 } as const;
export const IMAGE_HEIGHT = { min: 20, max: 1600, step: 20 } as const;

export const DEFAULT_SECTION_STYLE: SectionStyle = { background: null, textColor: null, align: "left", padding: "medium", width: "normal", surface: "default", hidden: false, lines: "none" };
export const DEFAULT_PAGE_STYLE: PageStyle = { background: null, textColor: null, accent: null };

/** True once anything differs from the site default (the editor then shows the Style panel open). */
export function isCustomStyle(s: SectionStyle): boolean {
  return !!s.elements || (Object.keys(DEFAULT_SECTION_STYLE) as (keyof SectionStyle)[]).some((k) => s[k] !== DEFAULT_SECTION_STYLE[k]);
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
    ...withElements(s?.elements),
  };
}

export function cleanPageStyle(s: Partial<PageStyle> | null | undefined): PageStyle {
  return { background: hexOrNull(s?.background), textColor: hexOrNull(s?.textColor), accent: hexOrNull(s?.accent), ...withElements(s?.elements) };
}

const within = (v: unknown, { min, max }: { min: number; max: number }): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const isPhotoSrc = (v: unknown): v is string => typeof v === "string" && /^(https?:\/\/|\/(?!\/))/.test(v);
const PERCENT = { min: 0, max: 100 };

function cleanBoxImage(value: unknown): BoxImage[] {
  const i = (value ?? {}) as Partial<BoxImage>;
  if (typeof i.id !== "string" || !isPhotoSrc(i.src) || !IMAGE_PLACES.includes(i.place as ImagePlace)) return [];
  return [
    {
      id: i.id,
      place: i.place!,
      ...(within(i.size, IMAGE_SIZE) ? { size: i.size } : {}),
      ...(within(i.height, IMAGE_HEIGHT) ? { height: i.height } : {}),
      ...(i.align === "left" || i.align === "center" || i.align === "right" ? { align: i.align } : {}),
      ...(within(i.x, PERCENT) ? { x: i.x } : {}),
      ...(within(i.y, PERCENT) ? { y: i.y } : {}),
      src: i.src,
      w: typeof i.w === "number" && i.w > 0 ? i.w : 4,
      h: typeof i.h === "number" && i.h > 0 ? i.h : 3,
      alt: typeof i.alt === "string" ? i.alt : "",
    },
  ];
}

/** Only known, valid parts that differ from the design; undefined when nothing does. */
export function cleanElementStyle(s: ElementStylePatch | null | undefined): ElementStyle | undefined {
  if (!s || typeof s !== "object") return undefined;
  const out: ElementStyle = {};
  if (isHex(s.color)) out.color = s.color.toLowerCase();
  if (isHex(s.background)) out.background = s.background.toLowerCase();
  if (typeof s.size === "number" && Number.isInteger(s.size) && s.size >= TEXT_SIZE.min && s.size <= TEXT_SIZE.max && s.size !== 100) out.size = s.size;
  if (s.weight === "normal" || s.weight === "semibold" || s.weight === "bold") out.weight = s.weight;
  if (s.italic === true) out.italic = true;
  if (s.underline === true) out.underline = true;
  if (s.align === "left" || s.align === "center" || s.align === "right") out.align = s.align;
  if (typeof s.icon === "string" && /^[a-z][a-z0-9-]{0,39}$/.test(s.icon)) out.icon = s.icon;
  if (s.photo && typeof s.photo.id === "string" && isPhotoSrc(s.photo.src)) out.photo = { id: s.photo.id, src: s.photo.src };
  if (within(s.width, BOX_WIDTH)) out.width = s.width;
  if (within(s.height, BOX_HEIGHT)) out.height = s.height;
  if (s.span === "two" || s.span === "full") out.span = s.span;
  if (within(s.pad, TEXT_PAD)) out.pad = s.pad;
  const images = Array.isArray(s.images) ? s.images.flatMap(cleanBoxImage).slice(0, MAX_BOX_IMAGES) : [];
  if (images.length) out.images = images;
  return Object.keys(out).length ? out : undefined;
}

export function cleanElements(map: unknown): ElementStyles {
  const out: ElementStyles = {};
  if (!map || typeof map !== "object" || Array.isArray(map)) return out;
  for (const [path, value] of Object.entries(map)) {
    const own = cleanElementStyle(value as ElementStylePatch);
    if (own) out[path] = own;
  }
  return out;
}

/** `{ elements }` only when some element has a look of its own, so an unstyled page saves as before. */
export function withElements(map: unknown): { elements?: ElementStyles } {
  const elements = cleanElements(map);
  return Object.keys(elements).length ? { elements } : {};
}

/** The elements after one of them changed; its entry goes away with its last own part. */
export function patchElement(elements: ElementStyles | undefined, path: string, patch: ElementStylePatch): ElementStyles | undefined {
  const { [path]: before, ...rest } = elements ?? {};
  return withElements({ ...rest, [path]: { ...before, ...patch } }).elements;
}

const WEIGHT = { normal: 400, semibold: 600, bold: 700 } as const;
const TEXT_ALIGN = { left: "start", center: "center", right: "end" } as const;

/** Whether a text is a container itself: it has space of its own around it (0 counts), and then a background and a size. */
export const isTextBox = (s: ElementStyle | undefined) => s?.pad !== undefined;

/** The container around a text. On narrow screens it is never squeezed below 16rem (or the full width). */
function textBox(s: ElementStyle): CSSProperties | undefined {
  if (!isTextBox(s)) return undefined;
  return {
    display: s.width || s.align ? "block" : "inline-block",
    boxSizing: "border-box",
    maxWidth: "100%",
    padding: s.pad,
    borderRadius: 10,
    ...(s.background ? { background: s.background } : {}),
    ...(s.width ? { width: `max(${s.width}%, min(100%, 16rem))` } : {}),
    ...(s.height ? { minHeight: s.height } : {}),
    ...(s.width && s.align && s.align !== "left" ? { marginInlineStart: "auto", ...(s.align === "center" ? { marginInlineEnd: "auto" } : {}) } : {}),
  };
}

/** Inline style of a text drawn in an element inside its normal one (sizes are relative to that). */
export function textStyle(s: ElementStyle | undefined): CSSProperties | undefined {
  if (!s) return undefined;
  const style: CSSProperties = {};
  if (s.color) style.color = s.color;
  if (s.size) style.fontSize = `${s.size / 100}em`;
  if (s.weight) style.fontWeight = WEIGHT[s.weight];
  if (s.italic) style.fontStyle = "italic";
  if (s.underline) style.textDecoration = "underline";
  if (s.align) Object.assign(style, { display: "block", textAlign: TEXT_ALIGN[s.align] });
  Object.assign(style, textBox(s));
  return Object.keys(style).length ? style : undefined;
}

/** An icon's color and size. `zoom` scales the size its own classes give, and the space it takes. */
export function iconStyle(s: ElementStyle | undefined): CSSProperties | undefined {
  if (!s?.color && !s?.size) return undefined;
  return { ...(s.color ? { color: s.color } : {}), ...(s.size ? { zoom: s.size / 100 } : {}) };
}

/** The same for formatted text, as variables its paragraphs and lists read (globals.css, .doc-style). */
export function docStyle(s: ElementStyle | undefined): CSSProperties | undefined {
  if (!s) return undefined;
  const style: CssVars = {};
  if (s.color) style["--doc-color"] = s.color;
  if (s.size) style["--doc-size"] = `${s.size / 100}em`;
  if (s.weight) style["--doc-weight"] = String(WEIGHT[s.weight]);
  if (s.italic) style["--doc-style"] = "italic";
  if (s.underline) style["--doc-line"] = "underline";
  if (s.align) style["--doc-align"] = TEXT_ALIGN[s.align];
  if (isTextBox(s)) Object.assign(style, textBox(s), { display: "block" });
  return Object.keys(style).length ? style : undefined;
}

/**
 * What a container can hold. "button": a size, no photos. "frame": a photo's own frame, whose height is
 * exact (the photo is cropped to it). "band": a whole section; its width is a setting of the section.
 * "opening": Home's first section, which has photos of its own behind it. Without one: the usual
 * container, with a size and photos.
 */
export type BoxKind = "button" | "frame" | "band" | "opening";

/** What a container's own look adds to its element. */
export type BoxProps = { style?: CSSProperties; "data-box"?: string };

/**
 * A container's own background and size, over the `base` style the design gives it. The background
 * shorthand also replaces a button's gradient and a card's glass. The size is applied by globals.css
 * (`data-box`), on screens wide enough for it: on phones a container is as wide as the page.
 */
export function boxProps(s: ElementStyle | undefined, base?: CSSProperties, kind?: BoxKind): BoxProps {
  const own: CssVars = {};
  const parts: string[] = [];
  if (s?.background) own.background = s.background;
  if (s?.height) {
    own["--box-h"] = `${s.height}px`;
    parts.push(kind === "frame" ? "frame" : "h");
  }
  if (s?.width && s.width < 100) {
    own["--box-w"] = `${s.width}%`;
    parts.push("w", ...(s.align && s.align !== "left" ? [s.align] : []));
  }
  if (s?.span) parts.push(s.span);
  if (s?.images?.length) parts.push("img");
  const styled = base || Object.keys(own).length > 0;
  return { ...(styled ? { style: { ...base, ...own } } : {}), ...(parts.length ? { "data-box": parts.join(" ") } : {}) };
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
