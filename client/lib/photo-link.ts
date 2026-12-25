// The address of an open photo: "/about?photo=villa-in-vake". Pure, so `npm test` can load it.
import { georgianToLatin } from "./format.ts";

export const PHOTO_PARAM = "photo";

/** A photo's name in the address: Georgian in Latin letters (as page addresses are), other alphabets as they are. */
export function photoSlug(name: string): string {
  return georgianToLatin(name.toLowerCase())
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .slice(0, 80)
    .replace(/^-+|-+$/g, "");
}

/** What a file's name says of the photo ("villa-in-vake_2.jpg" → "villa in vake 2"); "" for a camera's or a computer's ("IMG_2041", an id). */
export function nameOfFile(file: string): string {
  const name = file.replace(/^.*[\\/]/, "").replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[\s_\-.]+/g, " ").trim();
  // An id: one long run of hex digits. Else what is left without a device's own words and numbers has to be a word.
  if (/^[0-9a-f ]{16,}$/i.test(name)) return "";
  const own = name.replace(/\b(img|dsc[nf]?|dji|pxl|mvi|image|photo|picture|screen ?shot|whatsapp|viber|signal|received|untitled|unnamed|copy|edited)(?!\p{L})|\d+/giu, "");
  if (!/\p{L}{3}/u.test(own)) return "";
  return name;
}

/** The photo's own file behind a copy made for a small screen (next/image, or Cloudflare's resizing). */
export function originalSrc(src: string): string {
  const next = /\/_next\/image\?(?:.*&)?url=([^&]+)/.exec(src);
  if (next) return decodeURIComponent(next[1]!);
  return src.replace(/\/cdn-cgi\/image\/[^/]+\//, "/");
}

export type Photo = { src: string; /** Said under the open photo and read out. */ label: string };
export type NamedPhoto = Photo & { name: string };

/** Each photo once, with its name in the address; the second photo of one name gets "-2". */
export function namePhotos(photos: Photo[]): NamedPhoto[] {
  const known = new Map<string, NamedPhoto>();
  const taken = new Set<string>();
  for (const photo of photos) {
    if (known.has(photo.src)) continue;
    const base = photoSlug(photo.label) || "photo";
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base}-${n}`;
    taken.add(name);
    known.set(photo.src, { ...photo, name });
  }
  return [...known.values()];
}

/** The page's address with a photo open, or without one; the rest of it stays. */
export function photoHref(href: string, name: string | null): string {
  const url = new URL(href);
  if (name) url.searchParams.set(PHOTO_PARAM, name);
  else url.searchParams.delete(PHOTO_PARAM);
  return `${url.pathname}${url.search}${url.hash}`;
}
