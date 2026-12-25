"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { SectionHead } from "@/components/sections/SectionHead";
import { SectionText, SiteFill, SiteText, useSiteBox } from "@/components/site-edit/SiteEdit";
import { useTranslation } from "@/i18n/client";
import { cx } from "@/lib/format";
import type { PublicTestimonial } from "@/lib/public-types";
import type { ElementStyles } from "@/lib/style";

const controlClass =
  "grid size-11 place-items-center rounded-full border border-gold/60 text-accent-fg transition-colors hover:border-gold hover:bg-gold hover:text-[#1c1a16]";

/**
 * Published testimonials (read on the server, see the homepage), one at a time, in a dark glass card
 * (redesign 2026-12): the quote, who said it, then dots and arrows under it. Nothing moves on its own.
 * `eyebrow`: the label from the database; without it, the built-in text.
 */
export function Testimonials({ items, eyebrow, elements }: { items: PublicTestimonial[]; eyebrow?: string; elements?: ElementStyles }) {
  const { t: tr } = useTranslation("home");
  const box = useSiteBox();
  const [index, setIndex] = useState(0);
  if (!items.length) return null;
  const i = index % items.length;
  const t = items[i];
  const go = (dir: 1 | -1) => setIndex((v) => (v + dir + items.length) % items.length);

  return (
    <section className="py-[clamp(3.5rem,6vw,4.5rem)]" aria-labelledby="testimonials-title" aria-roledescription={tr("testimonials.carousel")}>
      <div className="shell max-w-[77.5rem]">
        <SectionHead
          titleId="testimonials-title"
          title={
            <SectionText path="eyebrow" elements={elements} opts={{ label: "Title", placeholder: tr("testimonials.eyebrow"), solid: true, maxLength: 80 }}>
              {eyebrow || tr("testimonials.eyebrow")}
            </SectionText>
          }
        />
        <div {...box("box.testimonials")} className="glass relative px-[clamp(1.5rem,4vw,3.5rem)] py-[clamp(1.75rem,4vw,3rem)]">
          <SiteFill k="box.testimonials">
          <span aria-hidden className="absolute top-3 end-6 font-[Georgia,serif] text-[5rem] leading-none text-gold/35 select-none">
            ”
          </span>
          {/* Keyed so each new quote replays the CSS entrance. */}
          <figure key={t.id} className="rise-in min-h-44" aria-roledescription={tr("testimonials.slide")}>
            <blockquote className="max-w-[52rem] text-[clamp(1.15rem,0.95rem+0.9vw,1.6rem)] leading-[1.5] text-pretty [&:lang(ka)]:text-[clamp(1.05rem,0.92rem+0.7vw,1.4rem)] [&:lang(ka)]:leading-[1.6]">
              <span aria-hidden className="text-gold">{tr("testimonials.openQuote")}</span>
              <SiteText k={`testimonial.${t.id}.quote`} multiline>{t.quote}</SiteText>
              <span aria-hidden className="text-gold">{tr("testimonials.closeQuote")}</span>
            </blockquote>
            <figcaption className="mt-7 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="font-semibold"><SiteText k={`testimonial.${t.id}.author`}>{t.author}</SiteText></span>
              {t.role && <span className="text-[0.85rem] text-muted"><SiteText k={`testimonial.${t.id}.role`}>{t.role}</SiteText></span>}
              {t.project?.title && <span className="text-[0.85rem] text-muted">{t.project.title}</span>}
            </figcaption>
          </figure>

          {items.length > 1 && (
            <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
              {/* The design's dots: one per quote, gold for the one shown. */}
              <ol className="flex items-center gap-0.5">
                {items.map((item, n) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setIndex(n)}
                      aria-label={`${n + 1} / ${items.length}`}
                      aria-current={n === i ? "true" : undefined}
                      className="grid size-7 place-items-center"
                    >
                      <span className={cx("size-[0.4375rem] rounded-full transition-colors", n === i ? "bg-gold" : "bg-[#c9c3b6]/60")} />
                    </button>
                  </li>
                ))}
              </ol>
              <div className="flex gap-2">
                <button type="button" onClick={() => go(-1)} className={controlClass} aria-label={tr("testimonials.previous")}>
                  <ArrowLeft aria-hidden className="size-4.5 rtl:-scale-x-100" />
                </button>
                <button type="button" onClick={() => go(1)} className={controlClass} aria-label={tr("testimonials.next")}>
                  <ArrowRight aria-hidden className="size-4.5 rtl:-scale-x-100" />
                </button>
              </div>
              <p className="sr-only" aria-live="polite">
                {i + 1} / {items.length}
              </p>
            </div>
          )}
          </SiteFill>
        </div>
      </div>
    </section>
  );
}
