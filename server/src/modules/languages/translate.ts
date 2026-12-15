import { createHash } from "node:crypto";

/**
 * Translation overlay for languages the admin adds (Admin › Languages).
 *
 * The public API answers an added language in its base language (ka, en or ru); then every text in
 * that answer that has a translation is swapped for it. Texts are matched by their exact content,
 * like a translation memory, so one translation covers every place the same text appears, and
 * nothing in the content tables needs a column per added language. Editing a text in its base
 * language makes it a new, untranslated text.
 */

/** Keys whose values are never visitor-facing text: addresses, ids, settings and codes. */
const SKIP_KEYS = new Set([
  "id",
  "slug",
  "href",
  "src",
  "url",
  "type",
  "kind",
  "key",
  "locale",
  "status",
  "look",
  "layout",
  "marker",
  "icon",
  "imageKey",
  "imageSide",
  "mediaId",
  "email",
  "phone",
  "whatsapp",
  "viber",
  "telegram",
  "messenger",
  "instagram",
  "facebook",
  "linkedin",
  "youtube",
  "tiktok",
  "mapUrl",
  "mapEmbedUrl",
  "linkHref",
  "canonicalUrl",
  "googleSiteVerification",
  "gtmId",
  "cloudflareToken",
  "theme",
  "style",
  "align",
  "size",
  "width",
  "height",
  "color",
  "variant",
  "path",
  "to",
  "from",
  "createdAt",
  "updatedAt",
  "lastModified",
  "publishedAt",
  "startDate",
  "endDate",
  "completedAt",
  "date",
  "companyName",
]);

const NOT_TEXT = [
  /^(https?:|mailto:|tel:|\/|#|data:)/i, // links and paths
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, // ids
  /^\d{4}-\d{2}-\d{2}([T ][\d:.]+Z?)?$/, // dates
  /^[a-z0-9_.-]+$/, // codes and settings ("night", "left", "accent")
  /^[\s\d.,:;%+\-–—/()×x*#№]*$/, // numbers, prices, phone numbers
];

/** Whether a string under `key` is text a visitor reads (and so may be translated). */
export function isTranslatable(key: string | null, value: string): boolean {
  if (key !== null && (SKIP_KEYS.has(key) || /(Url|Href|Id|Key|At)$/.test(key))) return false;
  const text = value.trim();
  if (!text || text.length > 20_000) return false;
  return !NOT_TEXT.some((re) => re.test(text));
}

export const hashSource = (source: string) => createHash("sha256").update(source).digest("hex");

/** Every translatable text in an API answer, once each. */
export function collectTexts(body: unknown): string[] {
  const found = new Set<string>();
  walk(body, null, (value) => {
    found.add(value);
    return value;
  });
  return [...found];
}

/** A copy of `body` with each text that has a translation in `translations` replaced by it. */
export function applyTranslations<T>(body: T, translations: ReadonlyMap<string, string>): T {
  if (translations.size === 0) return body;
  return walk(body, null, (value) => translations.get(value) ?? value) as T;
}

function walk(value: unknown, key: string | null, visit: (text: string) => string): unknown {
  if (typeof value === "string") return isTranslatable(key, value) ? visit(value) : value;
  if (Array.isArray(value)) return value.map((item) => walk(item, key, visit));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = walk(v, k, visit);
    return out;
  }
  return value;
}

