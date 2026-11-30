import { z } from "zod";

/**
 * The look of a page and of each section, chosen in the editor. Colors are exact #rrggbb values
 * (stored lower-case), and everything else is a fixed choice, so nothing but a color can ever
 * reach the website's styles.
 */

const color = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "invalid_color")
  .transform((value) => value.toLowerCase());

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
});

export const pageStyleInput = z.strictObject({
  background: color.nullish(),
  textColor: color.nullish(),
  accent: color.nullish(),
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
};

export type PageStyle = { background: string | null; textColor: string | null; accent: string | null };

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
  };
}

export function pageStyle(value: unknown): PageStyle {
  const parsed = pageStyleInput.safeParse(value ?? {});
  const s = parsed.success ? parsed.data : {};
  return { background: s.background ?? null, textColor: s.textColor ?? null, accent: s.accent ?? null };
}
