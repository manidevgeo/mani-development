/**
 * Locale configuration shared by the proxy, Server Components and Client Components.
 * Keep this file free of server-only or client-only imports.
 *
 * URL strategy: English (the default) lives at unprefixed paths (`/projects`), Georgian
 * under `/ka` (`/ka/projects`) and Russian under `/ru` (`/ru/projects`). Internally every route sits under `app/[lang]`, and the
 * proxy rewrites unprefixed requests to `/en/...`.
 */
export const LOCALES = ["en", "ka", "ru"] as const;
/** A built-in language: its texts live in the translation files and its own database columns. */
export type Locale = (typeof LOCALES)[number];

/**
 * Any language the website serves: a built-in one, or one the admin added (Admin › Languages,
 * 2–3 lowercase letters, served at `/<code>/...`). An added language starts from a built-in one
 * (`baseLocale`) and shows its translations over it.
 */
export type SiteLocale = string;
export const LOCALE_CODE = /^[a-z]{2,3}$/;

/** A language the admin added, as the public API lists it. */
export type AddedLanguage = { code: string; nativeName: string; shortLabel: string; baseLocale: Locale; updatedAt: string };

/** One entry of the language menu. */
export type LanguageOption = { code: SiteLocale; native: string; short: string; htmlLang: string };

/** The order the language menu lists the built-in languages in (KA, EN, RU); added ones follow. */
export const DISPLAY_ORDER: readonly Locale[] = ["ka", "en", "ru"];

export const DEFAULT_LOCALE: Locale = "en";

/** Remembers an explicit language choice so a refresh or an unprefixed link keeps it. */
export const LOCALE_COOKIE = "lintel-locale";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Native names are shown in the switcher; `short` is the compact label. */
export const LOCALE_LABELS: Record<Locale, { native: string; short: string; htmlLang: string; ogLocale: string }> = {
  en: { native: "English", short: "EN", htmlLang: "en", ogLocale: "en_GB" },
  ka: { native: "ქართული", short: "KA", htmlLang: "ka", ogLocale: "ka_GE" },
  ru: { native: "Русский", short: "RU", htmlLang: "ru", ogLocale: "ru_RU" },
};

/** Sections that are never localized (internal CMS). */
export const UNLOCALIZED_PREFIXES = ["/admin"];

/** Every language of the menu, in its order: the built-in ones, then those the admin added. */
export function languageOptions(added: readonly AddedLanguage[]): LanguageOption[] {
  return [
    ...DISPLAY_ORDER.map((code) => ({ code, native: LOCALE_LABELS[code].native, short: LOCALE_LABELS[code].short, htmlLang: LOCALE_LABELS[code].htmlLang })),
    ...added.filter((l) => !hasLocale(l.code)).map((l) => ({ code: l.code, native: l.nativeName, short: l.shortLabel, htmlLang: l.code })),
  ];
}

/** The `<html lang>` value and the Open Graph locale of any language. */
export const htmlLangOf = (locale: SiteLocale) => (hasLocale(locale) ? LOCALE_LABELS[locale].htmlLang : locale);
export const ogLocaleOf = (locale: SiteLocale) => (hasLocale(locale) ? LOCALE_LABELS[locale].ogLocale : locale);

/** Languages written right to left (by ISO 639 code): their pages are laid out mirrored. */
const RTL_CODES = new Set(["ar", "arc", "ckb", "dv", "fa", "he", "iw", "ps", "sd", "syr", "ug", "ur", "yi"]);
export const isRtl = (locale: SiteLocale) => RTL_CODES.has(locale);
export const dirOf = (locale: SiteLocale): "rtl" | "ltr" => (isRtl(locale) ? "rtl" : "ltr");

/** The locale-free path of a browser pathname in the known current language. */
export function stripLocale(pathname: string, locale: SiteLocale): string {
  if (locale === DEFAULT_LOCALE) return pathname || "/";
  if (pathname === `/${locale}`) return "/";
  return pathname.startsWith(`/${locale}/`) ? pathname.slice(locale.length + 1) : pathname || "/";
}

export function hasLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** Splits a browser pathname into its locale and the locale-free path (always starting with "/"). */
export function splitLocale(pathname: string): { locale: Locale; path: string } {
  const [, first, ...rest] = pathname.split("/");
  if (hasLocale(first) && first !== DEFAULT_LOCALE) {
    return { locale: first, path: `/${rest.join("/")}` };
  }
  if (first === DEFAULT_LOCALE) return { locale: DEFAULT_LOCALE, path: `/${rest.join("/")}` };
  return { locale: DEFAULT_LOCALE, path: pathname || "/" };
}

export function isUnlocalizedPath(path: string): boolean {
  return UNLOCALIZED_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
}

/**
 * Turns a locale-free internal href (`/projects?x=1#y`) into the public URL for `locale`.
 * External links, hash-only links and unlocalized sections are returned unchanged.
 */
export function localizeHref(href: string, locale: SiteLocale): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  const pathEnd = href.search(/[?#]/);
  const path = pathEnd === -1 ? href : href.slice(0, pathEnd);
  const suffix = pathEnd === -1 ? "" : href.slice(pathEnd);
  if (locale === DEFAULT_LOCALE || isUnlocalizedPath(path)) return href;
  return `/${locale}${path === "/" ? "" : path}${suffix}`;
}
