// Checks a refresh request from the API (app/api/revalidate/route.ts). Kept free of Next.js and "@/"
// imports so Node's own test runner can load it (`npm test`).
import { createHash, timingSafeEqual } from "node:crypto";

export type RevalidateCheck = { status: 200; tags: string[] } | { status: 400 | 401 | 503 };

/**
 * The cache tags of lib/public-api.ts. The API's list (server/src/middleware/revalidate-after-write.ts)
 * mirrors the fixed ones; a tag added there belongs here too.
 */
const KNOWN_TAG = /^(settings|services|team|testimonials|reviews|slides|projects|pages|navigation|sitemap|contact-form|request-form|languages|(project|page):[a-z0-9-]{1,80})$/;
const MAX_TAGS = 20;
const MIN_SECRET_LENGTH = 32;

// Comparing digests keeps the comparison the same length and constant-time whatever was sent.
const digest = (value: string) => createHash("sha256").update(value).digest();

export function checkRevalidateRequest(secretHeader: string | null, expectedSecret: string | undefined, body: unknown): RevalidateCheck {
  if (!expectedSecret || expectedSecret.length < MIN_SECRET_LENGTH) return { status: 503 };
  if (secretHeader === null || !timingSafeEqual(digest(secretHeader), digest(expectedSecret))) return { status: 401 };
  const tags = (body as { tags?: unknown } | null)?.tags;
  if (!Array.isArray(tags) || tags.length === 0 || tags.length > MAX_TAGS) return { status: 400 };
  if (!tags.every((tag) => typeof tag === "string" && KNOWN_TAG.test(tag))) return { status: 400 };
  return { status: 200, tags: [...new Set(tags as string[])] };
}
