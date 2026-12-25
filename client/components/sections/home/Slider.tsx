"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import { usePhotos } from "@/components/photo/PhotoViewer";
import { SiteImg, SiteText, UiText, useSiteBox } from "@/components/site-edit/SiteEdit";
import { ButtonLink } from "@/components/ui/Button";
import { useReducedMotion } from "@/hooks/useMediaQuery";
import { useIsRtl, useTranslation } from "@/i18n/client";
import { cx } from "@/lib/format";
import type { PublicSlide } from "@/lib/public-types";

const INTERVAL_MS = 6500;

const controlClass =
  "grid size-11 place-items-center rounded-full border border-gold/70 text-accent-fg transition-colors hover:border-gold hover:bg-gold hover:text-[#1c1a16]";

/**
 * Homepage slider (admin → Slider), without a library: a CSS scroll-snap track (swipe and
 * trackpad work natively), previous/next, dots and a pause button. Auto-advances only while the
 * visitor isn't hovering or focused inside it, the tab is visible, the pause button isn't pressed
 * and reduced motion isn't requested. Every slide has the same fixed aspect ratio (no layout
 * shift). Slide headings are h3 under the section's h2; the page's h1 stays in the hero.
 */
export function Slider({ slides, priority = false }: { slides: PublicSlide[]; priority?: boolean }) {
  const { t } = useTranslation("home");
  const box = useSiteBox();
  // Slides load one after another: their photos' addresses work before that.
  usePhotos(slides.map((s) => ({ src: s.image.src, label: s.image.alt || s.heading })));
  const track = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const reduced = useReducedMotion();
  // Right to left, the track scrolls the other way: scrollLeft runs from 0 down to minus its width.
  const ahead: 1 | -1 = useIsRtl() ? -1 : 1;
  const count = slides.length;
  // Slides shown so far. A slide's photo loads once it or the slide before it has been shown, so the
  // next one is ready to slide in and the rest wait (browsers fetch every "lazy" slide in the row).
  const [seen, setSeen] = useState<ReadonlySet<number>>(() => new Set([0]));
  if (!seen.has(index)) setSeen(new Set(seen).add(index));

  const go = useCallback(
    (next: number) => {
      const el = track.current;
      if (!el || !count) return;
      const target = (next + count) % count;
      el.scrollTo({ left: ahead * target * el.clientWidth, behavior: reduced ? "auto" : "smooth" });
      setIndex(target);
    },
    [ahead, count, reduced],
  );

  // The visible slide follows the scroll position (swipes, trackpads, keyboard scrolling).
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (el.clientWidth) setIndex(Math.min(count - 1, Math.max(0, Math.round(Math.abs(el.scrollLeft) / el.clientWidth))));
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("scroll", onScroll);
    };
  }, [count]);

  const autoplay = count > 1 && !reduced && !paused && !hovered && !focused;
  useEffect(() => {
    if (!autoplay) return;
    const id = window.setInterval(() => {
      if (!document.hidden) go(index + 1);
    }, INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [autoplay, go, index]);

  if (!count) return null;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(index - ahead);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      go(index + ahead);
    }
  };

  return (
    <section
      className="pt-[clamp(3.5rem,7vw,5.5rem)] pb-[clamp(2rem,4vw,3rem)]"
      aria-roledescription={t("slider.carousel")}
      aria-labelledby="slider-title"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
      onKeyDown={onKeyDown}
    >
      <div className="shell max-w-[77.5rem]">
        <h2 id="slider-title" className="t-eyebrow mb-5 flex items-center gap-4 text-ink-soft">
          <span aria-hidden className="h-px w-10 bg-gold" />
          <UiText id="home:slider.title" />
        </h2>
        <ul
          ref={track}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-[12px] shadow-[0_8px_28px_rgb(0_0_0/0.28)]"
          aria-live={autoplay ? "off" : "polite"}
        >
          {slides.map((s, i) => (
            <li
              key={s.id}
              className="relative aspect-[4/5] w-full shrink-0 snap-start overflow-hidden sm:aspect-[16/9] lg:aspect-[21/9]"
              aria-roledescription={t("slider.slide")}
              aria-label={t("slider.position", { n: i + 1, total: count })}
              inert={i !== index}
            >
              {seen.has(i) || seen.has(i - 1) ? (
                <SiteImg
                  k={`slide.${s.id}.image`}
                  src={s.image.src}
                  alt={s.image.alt}
                  sizes="(min-width: 1440px) 1360px, 100vw"
                  preload={priority && i === 0}
                  quality={80}
                />
              ) : (
                <div aria-hidden className="absolute inset-0 bg-paper-2" />
              )}
              <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
              {/* A second, sideways scrim behind the caption so it stays legible over bright, busy photos. */}
              <div aria-hidden className="absolute inset-0 bg-gradient-to-r rtl:bg-gradient-to-l from-black/45 via-black/10 to-transparent max-sm:hidden" />
              <div className="absolute inset-x-0 bottom-0 p-[clamp(1.25rem,4vw,3rem)] text-white">
                <h3 className="max-w-[22ch] font-display text-[clamp(1.6rem,1.1rem+2.2vw,3rem)] leading-[1.1] tracking-[-0.02em] text-balance">
                  <SiteText k={`slide.${s.id}.heading`}>{s.heading}</SiteText>
                </h3>
                {s.text && <p className="mt-3 max-w-xl text-[0.98rem] leading-relaxed text-white/85 max-sm:line-clamp-3"><SiteText k={`slide.${s.id}.text`} multiline>{s.text}</SiteText></p>}
                {s.cta && (
                  <ButtonLink href={s.cta.href} variant="light" className="mt-6" {...box(`slide.${s.id}.button`)}>
                    <SiteText k={`slide.${s.id}.ctaLabel`}>{s.cta.label}</SiteText>
                  </ButtonLink>
                )}
              </div>
            </li>
          ))}
        </ul>

        {count > 1 && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <p dir="ltr" className="t-meta tabular-nums text-muted" aria-hidden>
                {index + 1} / {count}
              </p>
              <ol className="flex items-center gap-1">
                {slides.map((s, i) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => go(i)}
                      aria-label={t("slider.goTo", { n: i + 1, total: count })}
                      aria-current={i === index ? "true" : undefined}
                      className="grid size-7 place-items-center"
                    >
                      <span className={cx("h-[0.4375rem] rounded-full transition-all", i === index ? "w-5 bg-gold" : "w-[0.4375rem] bg-ink/30")} />
                    </button>
                  </li>
                ))}
              </ol>
            </div>
            <div className="flex gap-2">
              {!reduced && (
                <button type="button" className={controlClass} onClick={() => setPaused((p) => !p)} aria-label={paused ? t("slider.play") : t("slider.pause")}>
                  {paused ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
                </button>
              )}
              <button type="button" className={controlClass} onClick={() => go(index - 1)} aria-label={t("slider.previous")}>
                <ArrowLeft aria-hidden className="size-4.5 rtl:-scale-x-100" />
              </button>
              <button type="button" className={controlClass} onClick={() => go(index + 1)} aria-label={t("slider.next")}>
                <ArrowRight aria-hidden className="size-4.5 rtl:-scale-x-100" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
