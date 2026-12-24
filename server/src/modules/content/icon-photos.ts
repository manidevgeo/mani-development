import type { Config } from "../../config/env.js";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { mediaUrl } from "../../integrations/media-storage.js";
import { findReadyImages } from "./fields.js";

/**
 * The admin's own photos in place of icons (style.ts, `photo`). A look stores only the photo's id;
 * the editors and the website get `{ id, src }`. A photo that no longer exists is left out, so the
 * icon of the design shows again.
 */
type Asset = Awaited<ReturnType<typeof findReadyImages>>[number];
type Look = { photo?: unknown };

/** Every look inside `value`: the entries of its `elements`, however deep. */
function looksIn(value: unknown, found: Look[] = []): Look[] {
  if (Array.isArray(value)) for (const item of value) looksIn(item, found);
  else if (value && typeof value === "object") {
    for (const [key, inner] of Object.entries(value)) {
      if (key === "elements" && inner && typeof inner === "object" && !Array.isArray(inner)) {
        found.push(...Object.values(inner).filter((look): look is Look => typeof look === "object" && look !== null));
      } else looksIn(inner, found);
    }
  }
  return found;
}

/** The ids of the photos used as icons in a page, section or `{ elements }`. */
export const iconPhotoIds = (value: unknown): string[] => looksIn(value).flatMap((look) => (typeof look.photo === "string" ? [look.photo] : []));

/** A copy of an answer with the photos' addresses filled in. */
export function fillIconPhotos<T>(answer: T, photos: Asset[], config: Config): T {
  if (iconPhotoIds(answer).length === 0) return answer;
  const byId = new Map(photos.map((photo) => [photo.id, photo]));
  const copy = structuredClone(answer);
  for (const look of looksIn(copy)) {
    if (look.photo === undefined) continue;
    const photo = byId.get(String(look.photo));
    if (photo) look.photo = { id: photo.id, src: mediaUrl(photo, config) };
    else delete look.photo;
  }
  return copy;
}

export const withIconPhotos = async <T>(prisma: PrismaClient, config: Config, answer: T): Promise<T> =>
  fillIconPhotos(answer, await findReadyImages(prisma, iconPhotoIds(answer)), config);
