// Page metadata for every public route (SEO_ANALYTICS_PERFORMANCE §2). Pure: callers pass the data.
// Relative `.ts` imports so `npm test` (Node, no path aliases) can load this file.
import type { Metadata } from "next";
import { LOCALES, hasLocale, htmlLangOf, localizeHref, ogLocaleOf, type Locale, type SiteLocale } from "../../i18n/config.ts";
import type { ApiImage } from "@/lib/api";
import type { PublicSettings } from "@/lib/public-types";
import { SITE_NOINDEX } from "./indexing.ts";

/** The public address of the site, e.g. https://www.manidevelopment.ge (no trailing slash). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");

/** Staging and previews (lib/seo/indexing.ts): every page then asks search engines not to index it. */
export { SITE_NOINDEX };

/** `x-default` (visitors whose language matches neither version) gets the Georgian address. */
export const X_DEFAULT_LOCALE: Locale = "ka";

/** Used when neither the page nor the settings provide a share image. */
// Branded fallback (app/og-default.png/route.tsx): the gold logo on brand black.
export const FALLBACK_OG_IMAGE = { src: "/og-default.png", width: 1200, height: 630, alt: "MANI DEVELOPMENT" };

/** Absolute URL for a site path or an already absolute address. */
export function absoluteUrl(pathOrUrl: string): string {
  // The home page without a trailing slash, matching the canonical Next.js writes.
  if (pathOrUrl === "/") return SITE_URL;
  return new URL(pathOrUrl, `${SITE_URL}/`).toString();
}

/**
 * Every language one address exists in: the built-in ones the sitemap feed lists for it (all three
 * when unknown), then every language the admin added and switched on (the site serves each address
 * in those). Page metadata and the sitemap both use this, so their hreflang sets always agree.
 */
export function addressLocales(locales: readonly string[] | undefined, added: readonly string[] = []): SiteLocale[] {
  const available = (locales ?? LOCALES).filter(hasLocale);
  const builtIn: Locale[] = available.length ? available : [...LOCALES];
  return [...builtIn, ...added.filter((code) => !hasLocale(code))];
}

/** hreflang map for a locale-free path: every available language plus x-default. */
export function languageAlternates(path: string, locales: readonly SiteLocale[]): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const l of locales) languages[htmlLangOf(l)] = localizeHref(path, l);
  const xDefault = locales.includes(X_DEFAULT_LOCALE) ? X_DEFAULT_LOCALE : locales[0];
  if (xDefault) languages["x-default"] = localizeHref(path, xDefault);
  return languages;
}

export type MetadataInput = {
  locale: SiteLocale;
  /** Locale-free path, e.g. "/projects/vake-terraces". */
  path: string;
  settings: PublicSettings;
  /** Page title without the company suffix (the root layout's template adds it). */
  title?: string;
  /** Use the title as is (the homepage title already names the company). */
  absoluteTitle?: boolean;
  description?: string;
  /** When the page and the settings have none (meta:site.description). */
  fallbackDescription?: string;
  image?: Pick<ApiImage, "src" | "width" | "height" | "alt"> | null;
  /** Languages this address exists in (from the sitemap feed); both when unknown. */
  locales?: readonly string[];
  /** Languages the admin added and switched on: every address exists in them too. */
  added?: readonly string[];
  index?: boolean;
  follow?: boolean;
  type?: "website" | "article";
};

export function buildMetadata(input: MetadataInput): Metadata {
  const { locale, path, settings } = input;
  const locales = addressLocales(input.locales, input.added);
  // An address without its own version in this language points search engines at one that exists.
  const canonicalLocale = locales.includes(locale) ? locale : locales.includes(X_DEFAULT_LOCALE) ? X_DEFAULT_LOCALE : locales[0];
  const canonical = localizeHref(path, canonicalLocale);

  const description =
    input.description?.trim() || settings.defaultSeoDescription.trim() || input.fallbackDescription?.trim() || undefined;
  const fullTitle = input.title ? (input.absoluteTitle ? input.title : `${input.title} — ${settings.companyName}`) : undefined;
  const image = input.image ?? settings.defaultOgImage ?? FALLBACK_OG_IMAGE;
  const ogImage = { url: absoluteUrl(image.src), width: image.width, height: image.height, alt: image.alt || fullTitle || settings.companyName };

  const index = !SITE_NOINDEX && input.index !== false;
  const follow = !SITE_NOINDEX && input.follow !== false;

  return {
    ...(input.title ? { title: input.absoluteTitle ? { absolute: input.title } : input.title } : {}),
    description,
    alternates: { canonical, languages: languageAlternates(path, locales) },
    openGraph: {
      type: input.type ?? "website",
      siteName: settings.companyName,
      title: fullTitle,
      description,
      url: canonical,
      locale: ogLocaleOf(locale),
      alternateLocale: locales.filter((l) => l !== locale).map(ogLocaleOf),
      images: [ogImage],
    },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: [ogImage] },
    robots: { index, follow },
    ...(settings.googleSiteVerification ? { verification: { google: settings.googleSiteVerification } } : {}),
  };
}
