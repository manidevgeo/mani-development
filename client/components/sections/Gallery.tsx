"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Expand } from "lucide-react";
import { usePhotoViewer, usePhotos } from "@/components/photo/PhotoViewer";
import { Img } from "@/components/ui/Img";
import { useIsRtl, useTranslation } from "@/i18n/client";
import { cx } from "@/lib/format";

/**
 * One large photo with previous/next arrows (swipe on touch) and a thumbnail strip below.
 * Clicking the large photo opens the website's full-screen view, which steps through the same photos.
 */
export function Gallery({ images, title }: { images: { src: string; alt: string }[]; title: string }) {
  const { t } = useTranslation("projects");
  // Right to left, the next photo is the one to the left.
  const ahead: 1 | -1 = useIsRtl() ? -1 : 1;
  const [active, setActive] = useState(0);
  const viewer = usePhotoViewer();
  const photos = images.map((image, i) => ({ src: image.src, label: image.alt.trim() || t("gallery.imageAlt", { title, n: i + 1 }) }));
  usePhotos(photos);
  const strip = useRef<HTMLUListElement>(null);
  const swipe = useRef<{ x: number; moved: boolean } | null>(null);
  const total = images.length;
  const many = total > 1;

  const step = useCallback((dir: number) => setActive((i) => (i + dir + total) % total), [total]);
  // Keep the active thumbnail in view inside the strip, without scrolling the page.
  useEffect(() => {
    const list = strip.current;
    const thumb = list?.children[active] as HTMLElement | undefined;
    if (!list || !thumb) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollTo({ left: thumb.offsetLeft - (list.clientWidth - thumb.clientWidth) / 2, behavior: reduce ? "auto" : "smooth" });
  }, [active]);

  if (!total) return null;
  const current = Math.min(active, total - 1);
  const { src, label } = photos[current]!;

  return (
    <>
      <div
        role="region"
        aria-roledescription="carousel"
        aria-label={t("gallery.slider", { title })}
        onKeyDown={(e) => {
          if (!many) return;
          if (e.key === "ArrowRight") step(ahead);
          if (e.key === "ArrowLeft") step(-ahead);
        }}
      >
        <div
          className="relative aspect-[4/3] touch-pan-y overflow-hidden bg-paper-2 sm:aspect-[16/10]"
          onPointerDown={(e) => {
            if (many && e.pointerType !== "mouse") swipe.current = { x: e.clientX, moved: false };
          }}
          onPointerUp={(e) => {
            const s = swipe.current;
            if (!s) return;
            const dx = e.clientX - s.x;
            if (Math.abs(dx) > 40) {
              s.moved = true;
              step(dx < 0 ? ahead : -ahead);
            }
          }}
          onPointerCancel={() => (swipe.current = null)}
        >
          <button
            type="button"
            className="group absolute inset-0 cursor-zoom-in"
            onClick={() => {
              // A swipe ends in a click on some browsers; it should only change the photo.
              if (swipe.current?.moved) {
                swipe.current = null;
                return;
              }
              swipe.current = null;
              viewer.open(src, photos);
            }}
            aria-label={t("gallery.open", { n: current + 1, total })}
          >
            <Img
              key={src}
              src={src}
              alt={label}
              sizes="(min-width: 1280px) 1200px, 100vw"
              quality={80}
              imgClassName="zoom-media group-hover:scale-[1.02]"
            />
            <span className="absolute top-3 end-3 grid size-10 place-items-center bg-card/90 text-ink opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              <Expand aria-hidden className="size-4" />
            </span>
          </button>

          {many && (
            <>
              <SlideButton side="left" label={t("gallery.previous")} onClick={() => step(-1)} />
              <SlideButton side="right" label={t("gallery.next")} onClick={() => step(1)} />
              <p aria-live="polite" className="pointer-events-none absolute bottom-3 start-3 bg-card/90 px-3 py-1 text-[0.82rem] tabular-nums text-ink">
                <span dir="ltr">
                  {current + 1} / {total}
                </span>
              </p>
            </>
          )}
        </div>

        {many && (
          <ul ref={strip} className="relative mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
            {photos.map(({ src: img }, i) => (
              <li key={`${img}-${i}`} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setActive(i)}
                  aria-current={i === current ? "true" : undefined}
                  aria-label={t("gallery.show", { n: i + 1, total })}
                  className={cx(
                    "relative block aspect-[4/3] w-20 overflow-hidden outline-offset-2 transition-opacity sm:w-28",
                    i === current ? "opacity-100 ring-2 ring-ink ring-offset-2 ring-offset-paper" : "opacity-60 hover:opacity-100",
                  )}
                >
                  <Img src={img} alt="" sizes="112px" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function SlideButton({ side, label, onClick }: { side: "left" | "right"; label: string; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cx(
        "absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center bg-card/90 text-ink transition-colors hover:bg-card",
        side === "left" ? "start-3" : "end-3",
      )}
    >
      <Icon aria-hidden className="size-5 rtl:-scale-x-100" />
    </button>
  );
}
