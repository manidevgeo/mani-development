import type { Config } from "../../config/env.js";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { mediaUrl } from "../../integrations/media-storage.js";
import { pick, type Locale } from "../media/media.serialize.js";
import { findReadyImages } from "./fields.js";

/**
 * The admin's own photos in looks (style.ts): in place of an icon (`photo`) and added to a container
 * (`images`). A look stores only a photo's id; the editors and the website get its address too, and
 * an added one's natural size and description. A photo that no longer exists is left out, so the
 * icon of the design shows again.
 */
type Asset = Awaited<ReturnType<typeof findReadyImages>>[number];
type Look = { photo?: unknown; images?: unknown };

/** The photos added to a container, read defensively (a stored version may be old). */
const addedTo = (look: Look) => (Array.isArray(look.images) ? look.images : []).filter((image): image is { id: string } => typeof image?.id === "string");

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

/** The ids of the photos in the looks of a page, section or `{ elements }`. */
export const iconPhotoIds = (value: unknown): string[] =>
  looksIn(value).flatMap((look) => [...(typeof look.photo === "string" ? [look.photo] : []), ...addedTo(look).map((image) => image.id)]);

/** A copy of an answer with the photos' addresses filled in. */
export function fillIconPhotos<T>(answer: T, photos: Asset[], config: Config, locale: Locale = "ka"): T {
  if (iconPhotoIds(answer).length === 0) return answer;
  const byId = new Map(photos.map((photo) => [photo.id, photo]));
  const copy = structuredClone(answer);
  for (const look of looksIn(copy)) {
    if (look.images !== undefined) {
      const images = addedTo(look).flatMap((image) => {
        const photo = byId.get(image.id);
        return photo ? [{ ...image, src: mediaUrl(photo, config), w: photo.width, h: photo.height, alt: pick(photo.altKa, photo.altEn, photo.altRu, locale) }] : [];
      });
      if (images.length) look.images = images;
      else delete look.images;
    }
    if (look.photo === undefined) continue;
    const photo = byId.get(String(look.photo));
    if (photo) look.photo = { id: photo.id, src: mediaUrl(photo, config) };
    else delete look.photo;
  }
  return copy;
}

export const withIconPhotos = async <T>(prisma: PrismaClient, config: Config, answer: T, locale?: Locale): Promise<T> =>
  fillIconPhotos(answer, await findReadyImages(prisma, iconPhotoIds(answer)), config, locale);
