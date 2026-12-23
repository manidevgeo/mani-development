// Structured data builders (SEO_ANALYTICS_PERFORMANCE §5). Values come only from settings,
// API records and the configured site address. Relative `.ts` imports so `npm test` can load it.
import { localizeHref, type SiteLocale as Locale } from "../../i18n/config.ts";
import type { PublicService, PublicSettings } from "@/lib/public-types";
import { SITE_URL, absoluteUrl } from "./metadata.ts";

type Json = Record<string, unknown>;

/** One identifier for the company in every language, so the pages describe a single entity. */
export const ORGANIZATION_ID = `${SITE_URL}/#organization`;

export function websiteJsonLd(settings: PublicSettings, locale: Locale): Json {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: settings.companyName,
    url: absoluteUrl(localizeHref("/", locale)),
    inLanguage: locale,
    // The company the site belongs to; contractorJsonLd describes it (when it has an address).
    ...(settings.address ? { publisher: { "@id": ORGANIZATION_ID } } : {}),
  };
}

/** The company as a `GeneralContractor` (a LocalBusiness type). Needs at least a name and address. */
export function contractorJsonLd(settings: PublicSettings, locale: Locale): Json | null {
  if (!settings.address) return null;
  const sameAs = [settings.instagramUrl, settings.linkedinUrl, settings.facebookUrl, settings.behanceUrl].filter((u) => /^https?:\/\//i.test(u));
  return {
    "@context": "https://schema.org",
    "@type": "GeneralContractor",
    "@id": ORGANIZATION_ID,
    name: settings.companyName,
    url: absoluteUrl(localizeHref("/", locale)),
    logo: absoluteUrl("/icon.svg"),
    ...(settings.defaultOgImage ? { image: absoluteUrl(settings.defaultOgImage.src) } : {}),
    address: { "@type": "PostalAddress", streetAddress: settings.address, addressCountry: "GE" },
    ...(settings.phone ? { telephone: settings.phone } : {}),
    ...(settings.email ? { email: settings.email } : {}),
    ...(settings.latitude !== null && settings.longitude !== null
      ? { geo: { "@type": "GeoCoordinates", latitude: settings.latitude, longitude: settings.longitude } }
      : {}),
    ...(/^https:\/\//i.test(settings.mapUrl) ? { hasMap: settings.mapUrl } : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };
}

/** One service, provided by the company (described in full when it has an address, else by name). */
export function serviceJsonLd(service: PublicService, settings: PublicSettings, locale: Locale): Json {
  const url = absoluteUrl(localizeHref(`/services/${service.slug}`, locale));
  // Each page is read on its own, so the company is written out here and not only referred to.
  const company = contractorJsonLd(settings, locale) ?? {
    "@type": "Organization",
    name: settings.companyName,
    url: absoluteUrl(localizeHref("/", locale)),
  };
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${url}#service`,
    name: service.title,
    serviceType: service.title,
    description: service.description || service.summary,
    url,
    areaServed: { "@type": "Country", name: "Georgia" },
    // Without its own @context (JSON leaves out undefined): the one above covers it.
    provider: { ...company, "@context": undefined },
    ...(service.features.length
      ? {
          hasOfferCatalog: {
            "@type": "OfferCatalog",
            name: service.title,
            itemListElement: service.features.map((name) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name } })),
          },
        }
      : {}),
  };
}

/** Home → … → current page. Each item is a locale-free path and its visible name. */
export function breadcrumbJsonLd(items: { name: string; path: string }[], locale: Locale): Json {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absoluteUrl(localizeHref(item.path, locale)),
    })),
  };
}

/**
 * JSON for a <script type="application/ld+json">. `<`, `>` and `&` become JSON escapes (the
 * backslash must reach the output: "\u003c" alone in source is just "<"), so no value, such as a
 * page title with "</script>", can close the tag or open a comment. JSON.parse reads it back unchanged.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}
