// Frames a page section may show (video and map sections). The API builds these addresses itself;
// they are checked again here before any iframe gets one. No imports, so `npm test` can load it.

const ALLOWED = [
  /^https:\/\/www\.youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{11}$/,
  /^https:\/\/player\.vimeo\.com\/video\/\d{1,12}\?dnt=1$/,
  /^https:\/\/www\.google\.com\/maps\/embed(\?|\/|$)/,
];

export type Video = { provider: "youtube" | "vimeo"; id: string };

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);
const VIMEO_HOSTS = new Set(["vimeo.com", "www.vimeo.com"]);

/**
 * The video behind a YouTube or Vimeo link, or null. The same rules as the API
 * (server/src/modules/content/embeds.ts), so the form can say what's wrong before saving.
 */
export function parseVideoUrl(value: string): Video | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | undefined;
  if (url.hostname === "youtu.be") id = parts[0];
  else if (YOUTUBE_HOSTS.has(url.hostname)) {
    if (parts[0] === "watch") id = url.searchParams.get("v") ?? undefined;
    else if (parts[0] === "shorts" || parts[0] === "embed") id = parts[1];
  } else {
    if (VIMEO_HOSTS.has(url.hostname)) id = parts.length === 1 ? parts[0] : undefined;
    else if (url.hostname === "player.vimeo.com" && parts[0] === "video") id = parts[1];
    return id && /^\d{1,12}$/.test(id) ? { provider: "vimeo", id } : null;
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? { provider: "youtube", id } : null;
}

export function isAllowedFrameSrc(src: string): boolean {
  return ALLOWED.some((pattern) => pattern.test(src));
}

/**
 * What to keep from what the admin pasted: Google Maps' "Embed a map" gives a whole <iframe …> tag,
 * of which only the src address is wanted. Anything else comes back trimmed.
 */
export function extractIframeSrc(input: string): string {
  const match = /<iframe\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i.exec(input);
  if (!match) return input.trim();
  return match[1]!.replace(/&amp;/g, "&").trim();
}
