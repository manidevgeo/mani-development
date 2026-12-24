import type { RequestHandler, Response } from "express";
import type { SiteRevalidator } from "../integrations/site-revalidator.js";

/**
 * The website's cache tags. They mirror the cacheTag() calls in client/lib/public-api.ts and the
 * tags client/lib/revalidate-request.ts accepts; a tag added there belongs here too.
 */
export const PUBLIC_TAGS = [
  "settings",
  "services",
  "team",
  "testimonials",
  "reviews",
  "slides",
  "projects",
  "pages",
  "navigation",
  "sitemap",
  "contact-form",
  "request-form",
  "languages",
] as const;

/**
 * What each admin area changes on the website's cache. Areas not listed change nothing cached:
 * inquiries are admin-only, and redirects are looked up by client/proxy.ts with a few-seconds memory.
 */
const TAGS_BY_AREA: Record<string, readonly string[]> = {
  // A page's title and address also show in menus and the sitemap.
  pages: ["pages", "navigation", "sitemap"],
  projects: ["projects", "sitemap"],
  // Each visible service has its own page, listed in the sitemap.
  services: ["services", "sitemap"],
  team: ["team"],
  testimonials: ["testimonials"],
  // The message after sending a review is served with the settings.
  reviews: ["reviews", "settings"],
  slides: ["slides"],
  navigation: ["navigation"],
  settings: ["settings"],
  // Fixed texts and single colors are cached with the settings.
  "site-look": ["settings"],
  "contact-form": ["contact-form"],
  "request-form": ["request-form"],
  // An added language's name, interface texts or translations can show anywhere.
  languages: [...PUBLIC_TAGS],
  translations: [...PUBLIC_TAGS],
};

const WRITES = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** The website content an admin request changes. `path` is relative to /api/admin, e.g. "/pages/<id>". */
export function tagsForAdminWrite(method: string, path: string): string[] {
  if (!WRITES.has(method)) return [];
  const area = path.split("/")[1] ?? "";
  // A photo's description (PATCH) shows wherever the photo is used. Uploads and deletes of photos
  // change nothing visible: a photo in use can't be deleted.
  if (area === "media") return method === "PATCH" ? [...PUBLIC_TAGS] : [];
  // Asking for translations is a POST that changes nothing.
  if (path === "/translations/lookup") return [];
  return [...(TAGS_BY_AREA[area] ?? [])];
}

/**
 * After a successful admin save, tells the website what changed before answering, so the admin's
 * own reload right after saving already shows the new content. Every route answers through
 * res.end (res.json and res.status(204).end() both do), so holding end() covers them all.
 * Failed saves (status 400 and up) answer at once and refresh nothing.
 */
export function revalidateAfterWrite(revalidate: SiteRevalidator): RequestHandler {
  return (req, res, next) => {
    const tags = tagsForAdminWrite(req.method, req.path);
    if (tags.length === 0) return next();
    const end = res.end.bind(res) as (...args: unknown[]) => Response;
    let held = false;
    res.end = ((...args: unknown[]) => {
      // Failed writes and a second end() pass straight through.
      if (held || res.statusCode >= 400) return end(...args);
      held = true;
      void revalidate(tags).finally(() => end(...args));
      return res;
    }) as Response["end"];
    next();
  };
}
