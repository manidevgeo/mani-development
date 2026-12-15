/**
 * The admin panel's own languages: English (as written in the code), Georgian and Russian.
 *
 * Separate from the website's translations (i18n/locales): those are what Admin › Languages offers
 * for translation into added languages (Hebrew, German…), and the admin panel is not part of them.
 *
 * The English text is the key: `t("Save changes")`, `t("{name} was deleted.", { name })`. A text with
 * no translation is shown in English, so nothing ever goes blank. `npm run i18n:check` lists the
 * texts of the code that have no Georgian or Russian translation yet.
 *
 * Russian plural forms: a translation may hold "one|few|many" forms separated by "|"; the form is
 * picked by the `count` value (Intl.PluralRules). Georgian needs no forms (a number takes the singular).
 */

export type AdminLocale = "ka" | "ru" | "en";

/** In the switcher's order, with each language's own name. */
export const ADMIN_LOCALES: readonly { code: AdminLocale; native: string; short: string }[] = [
  { code: "ka", native: "ქართული", short: "KA" },
  { code: "ru", native: "Русский", short: "RU" },
  { code: "en", native: "English", short: "EN" },
];

export const DEFAULT_ADMIN_LOCALE: AdminLocale = "en";

export const isAdminLocale = (value: unknown): value is AdminLocale => value === "ka" || value === "ru" || value === "en";

export type Dictionary = Record<string, string>;

export type Vars = Record<string, string | number | null | undefined>;

/** Translates one English text with `dictionary` (none: English), filling in its `{name}` placeholders from `vars`. */
export function translate(locale: AdminLocale, dictionary: Dictionary | undefined, source: string, vars?: Vars): string {
  const found = dictionary && Object.hasOwn(dictionary, source) ? dictionary[source] : undefined;
  let text = found ?? source;
  if (found && found.includes("|") && typeof vars?.count === "number") text = pluralForm(locale, found, vars.count);
  return vars ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (vars[name] === undefined || vars[name] === null ? whole : String(vars[name]))) : text;
}

const ORDER: Record<string, number> = { one: 0, few: 1, many: 2, other: 2 };

function pluralForm(locale: AdminLocale, forms: string, count: number): string {
  const parts = forms.split("|");
  const index = ORDER[new Intl.PluralRules(locale).select(count)] ?? parts.length - 1;
  return parts[Math.min(index, parts.length - 1)]!;
}

/**
 * Marks an English text for translation where it is defined but shown elsewhere, e.g. in a list
 * at the top of a file. It returns the text unchanged; the code that shows it calls `t(text)`.
 */
export const msg = <T extends string>(source: T): T => source;

/** A translator for one language, as the admin's components receive it from `useT()`. */
export type Translate = (source: string, vars?: Vars) => string;

export const translatorFor = (locale: AdminLocale, dictionary: Dictionary | undefined): Translate => (source, vars) => translate(locale, dictionary, source, vars);
