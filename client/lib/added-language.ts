// The live editor in an added language (Hebrew). The website's own renderers draw a page in one of
// the built-in languages, from fields named titleKa / titleEn / titleRu. To edit another language in
// place, the page is drawn as a stand-in where every text's Georgian is the text being translated
// and its English is the translation: the renderers then show the translation, and the original where
// there is none, as visitors see it. What the admin changes on the stand-in is taken apart again:
// texts go to the translations, everything else to the real page. Pure, so `npm test` can load it.
import { baseText, type BaseLocale, type TextValue } from "./translation-drafts.ts";

type Bag = Record<string, unknown>;
const isBag = (v: unknown): v is Bag => typeof v === "object" && v !== null && !Array.isArray(v);

/** "title" for an object with titleKa, titleEn and titleRu. */
const stemsOf = (o: Bag) =>
  Object.keys(o)
    .filter((k) => k.endsWith("Ka"))
    .map((k) => k.slice(0, -2))
    .filter((stem) => `${stem}En` in o && `${stem}Ru` in o);

const sourceOf = (o: Bag, stem: string, base: BaseLocale) =>
  baseText(base, { ka: (o[`${stem}Ka`] ?? null) as TextValue | null, en: (o[`${stem}En`] ?? null) as TextValue | null, ru: (o[`${stem}Ru`] ?? null) as TextValue | null });

/** The stand-in for `real`, drawn as if in English. `translate` gives a text's translation. */
export function standIn<T>(real: T, base: BaseLocale, translate: (source: TextValue) => TextValue | null): T {
  const go = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(go);
    if (!isBag(value) || value.type === "doc") return value;
    const out: Bag = {};
    for (const [k, v] of Object.entries(value)) out[k] = go(v);
    for (const stem of stemsOf(value)) {
      const source = sourceOf(value, stem, base);
      const blank = typeof value[`${stem}Ka`] === "string" ? "" : null;
      out[`${stem}Ka`] = source ?? blank;
      out[`${stem}En`] = (source === null ? null : translate(source)) ?? blank;
      out[`${stem}Ru`] = blank;
    }
    return out;
  };
  return go(real) as T;
}

/**
 * The real object after `shown` (its stand-in) was changed to `next`. Every changed text is given to
 * `write` with the text it translates (null: there is none yet, so it can't be kept).
 */
export function takeApart<T>(next: T, shown: T, real: T, write: (source: TextValue | null, value: TextValue | null) => void): T {
  const go = (n: unknown, s: unknown, r: unknown): unknown => {
    if (n === s) return r;
    if (Array.isArray(n) && Array.isArray(s) && Array.isArray(r)) {
      return n.map((item, i) => {
        // Items are known by their key; without one, by their place.
        const at = isBag(item) && "key" in item ? s.findIndex((x) => isBag(x) && x.key === item.key) : i;
        return at >= 0 && at < s.length ? go(item, s[at], r[at]) : item;
      });
    }
    if (!isBag(n) || !isBag(s) || !isBag(r) || n.type === "doc") return n;
    const out: Bag = {};
    for (const k of Object.keys(n)) out[k] = go(n[k], s[k], r[k]);
    for (const stem of stemsOf(r)) {
      if (n[`${stem}En`] !== s[`${stem}En`]) {
        const source = s[`${stem}Ka`] as TextValue | null;
        write(source === "" ? null : source, n[`${stem}En`] as TextValue | null);
      }
      for (const suffix of ["Ka", "En", "Ru"]) out[stem + suffix] = r[stem + suffix];
    }
    return out;
  };
  return go(next, shown, real) as T;
}

/** Every text that was reworded between `before` and `after`, in the language `base` starts from. */
export function reworded(before: unknown, after: unknown, base: BaseLocale, found: (from: TextValue, to: TextValue) => void): void {
  if (before === after) return;
  if (Array.isArray(before) && Array.isArray(after)) {
    for (const [i, item] of after.entries()) {
      const was = isBag(item) && "key" in item ? before.find((x) => isBag(x) && x.key === item.key) : before[i];
      if (was !== undefined) reworded(was, item, base, found);
    }
  } else if (isBag(before) && isBag(after) && after.type !== "doc") {
    for (const stem of stemsOf(after)) {
      const from = sourceOf(before, stem, base);
      const to = sourceOf(after, stem, base);
      if (from !== null && to !== null && from !== to) found(from, to);
    }
    for (const k of Object.keys(after)) if (!/(Ka|En|Ru)$/.test(k)) reworded(before[k], after[k], base, found);
  }
}
