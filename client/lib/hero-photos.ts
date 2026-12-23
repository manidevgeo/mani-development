// The website's own photos behind the home page opening. The API names them by key
// (server/src/modules/pages/blocks.ts, HERO_PHOTO_KEYS); a key added there belongs here too.
import type { ApiImage } from "./api";

export const HERO_BUILT_IN = {
  "mockup-villa": "/images/mockup-villa.jpg",
  "mockup-pool": "/images/mockup-pool.jpg",
  "mockup-terrace": "/images/mockup-terrace.jpg",
} as const;

export type HeroPhotoKey = keyof typeof HERO_BUILT_IN;
export const HERO_BUILT_IN_KEYS = Object.keys(HERO_BUILT_IN) as HeroPhotoKey[];

/** The big gold line above the title until an admin writes another (the API has the same, HERO_TAGLINE). */
export const HERO_TAGLINE = "BUILT TO LAST";

/** How many photos the opening can crossfade (the server allows the same). */
export const HERO_PHOTOS_MAX = 10;

const PREFIX = "builtin:";

export const isHeroKey = (key: unknown): key is HeroPhotoKey => typeof key === "string" && Object.hasOwn(HERO_BUILT_IN, key);

/**
 * A built-in photo in the editor's photo list, shaped like an uploaded one so the list treats both
 * alike; its id names the key (`builtin:mockup-villa`), never a real photo.
 */
export function builtInHeroImage(key: HeroPhotoKey, alt = ""): ApiImage {
  return { id: `${PREFIX}${key}`, src: HERO_BUILT_IN[key], width: 2000, height: 1333, alt };
}

/** The key of a built-in photo in the editor's list; null for an uploaded photo. */
export function heroKeyOf(image: Pick<ApiImage, "id">): HeroPhotoKey | null {
  const key = image.id.startsWith(PREFIX) ? image.id.slice(PREFIX.length) : null;
  return isHeroKey(key) ? key : null;
}

/** A photo as the website gets it: uploaded (with its address) or built-in (by key). Unknown ones give null. */
export function heroPhotoSrc(photo: { src?: string; imageKey?: string } | null | undefined): string | null {
  if (!photo) return null;
  if (typeof photo.src === "string" && photo.src) return photo.src;
  return isHeroKey(photo.imageKey) ? HERO_BUILT_IN[photo.imageKey] : null;
}
