// In-place text editing: a text on the page is named by a path in what the website draws
// ("title", "items.2.body", "facts.0.value", "primary.label"); the live editor turns the path plus
// the language being edited into the editor's own field ("items", "2", "bodyRu") and updates it.
// Pure (no React), so `npm test` can load it.
import type { Locale } from "@/i18n/config";

/** A text's place in a section, e.g. "title", "items.2.body", "facts.0.value", "link.label". */
export type FieldPath = string;

const SUFFIX: Record<Locale, string> = { ka: "Ka", en: "En", ru: "Ru" };

/** Website names whose editor field is named differently. */
const RENAMED: Record<string, string> = { "primary.label": "primaryLabel", "secondary.label": "secondaryLabel", "link.label": "linkLabel", "button.label": "buttonLabel" };

/** The editor field for a path in a language: ["items", "2", "bodyRu"]. */
export function fieldKey(path: FieldPath, lang: Locale): string[] {
  const parts = (RENAMED[path] ?? path).split(".");
  const last = parts.pop()!;
  return [...parts, `${last}${SUFFIX[lang]}`];
}

type Bag = Record<string, unknown>;
const isBag = (v: unknown): v is Bag => typeof v === "object" && v !== null;

/** The editor's value at a path in a language, or undefined when there is none. */
export function getField(section: unknown, path: FieldPath, lang: Locale): unknown {
  let at: unknown = section;
  for (const part of fieldKey(path, lang)) {
    if (!isBag(at)) return undefined;
    at = at[part];
  }
  return at;
}

/**
 * A copy of the section with the field at the path, in the language, set to `value`. Only the
 * objects on the way are copied; items keep their order and their other languages. The section
 * comes back as it is when the path leads to an item that doesn't exist.
 */
export function setField<T>(section: T, path: FieldPath, lang: Locale, value: unknown): T {
  return setIn(section, fieldKey(path, lang), value) as T;
}

function setIn(at: unknown, keys: string[], value: unknown): unknown {
  const [key, ...rest] = keys;
  if (key === undefined || !isBag(at)) return at;
  if (Array.isArray(at)) {
    const i = Number(key);
    if (!Number.isInteger(i) || i < 0 || i >= at.length) return at;
    if (!rest.length) return at;
    const copy = [...at];
    copy[i] = setIn(at[i], rest, value);
    return copy[i] === at[i] ? at : copy;
  }
  if (!rest.length) return { ...at, [key]: value };
  if (!(key in at)) return at;
  const inner = setIn(at[key], rest, value);
  return inner === at[key] ? at : { ...at, [key]: inner };
}
