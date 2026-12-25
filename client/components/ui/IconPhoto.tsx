import Image from "next/image";
import type { CSSProperties } from "react";
import { MediaImage } from "@/components/ui/MediaImage";
import { isResizableMedia } from "@/lib/media-image";

/** The admin's own photo in place of an icon: whole, in the space the icon takes. */
export function IconPhoto({ src, className, style, ...marks }: { src: string; className?: string; style?: CSSProperties } & Record<`data-${string}`, string>) {
  // Icons are at most about 50px, or three times that when made larger. Empty alt: only a decoration.
  const props = { ...marks, "data-no-zoom": "", src, alt: "", width: 128, height: 128, className, style: { ...style, objectFit: "contain" as const } };
  if (isResizableMedia(src)) return <MediaImage {...props} />;
  if (src.startsWith("/")) return <Image {...props} alt="" />;
  // eslint-disable-next-line @next/next/no-img-element -- uploaded media served by the API/CDN, already sized
  return <img {...props} alt="" loading="lazy" decoding="async" />;
}
