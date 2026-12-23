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

/**
 * Formatted text (rich-text.ts) may be translated whole: its translation is a document of its own, so
 * it can have other paragraphs, links and bold words than the original. The document stands in the
 * translations table as `richtext:` and its JSON with sorted keys (the database reorders them). One
 * without a whole translation is translated text by text, like everything else.
 */
export const DOC_PREFIX = "richtext:";

type Doc = { type: "doc"; content: unknown[] };
const isDoc = (value: object): value is Doc => (value as Doc).type === "doc" && Array.isArray((value as Doc).content);

function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, sorted(v)]),
    );
  }
  return value;
}

/** What a document is stored under in the translations table. */
export const docSource = (doc: unknown) => DOC_PREFIX + JSON.stringify(sorted(doc));

/** The document in a stored translation, or null when it isn't one. */
export function readDoc(text: string): Doc | null {
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" && isDoc(value) ? value : null;
  } catch {
    return null;
  }
}

/** Every formatted document in an API answer, as `docSource` names it, once each. */
export function collectDocs(body: unknown): string[] {
  const found = new Set<string>();
  walk(body, null, (value) => value, (doc) => {
    found.add(docSource(doc));
    return undefined;
  });
  return [...found];
}

/**
 * Every translatable text in an API answer, once each. The texts inside the documents in `skipDocs`
 * (those translated whole) are left out.
 */
export function collectTexts(body: unknown, skipDocs?: ReadonlyMap<string, unknown>): string[] {
  const found = new Set<string>();
  walk(
    body,
    null,
    (value) => {
      found.add(value);
      return value;
    },
    (doc) => (skipDocs?.has(docSource(doc)) ? doc : undefined),
  );
  return [...found];
}

/** A copy of `body` with each text and document that has a translation replaced by it. */
export function applyTranslations<T>(body: T, translations: ReadonlyMap<string, string>, docs?: ReadonlyMap<string, unknown>): T {
  if (translations.size === 0 && !docs?.size) return body;
  return walk(body, null, (value) => translations.get(value) ?? value, docs?.size ? (doc) => docs.get(docSource(doc)) : undefined) as T;
}

/** `visitDoc` may answer with a whole document; without one, the document's own texts are visited. */
function walk(value: unknown, key: string | null, visit: (text: string) => string, visitDoc?: (doc: Doc) => unknown): unknown {
  if (typeof value === "string") return isTranslatable(key, value) ? visit(value) : value;
  if (Array.isArray(value)) return value.map((item) => walk(item, key, visit, visitDoc));
  if (value && typeof value === "object") {
    if (visitDoc && isDoc(value)) {
      const whole = visitDoc(value);
      if (whole !== undefined) return whole;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = walk(v, k, visit, visitDoc);
    return out;
  }
  return value;
}
