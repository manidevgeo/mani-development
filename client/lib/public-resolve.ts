// What lives at a dynamic site address (GET /api/public/resolve, API_CONTRACTS §8.6), for proxy.ts.
// Pure apart from the injected `fetch`, so it can be tested without Next.js.

export type Resolution = { kind: "page" | "service" } | { kind: "redirect"; to: string } | { kind: "none" };

/**
 * Lists whose items have their own page, at `/<list>/<slug>`. The website has no projects any more;
 * their old addresses are still looked up, so an admin can redirect them (otherwise: not found).
 */
const DETAIL = new Set(["projects", "services"]);

/** Fixed routes under app/[lang]/(site) (and the admin): they never need the API lookup. */
const FIXED = new Set(["", "services", "about", "contact", "admin"]);

/**
 * True for the addresses served by the dynamic routes: `/<slug>` (custom pages) and
 * `/services/<slug>`, plus the old `/projects/<slug>`. Paths are locale-free (`/ka` already removed).
 */
export function isDynamicPath(path: string): boolean {
  const parts = path.replace(/\/+$/, "").split("/").slice(1);
  if (parts.length === 1) return !FIXED.has(parts[0]);
  return parts.length === 2 && DETAIL.has(parts[0]) && parts[1] !== "";
}

/** Server-to-API address (same rule as lib/public-api.ts). */
export const RESOLVE_API_BASE = (process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/+$/, "");

// Short on purpose: publishing, renaming or adding a redirect in the admin must show within seconds,
// and this memory can't be cleared on save (app/api/revalidate doesn't reach Proxy). It still spares
// the API a burst of requests for the same address.
const TTL_MS = 2_500;
const MAX_ENTRIES = 1000;
const TIMEOUT_MS = 1500;
/** After a failed lookup, skip the API for this long, so an outage doesn't add 1.5 s to every visit. */
export const PAUSE_AFTER_FAILURE_MS = 5_000;

type Entry = { value: Resolution; expires: number };

/**
 * A resolver with a few-seconds in-memory cache (hits and misses alike). Returns `null` when the
 * API can't answer (unreachable, slow, error status, unexpected body): the caller then lets the
 * request through, and the page decides (fail open). Failures are not cached per address, but
 * after one the resolver answers `null` at once for a few seconds instead of waiting again.
 */
export function createResolver(apiBase: string, fetchImpl: typeof fetch = fetch, now: () => number = Date.now) {
  const cache = new Map<string, Entry>();
  let pausedUntil = 0;

  return async function resolve(path: string): Promise<Resolution | null> {
    const t = now();
    const hit = cache.get(path);
    if (hit && hit.expires > t) return hit.value;
    if (hit) cache.delete(path);
    if (t < pausedUntil) return null;

    let value: Resolution | null = null;
    try {
      const res = await fetchImpl(`${apiBase}/api/public/resolve?path=${encodeURIComponent(path)}`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
      if (res.ok) value = parse(await res.json());
    } catch {
      value = null;
    }
    if (!value) {
      pausedUntil = t + PAUSE_AFTER_FAILURE_MS;
      return null;
    }

    if (cache.size >= MAX_ENTRIES) {
      // Oldest first (Map keeps insertion order).
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(path, { value, expires: t + TTL_MS });
    return value;
  };
}

function parse(body: unknown): Resolution | null {
  if (!body || typeof body !== "object") return null;
  const { kind, to } = body as { kind?: unknown; to?: unknown };
  if (kind === "page" || kind === "service" || kind === "none") return { kind };
  // Only same-site paths are followed (never "//host" or a full URL).
  if (kind === "redirect" && typeof to === "string" && /^\/(?!\/)[^\s?#]*$/.test(to)) return { kind, to };
  return null;
}

const LANGUAGES_TTL_MS = 10_000;

/**
 * The codes of the languages the admin added and switched on (GET /api/public/languages), for
 * proxy.ts: `/de/...` is served in that language instead of being taken for a page address.
 * Remembered for a few seconds; when the API can't answer, the last list (or none) is used.
 */
export function createLanguageList(apiBase: string, fetchImpl: typeof fetch = fetch, now: () => number = Date.now) {
  let codes: string[] = [];
  let expires = 0;
  let pending: Promise<string[]> | null = null;

  return function languages(): Promise<string[]> {
    if (now() < expires) return Promise.resolve(codes);
    pending ??= fetchImpl(`${apiBase}/api/public/languages`, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" })
      .then(async (res) => {
        const body = res.ok ? ((await res.json()) as { items?: { code?: unknown }[] }) : null;
        if (Array.isArray(body?.items)) {
          codes = body.items.map((l) => l.code).filter((c): c is string => typeof c === "string" && /^[a-z]{2,3}$/.test(c));
        }
        expires = now() + LANGUAGES_TTL_MS;
        return codes;
      })
      .catch(() => {
        expires = now() + PAUSE_AFTER_FAILURE_MS;
        return codes;
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  };
}
