// Which of the website's own containers (components/site-edit/SiteEdit.tsx keys) can hold what.
import type { BoxKind } from "./style.ts";

/** null: only a background (the header, a whole page, the round buttons, which have a size of their own). */
export function siteBoxKind(key: string): BoxKind | "container" | null {
  if (key === "box.header" || key === "box.social-button" || key.startsWith("box.floating-") || key.endsWith(".page")) return null;
  if (key.endsWith("-button") || key.endsWith(".button")) return "button";
  return "container";
}
