import { describe, expect, it } from "vitest";
import { AppError } from "../lib/errors.js";
import { createR2Storage, MAX_IMAGE_BYTES, mediaUrl, UPLOAD_URL_SECONDS } from "./media-storage.js";

const settings = {
  accountId: "0123456789abcdef0123456789abcdef",
  accessKeyId: "AKID0123456789abcdef",
  secretAccessKey: "secret0123456789abcdef0123456789abcdef",
  bucket: "mani-media",
};
const OBJECT = `https://${settings.accountId}.r2.cloudflarestorage.com/mani-media/media/abc.png`;
const PNG_HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);

/** A fake R2 that records each signed request and answers with the next prepared response. */
function fakeR2(...responses: (() => Response)[]) {
  const calls: Request[] = [];
  const fetchImpl = (async (input: Request) => {
    calls.push(input);
    const next = responses.shift();
    if (!next) throw new Error(`unexpected ${input.method} ${input.url}`);
    return next();
  }) as typeof fetch;
  return { storage: createR2Storage(settings, fetchImpl), calls };
}

const stored = (body: Buffer, headers: Record<string, string>) => () => new Response(new Uint8Array(body), { status: 206, headers });
const status = (code: number) => () => new Response(null, { status: code });

describe("R2 photo storage", () => {
  it("hands out a signed PUT address for the photo's own key", async () => {
    const { storage, calls } = fakeR2();
    const target = await storage.createUpload("abc", "image/png");

    expect(target.providerKey).toBe("media/abc.png");
    expect(target.uploadMethod).toBe("put");
    const url = new URL(target.uploadUrl);
    expect(`${url.origin}${url.pathname}`).toBe(OBJECT);
    expect(url.searchParams.get("X-Amz-Expires")).toBe(String(UPLOAD_URL_SECONDS));
    // The type is signed, so R2 refuses an upload sent as any other type.
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("content-type;host");
    expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
    expect(calls).toHaveLength(0);
  });

  it("reports a photo that hasn't arrived yet", async () => {
    const { storage } = fakeR2(status(404));
    await expect(storage.checkUpload("media/abc.png", "image/png")).resolves.toBeNull();
  });

  it("accepts an arrived photo after reading only its first bytes, and returns its real size", async () => {
    const { storage, calls } = fakeR2(stored(PNG_HEAD, { "content-type": "image/png", "content-range": "bytes 0-11/48213" }));

    await expect(storage.checkUpload("media/abc.png", "image/png")).resolves.toEqual({ bytes: 48213 });
    expect(calls[0]!.method).toBe("GET");
    expect(calls[0]!.url).toBe(OBJECT);
    expect(calls[0]!.headers.get("range")).toBe("bytes=0-11");
    expect(calls[0]!.headers.get("authorization")).toMatch(/^AWS4-HMAC-SHA256 Credential=AKID0123456789abcdef\/\d{8}\/auto\/s3\//);
  });

  it.each([
    ["isn't an image", Buffer.from("<script>alert(1)</script>"), { "content-type": "image/png", "content-range": "bytes 0-11/25" }],
    ["was stored with another type", PNG_HEAD, { "content-type": "text/html", "content-range": "bytes 0-11/48213" }],
    ["is larger than 10 MB", PNG_HEAD, { "content-type": "image/png", "content-range": `bytes 0-11/${MAX_IMAGE_BYTES + 1}` }],
  ])("deletes and refuses a file that %s", async (_, body, headers) => {
    const { storage, calls } = fakeR2(stored(body, headers), status(204));

    const error = await storage.checkUpload("media/abc.png", "image/png").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).status).toBe(400);
    expect(calls.map((c) => c.method)).toEqual(["GET", "DELETE"]);
    expect(calls[1]!.url).toBe(OBJECT);
  });

  it("says the storage is unavailable when R2 errors or can't be reached", async () => {
    const { storage } = fakeR2(status(500));
    await expect(storage.checkUpload("media/abc.png", "image/png")).rejects.toMatchObject({ status: 502 });

    const offline = createR2Storage(settings, (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch);
    await expect(offline.remove("media/abc.png")).rejects.toMatchObject({ status: 502 });
  });

  it("removes a photo, and counts one that is already gone as removed", async () => {
    const { storage, calls } = fakeR2(status(204), status(404));
    await storage.remove("media/abc.png");
    await storage.remove("media/abc.png");
    expect(calls.map((c) => c.method)).toEqual(["DELETE", "DELETE"]);
  });
});

describe("mediaUrl", () => {
  const r2 = { apiPublicUrl: "http://localhost:4000", media: { provider: "r2" as const, ...settings, publicUrl: "https://media.example.ge" } };

  it("points R2 photos at the bucket's public address", () => {
    expect(mediaUrl({ provider: "R2", providerKey: "media/abc.png" }, r2)).toBe("https://media.example.ge/media/abc.png");
  });

  it("points local photos at this API and keeps the website's own images", () => {
    expect(mediaUrl({ provider: "STATIC", providerKey: "local/abc.png" }, r2)).toBe("http://localhost:4000/media/abc.png");
    expect(mediaUrl({ provider: "STATIC", providerKey: "/images/house-1.jpg" }, r2)).toBe("/images/house-1.jpg");
  });
});
