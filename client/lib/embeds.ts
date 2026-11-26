// Frames a page section may show (video and map sections). The API builds these addresses itself;
// they are checked again here before any iframe gets one. No imports, so `npm test` can load it.

const ALLOWED = [
  /^https:\/\/www\.youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{11}$/,
  /^https:\/\/player\.vimeo\.com\/video\/\d{1,12}\?dnt=1$/,
  /^https:\/\/www\.google\.com\/maps\/embed(\?|\/|$)/,
];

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
