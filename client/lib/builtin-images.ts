// The website's own photos (data/images.ts), which built-in page sections name by key until the
// admin uploads a replacement. `.ts` sibling import only, so `npm test` can load it.
import { IMAGES } from "../data/images.ts";

export type BuiltInImage = { src: string; width: number; height: number };

const KEY = /^[a-z0-9-]{1,60}$/;

/** The photo for a key, or null for an unknown or malformed one. */
export function builtInImage(key: string | null | undefined): BuiltInImage | null {
  if (!key || !KEY.test(key) || !Object.hasOwn(IMAGES, key)) return null;
  const { src, width, height } = IMAGES[key as keyof typeof IMAGES];
  return { src, width, height };
}
