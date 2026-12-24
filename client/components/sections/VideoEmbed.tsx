"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Play } from "lucide-react";
import { LogoMark } from "@/components/brand/Logo";
import { useTranslation } from "@/i18n/client";

/**
 * A YouTube or Vimeo video (a page's video section: a client's home tour, a site visit) behind a
 * poster in the brand's colors. The player, and everything it loads from YouTube or Vimeo, only
 * comes in when the visitor presses play, so a page with several videos stays light and nothing
 * reaches those services before the visitor asks. The address was checked by the caller
 * (isAllowedFrameSrc), so only the privacy-friendly player addresses ever get here.
 */
export function VideoEmbed({ src, caption, captionStyle }: { src: string; caption: string; captionStyle?: CSSProperties }) {
  const { t } = useTranslation("common");
  const [playing, setPlaying] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  // The poster button is gone once the player is in: keyboard focus moves into the player rather
  // than falling back to the top of the page.
  useEffect(() => {
    if (playing) frame.current?.focus();
  }, [playing]);
  const provider = src.includes("vimeo.com") ? "Vimeo" : "YouTube";
  const title = caption || t("video.play");
  // Autoplay once loaded: the visitor already pressed play on the poster.
  const playSrc = `${src}${src.includes("?") ? "&" : "?"}autoplay=1`;

  return (
    <figure>
      <div className="relative aspect-video overflow-hidden bg-[var(--brand-black)]">
        {playing ? (
          <iframe
            ref={frame}
            src={playSrc}
            title={title}
            referrerPolicy="strict-origin-when-cross-origin"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="absolute inset-0 size-full border-0"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={caption ? `${t("video.play")}: ${caption}` : t("video.play")}
            className="group absolute inset-0 flex flex-col items-start justify-between p-[clamp(1rem,3vw,2rem)] text-start text-white"
          >
            <LogoMark tone="gold" className="[--h:1.6rem] sm:[--h:2rem]" />
            <span className="flex w-full items-end justify-between gap-6">
              <span className="min-w-0">
                {caption && <span className="block max-w-[32ch] text-[clamp(1.05rem,0.9rem+0.8vw,1.5rem)] leading-snug text-balance"><span style={captionStyle}>{caption}</span></span>}
                <span className="t-meta mt-2 block text-white/60">{t("video.notice", { provider })}</span>
              </span>
              <span className="grid size-[clamp(3.5rem,8vw,5rem)] shrink-0 place-items-center border border-gold text-gold transition-colors duration-300 group-hover:bg-gold group-hover:text-[var(--brand-black)]">
                <Play aria-hidden strokeWidth={1.5} className="size-1/3 translate-x-[6%]" />
              </span>
            </span>
          </button>
        )}
      </div>
      {/* The poster already shows the caption; under the player it stays as the video's title. */}
      {caption && playing && <figcaption className="t-meta mt-3 text-muted"><span style={captionStyle}>{caption}</span></figcaption>}
    </figure>
  );
}
