import Image from "next/image";
import { MediaImage } from "@/components/ui/MediaImage";
import { IMAGES } from "@/data/images";
import { isResizableMedia } from "@/lib/media-image";
import { cx } from "@/lib/format";

const TONES = new Map<string, string>(Object.values(IMAGES).map((m) => [m.src, m.tone]));

export type ImgProps = {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
  imgClassName?: string;
  /** Preload as the page's LCP image. Use for at most one above-the-fold image per page. */
  preload?: boolean;
  quality?: 70 | 80;
  /** Skip the tone placeholder (e.g. letterboxed lightbox images). */
  noTone?: boolean;
  /** The live editor's marks, by which the photo can be chosen and changed. */
  marks?: Record<string, string>;
};

/**
 * Fills its (positioned) parent. Local assets go through next/image for responsive
 * AVIF/WebP variants; uploaded photos in R2 get the same from Cloudflare's own resizing
 * (lib/media-image.ts); other absolute addresses (photos the API stores during development, or R2
 * photos while resizing is off) render as a plain, lazy <img>.
 * The dominant tone is painted underneath so nothing pops while loading.
 */
export function Img({ src, alt, sizes, className, imgClassName, preload, quality = 70, noTone, marks }: ImgProps) {
  const tone = TONES.get(src) ?? "var(--paper-2)";
  const local = src.startsWith("/");
  return (
    <div {...marks} className={cx("absolute inset-0 overflow-hidden", className)} style={noTone ? undefined : { backgroundColor: tone }}>
      {isResizableMedia(src) ? (
        <MediaImage
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          quality={quality}
          preload={preload}
          className={cx("object-cover", imgClassName)}
        />
      ) : local ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          quality={quality}
          preload={preload}
          className={cx("object-cover", imgClassName)}
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- uploaded media served by the API/CDN, already sized
        <img
          src={src}
          alt={alt}
          loading={preload ? "eager" : "lazy"}
          fetchPriority={preload ? "high" : undefined}
          decoding="async"
          className={cx("absolute inset-0 size-full object-cover", imgClassName)}
        />
      )}
    </div>
  );
}
