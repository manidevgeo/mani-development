import type { Logger } from "pino";

/**
 * Tells the website (client/app/api/revalidate) which of its cached content an admin save changed,
 * so visitors see the change within seconds instead of after the once-a-minute refresh.
 * The returned promise never rejects: a failed or slow call is logged and the save goes on.
 * Tests inject their own function instead of calling the website.
 */
export type SiteRevalidator = (tags: readonly string[]) => Promise<void>;

const DEFAULT_TIMEOUT_MS = 2_000;

export function createSiteRevalidator(
  target: { url: string; secret: string } | null,
  logger: Pick<Logger, "warn">,
  options: { fetch?: typeof fetch; timeoutMs?: number } = {},
): SiteRevalidator {
  if (!target) return async () => {};
  const fetchImpl = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  return async (tags) => {
    if (tags.length === 0) return;
    try {
      const res = await fetchImpl(target.url, {
        method: "POST",
        headers: { "x-revalidate-secret": target.secret, "content-type": "application/json" },
        body: JSON.stringify({ tags }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) logger.warn({ tags, status: res.status }, "website refresh failed");
    } catch (error) {
      // The website is down or slow: it still refreshes on its own within a minute.
      logger.warn({ tags, err: error }, "website refresh failed");
    }
  };
}
