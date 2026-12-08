import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { AwsClient } from "aws4fetch";
import type { Config } from "../config/env.js";
import { AppError } from "../lib/errors.js";

/**
 * Where uploaded photos live (docs/INTEGRATIONS.md §1). The browser always uploads straight to
 * the URL returned by `createUpload`, then asks the API to mark the photo ready.
 *
 * - local: a folder on this machine, served by the API at /media. Development only (Render's
 *   disk is wiped on every deploy; config refuses it in production).
 * - r2: a Cloudflare R2 bucket. The browser PUTs the file to a short-lived signed URL, so photos
 *   never pass through our server; visitors load them from the bucket's public domain.
 */
export type UploadTarget = { providerKey: string; uploadUrl: string; uploadMethod: "raw" | "put" };

export type MediaStorage = {
  provider: "STATIC" | "R2";
  createUpload(mediaId: string, mimeType: ImageType): Promise<UploadTarget>;
  /**
   * The stored file's size once it has arrived, or null while it hasn't. A file that arrived but
   * isn't the announced image type is deleted and refused with 400.
   */
  checkUpload(providerKey: string, mimeType: ImageType): Promise<{ bytes: number } | null>;
  /** Saves bytes sent to the local upload URL (local storage only). */
  saveLocal?(providerKey: string, bytes: Buffer): Promise<void>;
  /** Removes the stored file. A file that is already gone counts as removed. */
  remove(providerKey: string): Promise<void>;
};

export const LOCAL_MEDIA_PREFIX = "local/";
export const R2_MEDIA_PREFIX = "media/";

/** Image types accepted for upload, with their file extensions. */
export const IMAGE_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" } as const;
export type ImageType = keyof typeof IMAGE_TYPES;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** How many leading bytes `looksLike` needs. */
export const SIGNATURE_BYTES = 12;

/** The first bytes of each accepted format, so a renamed file of another kind is refused. */
export function looksLike(type: ImageType, bytes: Buffer): boolean {
  const ascii = (start: number, end: number) => bytes.subarray(start, end).toString("latin1");
  switch (type) {
    case "image/jpeg":
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "image/png":
      return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case "image/webp":
      return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
    case "image/avif":
      return ascii(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(8, 12));
  }
}

export const invalidImage = () =>
  new AppError(400, "VALIDATION_FAILED", "The file isn't the image type that was announced.", {
    fieldErrors: { file: [{ code: "invalid_image" }] },
  });

export function createLocalStorage(dir: string, apiPublicUrl: string): MediaStorage {
  const root = path.resolve(dir);
  const fileOf = (providerKey: string) => path.join(root, path.basename(providerKey.slice(LOCAL_MEDIA_PREFIX.length)));
  return {
    provider: "STATIC",
    async createUpload(mediaId, mimeType) {
      return {
        providerKey: `${LOCAL_MEDIA_PREFIX}${mediaId}.${IMAGE_TYPES[mimeType]}`,
        uploadUrl: `${apiPublicUrl}/api/admin/media/${mediaId}/file`,
        uploadMethod: "raw",
      };
    },
    // The upload route already checked the bytes before saving them.
    async checkUpload(providerKey) {
      try {
        return { bytes: (await stat(fileOf(providerKey))).size };
      } catch {
        return null;
      }
    },
    async saveLocal(providerKey, bytes) {
      await mkdir(root, { recursive: true });
      await writeFile(fileOf(providerKey), bytes);
    },
    async remove(providerKey) {
      await rm(fileOf(providerKey), { force: true });
    },
  };
}

export type R2Settings = { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string };

/** How long a signed upload URL works. Long enough for a 10 MB photo on a slow connection. */
export const UPLOAD_URL_SECONDS = 15 * 60;
const TIMEOUT_MS = 10_000;

const unavailable = () => new AppError(502, "UPSTREAM_UNAVAILABLE", "The photo storage did not respond. Please try again.");

/** The total size from a `Content-Range: bytes 0-11/12345` header. */
function totalSize(res: Response): number | null {
  const range = res.headers.get("content-range")?.match(/\/(\d+)$/);
  if (range) return Number(range[1]);
  const length = res.headers.get("content-length");
  return res.status === 200 && length !== null ? Number(length) : null;
}

export function createR2Storage(settings: R2Settings, fetchImpl: typeof fetch = fetch): MediaStorage {
  // R2 speaks the S3 API; "auto" is its only region (developers.cloudflare.com/r2/api/s3/api/).
  const client = new AwsClient({
    accessKeyId: settings.accessKeyId,
    secretAccessKey: settings.secretAccessKey,
    service: "s3",
    region: "auto",
    retries: 0,
  });
  const objectUrl = (key: string) =>
    `https://${settings.accountId}.r2.cloudflarestorage.com/${settings.bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;

  const send = async (key: string, init: RequestInit): Promise<Response> => {
    try {
      const signed = await client.sign(objectUrl(key), init);
      return await fetchImpl(signed, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw unavailable();
    }
  };

  const remove = async (key: string) => {
    const res = await send(key, { method: "DELETE" });
    // R2 answers 204 whether or not the object existed.
    if (!res.ok && res.status !== 404) throw unavailable();
  };

  return {
    provider: "R2",
    async createUpload(mediaId, mimeType) {
      const key = `${R2_MEDIA_PREFIX}${mediaId}.${IMAGE_TYPES[mimeType]}`;
      const url = new URL(objectUrl(key));
      url.searchParams.set("X-Amz-Expires", String(UPLOAD_URL_SECONDS));
      // Content-Type is part of the signature (allHeaders), so R2 refuses a PUT of any other type,
      // and the public domain serves the photo with the type checked here.
      const signed = await client.sign(url.toString(), {
        method: "PUT",
        headers: { "Content-Type": mimeType },
        aws: { signQuery: true, allHeaders: true },
      });
      return { providerKey: key, uploadUrl: signed.url, uploadMethod: "put" };
    },
    async checkUpload(key, mimeType) {
      // R2 stores any bytes up to any size, so check what actually arrived: its size, its
      // stored type and its first bytes (docs/INTEGRATIONS.md §1.3).
      const res = await send(key, { method: "GET", headers: { Range: `bytes=0-${SIGNATURE_BYTES - 1}` } });
      if (res.status === 404) return null;
      if (res.status !== 200 && res.status !== 206) throw unavailable();
      const head = Buffer.from(await res.arrayBuffer().catch(() => new ArrayBuffer(0)));
      const bytes = totalSize(res);
      const type = res.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
      if (bytes === null || bytes === 0 || bytes > MAX_IMAGE_BYTES || type !== mimeType || !looksLike(mimeType, head)) {
        await remove(key).catch(() => undefined);
        throw invalidImage();
      }
      return { bytes };
    },
    remove,
  };
}

export function createMediaStorage(config: Config): MediaStorage {
  return config.media.provider === "r2"
    ? createR2Storage(config.media)
    : createLocalStorage(config.media.dir, config.apiPublicUrl);
}

/** The address browsers load a photo from. */
export function mediaUrl(asset: { provider: string; providerKey: string }, config: Pick<Config, "apiPublicUrl" | "media">): string {
  if (asset.provider === "R2") {
    // Only without R2 settings (a copy of the production database opened locally): a path
    // that loads nothing, rather than an error for the whole page.
    const base = config.media.provider === "r2" ? config.media.publicUrl : "";
    return `${base}/${asset.providerKey}`;
  }
  if (asset.providerKey.startsWith(LOCAL_MEDIA_PREFIX)) {
    return `${config.apiPublicUrl}/media/${asset.providerKey.slice(LOCAL_MEDIA_PREFIX.length)}`;
  }
  // Seed images shipped with the website (e.g. /images/house-1.jpg).
  return asset.providerKey;
}
