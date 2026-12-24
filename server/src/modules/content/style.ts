import { z } from "zod";

/**
 * The look of a page and of each section, chosen in the editor. Colors are exact #rrggbb values
 * (stored lower-case), and everything else is a fixed choice, so nothing but a color can ever
 * reach the website's styles.
 */

/** The website's icon library, by name (the drawings: client/lib/icons.ts and components/ui/LibraryIcon.tsx). */
export const ICON_NAMES = [
  "buildings", "building", "office", "house", "crane", "digger", "helmet", "hammer", "wrench", "bricks",
  "layers", "drafting", "ruler", "document", "paint", "sofa", "door", "fence", "key", "drop",
  "pipes", "gear", "plug", "bulb", "flame", "sun", "tree", "leaf", "truck", "shield",
  "lock", "camera", "chart", "money", "handshake", "team", "person", "award", "star", "heart",
  "check", "plus", "arrow", "pen", "phone", "email", "message", "address", "globe", "hours",
  "calendar", "social", "info", "whatsapp", "messenger", "facebook", "instagram", "linkedin", "behance",
] as const;
export const iconName = z.enum(ICON_NAMES);
export type IconName = z.output<typeof iconName>;

const color = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "invalid_color")
  .transform((value) => value.toLowerCase());

/**
 * The look of one text or container, chosen in the edit page or the page form. `size` is a percentage of the text's
 * normal size. Containers (cards, panels, buttons) use the background; texts use the rest;
 * icons use the color, the size and `icon` (another drawing in place of the design's).
 */
export const elementStyleInput = z.strictObject({
  color: color.nullish(),
  background: color.nullish(),
  size: z.number().int().min(50).max(300).nullish(),
  weight: z.enum(["normal", "semibold", "bold"]).nullish(),
  italic: z.boolean().nullish(),
  underline: z.boolean().nullish(),
  align: z.enum(["left", "center", "right"]).nullish(),
  icon: iconName.nullish(),
});

export type ElementStyle = {
  color?: string;
  background?: string;
  size?: number;
  weight?: "normal" | "semibold" | "bold";
  italic?: true;
  underline?: true;
  align?: "left" | "center" | "right";
  icon?: IconName;
};
export type ElementStyles = Record<string, ElementStyle>;

/** Only what differs from the design; null when nothing does. */
export function elementStyle(s: z.output<typeof elementStyleInput>): ElementStyle | null {
  const out: ElementStyle = {
    ...(s.color ? { color: s.color } : {}),
    ...(s.background ? { background: s.background } : {}),
    ...(s.size && s.size !== 100 ? { size: s.size } : {}),
    ...(s.weight ? { weight: s.weight } : {}),
    ...(s.italic ? { italic: true as const } : {}),
    ...(s.underline ? { underline: true as const } : {}),
    ...(s.align ? { align: s.align } : {}),
    ...(s.icon ? { icon: s.icon } : {}),
  };
  return Object.keys(out).length ? out : null;
}

/** Styles by the element's place in the section or page: "title", "items.2.body", "items.2". */
const elementsInput = z
  .record(z.string().regex(/^[A-Za-z][A-Za-z0-9]*(\.[A-Za-z0-9]+){0,7}$/).max(80), elementStyleInput)
  .refine((map) => Object.keys(map).length <= 300, { message: "too_many" });

/**
 * `{ elements }` when at least one element has a style of its own, else nothing: a page without any
 * is stored, compared (page history) and served exactly as before these styles existed.
 */
function withElements(input: z.output<typeof elementsInput> | null | undefined): { elements?: ElementStyles } {
  const elements: ElementStyles = {};
  for (const [path, style] of Object.entries(input ?? {})) {
    const own = elementStyle(style);
    if (own) elements[path] = own;
  }
  return Object.keys(elements).length ? { elements } : {};
}

export const blockStyleInput = z.strictObject({
  background: color.nullish(),
  textColor: color.nullish(),
  align: z.enum(["left", "center", "right"]).optional(),
  padding: z.enum(["none", "small", "medium", "large"]).optional(),
  width: z.enum(["narrow", "normal", "wide", "full"]).optional(),
  // "night" = the site's black band (About and Services pages), in both site themes.
  surface: z.enum(["default", "night"]).optional(),
  // Hidden sections stay in the editor but are never sent to the website.
  hidden: z.boolean().optional(),
  // A thin rule above or below the section, as between some parts of the built-in pages.
  lines: z.enum(["none", "top", "bottom"]).optional(),
  elements: elementsInput.nullish(),
});

export const pageStyleInput = z.strictObject({
  background: color.nullish(),
  textColor: color.nullish(),
  accent: color.nullish(),
  elements: elementsInput.nullish(),
});

export type BlockStyle = {
  background: string | null;
  textColor: string | null;
  align: "left" | "center" | "right";
  padding: "none" | "small" | "medium" | "large";
  width: "narrow" | "normal" | "wide" | "full";
  surface: "default" | "night";
  hidden: boolean;
  lines: "none" | "top" | "bottom";
  elements?: ElementStyles;
};

export type PageStyle = { background: string | null; textColor: string | null; accent: string | null; elements?: ElementStyles };

/** Fills in the defaults, so the website always gets every setting. */
export function blockStyle(value: unknown): BlockStyle {
  const parsed = blockStyleInput.safeParse(value ?? {});
  const s = parsed.success ? parsed.data : {};
  return {
    background: s.background ?? null,
    textColor: s.textColor ?? null,
    align: s.align ?? "left",
    padding: s.padding ?? "medium",
    width: s.width ?? "normal",
    surface: s.surface ?? "default",
    hidden: s.hidden ?? false,
    lines: s.lines ?? "none",
    ...withElements(s.elements),
  };
}

export function pageStyle(value: unknown): PageStyle {
  const parsed = pageStyleInput.safeParse(value ?? {});
  const s = parsed.success ? parsed.data : {};
  return { background: s.background ?? null, textColor: s.textColor ?? null, accent: s.accent ?? null, ...withElements(s.elements) };
}
