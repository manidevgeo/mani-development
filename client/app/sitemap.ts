import type { MetadataRoute } from "next";
import { localizeHref } from "@/i18n/config";
import { getAddedLanguages, getSitemap } from "@/lib/public-api";
import { absoluteUrl, addressLocales, languageAlternates } from "@/lib/seo/metadata";

/** The fixed pages, listed when the API can't be reached so the sitemap is never empty. */
const FIXED_PATHS = ["/", "/projects", "/services", "/about", "/contact"];

/**
 * One entry per language version of every indexable published address (GET /api/public/sitemap),
 * with absolute URLs and hreflang alternates (each version lists itself, the others and x-default).
 * The languages are the same as each page's own hreflang tags (addressLocales): the built-in ones
 * the feed lists, plus every language the admin added and switched on.
 * Both reads are cached, refreshed about once a minute.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [fetched, added] = await Promise.all([getSitemap(), getAddedLanguages()]);
  const feed = fetched ?? FIXED_PATHS.map((path) => ({ path, lastModified: undefined, locales: undefined }));
  const addedCodes = added.map((l) => l.code);
  return feed.flatMap((entry) => {
    const locales = addressLocales(entry.locales, addedCodes);
    const languages = Object.fromEntries(
      Object.entries(languageAlternates(entry.path, locales)).map(([lang, href]) => [lang, absoluteUrl(href)]),
    );
    return locales.map((locale) => ({
      url: absoluteUrl(localizeHref(entry.path, locale)),
      ...(entry.lastModified ? { lastModified: entry.lastModified } : {}),
      alternates: { languages },
    }));
  });
}
