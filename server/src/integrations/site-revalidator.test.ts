import { describe, expect, it, vi } from "vitest";
import { createSiteRevalidator } from "./site-revalidator.js";

const SECRET = "s".repeat(32);
const target = { url: "https://site.test/api/revalidate", secret: SECRET };
const fakeLogger = () => ({ warn: vi.fn() });

describe("createSiteRevalidator", () => {
  it("does nothing when not configured", async () => {
    const fetch = vi.fn();
    await createSiteRevalidator(null, fakeLogger(), { fetch })(["settings"]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does nothing for an empty tag list", async () => {
    const fetch = vi.fn();
    await createSiteRevalidator(target, fakeLogger(), { fetch })([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("posts the tags with the secret", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    await createSiteRevalidator(target, fakeLogger(), { fetch })(["settings", "pages"]);

    expect(fetch).toHaveBeenCalledOnce();
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("https://site.test/api/revalidate");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ "x-revalidate-secret": SECRET, "content-type": "application/json" });
    expect(init.body).toBe(JSON.stringify({ tags: ["settings", "pages"] }));
  });

  it("resolves and warns when the website answers an error", async () => {
    const logger = fakeLogger();
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));

    await expect(createSiteRevalidator(target, logger, { fetch })(["settings"])).resolves.toBeUndefined();
    expect(logger.warn).toHaveBeenCalledOnce();
    expect(logger.warn.mock.calls[0]![0]).toMatchObject({ status: 401 });
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain(SECRET);
  });

  it("resolves and warns when the website can't be reached", async () => {
    const logger = fakeLogger();
    const fetch = vi.fn().mockRejectedValue(new TypeError("fetch failed"));

    await expect(createSiteRevalidator(target, logger, { fetch })(["settings"])).resolves.toBeUndefined();
    expect(logger.warn).toHaveBeenCalledOnce();
  });

  it("gives up after the timeout", async () => {
    const logger = fakeLogger();
    const fetch = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason))),
    );
    const started = Date.now();

    await expect(createSiteRevalidator(target, logger, { fetch: fetch as typeof globalThis.fetch, timeoutMs: 20 })(["settings"])).resolves.toBeUndefined();
    expect(Date.now() - started).toBeLessThan(500);
    expect(logger.warn).toHaveBeenCalledOnce();
  });
});
