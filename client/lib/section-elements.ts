// The texts and containers of a section, by their place in what the website draws ("title",
// "items.2.body", "items.2"). Saved with the item's number; in the editors, with the item's own key
// ("items.card-7.body"), so a look stays with its item when items are moved or removed.
// Only type imports and `.ts` siblings, so `npm test` can load it.
import type { Section } from "@/components/admin/PageSections";
import { cleanElements, type ElementStyles } from "./style.ts";

type Bag = Record<string, unknown>;
const isBag = (v: unknown): v is Bag => typeof v === "object" && v !== null;

/** Rewrites a path's item parts with `swap`; null when it leads to an item that isn't there. */
function walk(section: unknown, path: string, swap: (items: unknown[], part: string) => { part: string; item: unknown } | null): string | null {
  let at: unknown = section;
  const out: string[] = [];
  for (const part of path.split(".")) {
    if (Array.isArray(at)) {
      const found = swap(at, part);
      if (!found) return null;
      out.push(found.part);
      at = found.item;
    } else {
      out.push(part);
      at = isBag(at) ? at[part] : undefined;
    }
  }
  return out.join(".");
}

const keyOf = (item: unknown) => (isBag(item) && typeof item.key === "string" ? item.key : null);

/** "items.2.body" → "items.card-7.body" */
export const toKeyPath = (section: unknown, path: string) =>
  walk(section, path, (items, part) => {
    const item = items[Number(part)];
    return item === undefined ? null : { part: keyOf(item) ?? part, item };
  });

/** "items.card-7.body" → "items.2.body" */
export const toIndexPath = (section: unknown, path: string) =>
  walk(section, path, (items, part) => {
    const i = items.findIndex((item, n) => (keyOf(item) ?? String(n)) === part);
    return i < 0 ? null : { part: String(i), item: items[i] };
  });

function convert(section: unknown, elements: unknown, to: (section: unknown, path: string) => string | null): { elements?: ElementStyles } {
  const out: ElementStyles = {};
  for (const [path, style] of Object.entries(cleanElements(elements))) {
    const next = to(section, path);
    if (next) out[next] = style;
  }
  return Object.keys(out).length ? { elements: out } : {};
}

/** A saved section's looks for the editors, and an editor's for saving and drawing. */
export const elementsByKey = (section: unknown, elements: unknown) => convert(section, elements, toKeyPath);
export const elementsByIndex = (section: unknown, elements: unknown) => convert(section, elements, toIndexPath);

// ─── The list of a section's elements, for the page form ───

export type SectionElement = { path: string; kind: "text" | "doc" | "box"; /** A text's words, to know it by. */ excerpt: string; /** A container's name (English) and number. */ box?: { label: string; n?: number } };

/** Marks an English text for the admin's translations (shown with t(…), see i18n/admin/index.ts). */
const msg = (text: string) => text;

/** Fields that are never a visible text of their own. */
const NOT_SHOWN = new Set(["imageAlt", "detailsLabel"]);
/** Editor fields whose text is drawn under another name. */
const DRAWN_AS: Record<string, Record<string, string>> = { hero: { primaryLabel: "primary.label", secondaryLabel: "secondary.label" }, feature: { linkLabel: "link.label" } };

/** The containers a section's look can have a background for, besides the section itself. */
function boxesOf(s: Section): { path: string; label: string; n?: number }[] {
  const each = (list: string, count: number, label: string) => Array.from({ length: count }, (_, i) => ({ path: `${list}.${i}`, label, n: i + 1 }));
  switch (s.type) {
    case "cards":
    case "points":
    case "stats":
      return each("items", s.items.length, msg("Card"));
    case "steps":
      return s.marker === "label" ? [] : each("items", s.items.length, msg("Card"));
    case "button":
      return each("items", s.items.length, msg("Button"));
    case "faq":
      return [{ path: "panel", label: msg("Panel") }];
    case "feature":
      return s.look === "teaser"
        ? [{ path: "panel", label: msg("Panel") }, { path: "figures", label: msg("Figures panel") }, { path: "link", label: msg("Button") }, ...each("points", s.points.length, msg("Card"))]
        : [];
    case "hero":
      return [{ path: "primary", label: msg("Main button") }, { path: "secondary", label: msg("Second button") }];
    case "banner":
      return [{ path: "button", label: msg("Button") }];
    case "servicesOverview":
      return [{ path: "panel", label: msg("Panel") }];
    case "contact":
      return [...each("cards", s.cards.length, msg("Card")), { path: "request", label: msg("Request panel") }];
    default:
      return [];
  }
}

const words = (doc: unknown): string => (isBag(doc) ? (typeof doc.text === "string" ? doc.text : Array.isArray(doc.content) ? doc.content.map(words).join(" ") : "") : "");

/** Every written text and every container of a section, in the order of its fields. */
export function sectionElements(section: Section): SectionElement[] {
  const found: SectionElement[] = [];
  const go = (value: unknown, prefix: string, type: string) => {
    if (Array.isArray(value)) return value.forEach((item, i) => go(item, `${prefix}${i}.`, isBag(item) && typeof item.type === "string" ? item.type : ""));
    if (!isBag(value)) return;
    for (const [k, v] of Object.entries(value)) {
      if (k === "style" || k === "image" || k === "images") continue;
      if (Array.isArray(v)) go(v, `${prefix}${k}.`, "");
      if (!k.endsWith("Ka") || !(`${k.slice(0, -2)}En` in value)) continue;
      const stem = k.slice(0, -2);
      if (NOT_SHOWN.has(stem)) continue;
      const langs = ["Ka", "En", "Ru"].map((l) => value[stem + l]);
      const excerpt = langs.map((x) => (typeof x === "string" ? x : words(x)).trim()).find(Boolean) ?? "";
      if (excerpt) found.push({ path: prefix + (DRAWN_AS[type]?.[stem] ?? stem), kind: stem === "doc" ? "doc" : "text", excerpt });
    }
  };
  go(section, "", section.type);
  return [...found, ...boxesOf(section).map(({ path, ...box }): SectionElement => ({ path, kind: "box", excerpt: "", box }))];
}
