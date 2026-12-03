// Uploaded photos live in a Cloudflare R2 bucket, at `<NEXT_PUBLIC_MEDIA_URL>/media/<id>.<ext>`
// (server/src/integrations/media-storage.ts). With Image Transformations switched on for that
// domain (server/docs/RUNBOOK.md), `<domain>/cdn-cgi/image/<options>/<path>` gives each screen a
// copy at the width it draws, as AVIF or WebP where the browser supports them.
// Unset = no resizing: uploaded photos load at their original size.

const MEDIA_URL = (process.env.NEXT_PUBLIC_MEDIA_URL ?? "").replace(/\/+$/, "");

/** True for an uploaded photo that Cloudflare can resize. */
export function isResizableMedia(src: string, base: string = MEDIA_URL): boolean {
  return base !== "" && src.startsWith(`${base}/`) && !src.startsWith(`${base}/cdn-cgi/`);
}

/** `<base>/media/a.jpg` → `<base>/cdn-cgi/image/width=640,quality=75,format=auto/media/a.jpg`. */
export function resizedMediaUrl(src: string, width: number, quality = 75, base: string = MEDIA_URL): string {
  if (!isResizableMedia(src, base)) return src;
  return `${base}/cdn-cgi/image/width=${width},quality=${quality},format=auto/${src.slice(base.length + 1)}`;
}

/** next/image loader for uploaded photos. */
export function mediaLoader({ src, width, quality }: { src: string; width: number; quality?: number }): string {
  return resizedMediaUrl(src, width, quality);
}
