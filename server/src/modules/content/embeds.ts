/**
 * Video and map addresses a page section may show in a frame. Only these sources are allowed, and the
 * frame address is always rebuilt here (never taken as typed), so a section can't frame another site.
 */

export type Video = { provider: "youtube" | "vimeo"; id: string };

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);
const VIMEO_HOSTS = new Set(["vimeo.com", "www.vimeo.com"]);
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{1,12}$/;

function httpsUrl(value: string): URL | null {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/** The video behind a YouTube or Vimeo link (watch, short, share, embed and player forms); null otherwise. */
export function parseVideoUrl(value: string): Video | null {
  const url = httpsUrl(value);
  if (!url) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | undefined;
  if (url.hostname === "youtu.be") id = parts[0];
  else if (YOUTUBE_HOSTS.has(url.hostname)) {
    if (parts[0] === "watch") id = url.searchParams.get("v") ?? undefined;
    else if (parts[0] === "shorts" || parts[0] === "embed") id = parts[1];
  } else {
    if (VIMEO_HOSTS.has(url.hostname)) id = parts.length === 1 ? parts[0] : undefined;
    else if (url.hostname === "player.vimeo.com" && parts[0] === "video") id = parts[1];
    return id && VIMEO_ID.test(id) ? { provider: "vimeo", id } : null;
  }
  return id && YOUTUBE_ID.test(id) ? { provider: "youtube", id } : null;
}

/** The player address: YouTube without cookies, Vimeo with "do not track". */
export function videoEmbedSrc(video: Video): string {
  return video.provider === "youtube" ? `https://www.youtube-nocookie.com/embed/${video.id}` : `https://player.vimeo.com/video/${video.id}?dnt=1`;
}

/** The frame address for an embed section: a Google Maps embed address, or a video's player; null otherwise. */
export function embedSrc(value: string): string | null {
  const url = httpsUrl(value);
  if (url && url.hostname === "www.google.com" && url.pathname.startsWith("/maps/embed")) return url.href;
  const video = parseVideoUrl(value);
  return video ? videoEmbedSrc(video) : null;
}
