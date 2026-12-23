// Pure helpers of a service's own page (/services/<slug>). No "@/" value imports, so `npm test` can load it.
import type { PublicService } from "./public-types";

/** Search results show about this much of a description. */
const MAX_DESCRIPTION = 160;

const same = (a: string, b: string) => a.trim() === b.trim();

/** The service's description as paragraphs; none when it only repeats the summary shown above it. */
export function serviceParagraphs(s: Pick<PublicService, "summary" | "description">): string[] {
  if (same(s.summary, s.description)) return [];
  return s.description.split(/\n+/).map((p) => p.trim()).filter(Boolean);
}

/**
 * The page's text in search results: the description when it says more than the summary, else the
 * summary followed by what the service includes, so every service has a text of its own.
 * Cut at a word, at most `MAX_DESCRIPTION` characters.
 */
export function serviceMetaDescription(s: Pick<PublicService, "summary" | "description" | "features">): string {
  const own = serviceParagraphs(s).join(" ");
  const text = own || [s.summary.trim().replace(/[.。]$/, ""), s.features.join(", ")].filter(Boolean).join(". ");
  if (text.length <= MAX_DESCRIPTION) return text;
  const cut = text.slice(0, MAX_DESCRIPTION - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 1)).replace(/[\s,.;:–—-]+$/, "")}…`;
}

/** Up to `count` other services: the ones after it in the admin's order, then from the start, so every page gets links. */
export function otherServices<T extends { id: string }>(all: T[], id: string, count = 3): T[] {
  const i = all.findIndex((s) => s.id === id);
  return [...all.slice(i + 1), ...all.slice(0, Math.max(i, 0))].slice(0, count);
}
