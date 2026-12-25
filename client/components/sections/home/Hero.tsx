"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { preload } from "react-dom";
import { Pause, Play } from "lucide-react";
import { Trans } from "react-i18next";
import type { TextEditing } from "@/components/live-edit/TextEditing";
import { usePhotos } from "@/components/photo/PhotoViewer";
import { sectionTexts } from "@/components/sections/texts";
import { ButtonArrow } from "@/components/site-edit/SiteEdit";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { useReducedMotion } from "@/hooks/useMediaQuery";
import { useTranslation } from "@/i18n/client";
import { cx } from "@/lib/format";
import { nameOfFile } from "@/lib/photo-link";
import { boxProps, type ElementStyles } from "@/lib/style";
import { HERO_BUILT_IN, HERO_TAGLINE } from "@/lib/hero-photos";

/** The hero's editable texts (Home's hero section in the database). */
export type HeroContent = {
  /** The big gold line; empty = no line. */
  tagline: string;
  title: string;
  lead: string;
  primary: { label: string; href: string } | null;
  secondary: { label: string; href: string } | null;
  facts: { label: string; value: string }[];
  /** The photos chosen in the admin (Pages › Home › Home opening); none = the built-in ones. */
  photos?: { src: string; alt?: string }[];
};

/**
 * The photographs behind the hero when the admin has chosen none: the design's three, drawn as the
 * design draws them (full height, anchored right, under a shade from the left). The first is the one
 * that stays for reduced motion.
 */
const BUILT_IN_SLIDES = Object.values(HERO_BUILT_IN);
const INTERVAL_MS = 5500;

/** The stage and the shade over the photo in the section's own background color; none = the dark stage. */
const stageColors = (hex: string | null | undefined) =>
  hex ? ({ "--stage": hex, "--stage-93": `${hex}ee`, "--stage-60": `${hex}99`, "--stage-0": `${hex}00` } as CSSProperties) : undefined;

/** The other photos start loading this long after the page is ready, so they never compete with it. */
const PRELOAD_DELAY_MS = 2500;

/**
 * Each photo's inner edge (the left one; the right one in right-to-left languages, --to-end in
 * globals.css) fades into the dark stage over its first 40% (at most 30rem), whatever its width.
 */
const FEATHER = "linear-gradient(var(--to-end), transparent 0%, rgba(0,0,0,0.35) 15%, #000 min(40%, 30rem))";
const SLIDE_FEATHER: CSSProperties = { maskImage: FEATHER, WebkitMaskImage: FEATHER };

/**
 * Homepage opening (the design's hero, `#home`): a dark stage with a photograph anchored to the right
 * under a left-to-right shade, the big gold line (the brand's tagline until an admin changes it), the slogan (the page's h1), a gold rule, the
 * short intro and the button (by default it opens the request form, see RequestDialog). The photos
 * crossfade every 5.5 s; their numbers sit at the bottom left with a small pause button, and they stay
 * still for reduced motion. Key facts, when the admin adds some, stand at the bottom right on wide
 * screens. The photos are decorative, so they carry no alt.
 *
 * A client component so its text always follows the active language (it reads the same translation
 * provider as the header when the language is switched in place).
 * `content`: the texts from the database; without it, the built-in texts.
 * `elements`: the look of single texts and buttons; `stage`: the section's background color.
 * `ed`: in the live editor, the texts are edited in place (the buttons are drawn without their links).
 */
export function Hero({ content, elements, stage, ed }: { content?: HeroContent; elements?: ElementStyles; stage?: string | null; ed?: TextEditing } = {}) {
  const x = sectionTexts(elements, ed);
  const { t } = useTranslation("home");
  const { t: tc } = useTranslation("company");
  const facts = content ? content.facts : tc("heroFacts", { returnObjects: true });
  const slides: { src: string; alt?: string }[] = content?.photos?.length ? content.photos : BUILT_IN_SLIDES.map((src) => ({ src }));
  // The photos follow one another; each one's address works from the start.
  usePhotos(slides.map((p) => ({ src: p.src, label: p.alt || nameOfFile(p.src) || content?.title || HERO_TAGLINE })));
  const lead = content ? content.lead : t("hero.lead");
  const primary = content ? content.primary : { label: t("hero.primaryCta"), href: "/contact" };
  const secondary = content ? content.secondary : null;
  const tagline = content ? content.tagline : HERO_TAGLINE;
  // The brand's own line is English in every language.
  const taglineLang = tagline === HERO_TAGLINE ? "en" : undefined;
  // Often the title says the same in other capitals: then it is read out once.
  const taglineRepeats = !!content && tagline.trim().toLowerCase() === content.title.trim().toLowerCase();
  const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;
  const arrow = <ButtonArrow />;

  return (
    <section
      aria-labelledby="hero-title"
      className="on-dark relative isolate flex min-h-[min(100svh,45rem)] flex-col overflow-hidden bg-[var(--stage,#14130f)] text-white"
      {...boxProps(ed ? ed.look("section") : elements?.section, stageColors(stage), "opening")}
    >
      <HeroPhotos still={!!ed} marks={(i) => x.photo(`images.${i}`)} slides={slides.map((p) => p.src)}>
        {(stages) => (
          <>
            {x.fill("section", <div className="flex flex-1 items-center px-[5vw] pt-[calc(var(--header-h)+env(safe-area-inset-top)+2rem)] pb-[5.625rem]">
              <div className="max-w-[35rem]">
                {(tagline || ed) && (
                  <p lang={ed ? undefined : taglineLang} aria-hidden={(!ed && taglineRepeats) || undefined} className="rise-in text-gold-gradient font-[Arial,var(--font-arimo),var(--font-ka-sans),sans-serif] text-[clamp(2.5rem,7vw,4.75rem)] leading-[1.05] font-light tracking-[0.01em]">
                    {x.text("tagline", tagline, { label: "Big gold line", placeholder: "Big gold line (optional)", maxLength: 60 })}
                  </p>
                )}
                <h1
                  id="hero-title"
                  className="rise-in mt-1.5 font-sans text-[clamp(1.25rem,3vw,1.875rem)] leading-[1.15] font-normal text-balance text-white"
                  style={delay(60)}
                >
                  {x.text("title", content ? content.title : <Trans t={t} i18nKey="hero.title" components={{ em: <span /> }} />, { label: "Title", maxLength: 200 })}
                </h1>
                <hr className="rule-gold rise-in mt-[1.125rem] w-[min(22.5rem,70%)]" style={delay(100)} />
                {(lead || ed) && (
                  <p className="rise-in mt-[1.125rem] max-w-[21.25rem] text-[1.0625rem] leading-[1.55] text-white" style={delay(140)}>
                    {x.text("lead", lead, { label: "Short intro", placeholder: "Short intro (optional)", maxLength: 400, multiline: true })}
                  </p>
                )}
                {(primary || secondary || ed) && (
                  <div className="rise-in mt-7 flex flex-wrap gap-3" style={delay(200)}>
                    {ed ? (
                      <>
                        <span {...x.box("primary", { label: "Main button", kind: "button" })} className={buttonClass("accent", "lg")}>
                          {ed.text("primary.label", { label: "Main button label", placeholder: "Main button label (optional)", maxLength: 40, className: "select-text" })}
                          {arrow}
                        </span>
                        <span {...x.box("secondary", { label: "Second button", kind: "button" })} className={buttonClass("onPhoto", "lg")}>
                          {ed.text("secondary.label", { label: "Second button label", placeholder: "Second button label (optional)", maxLength: 40, className: "select-text" })}
                        </span>
                      </>
                    ) : (
                      <>
                        {primary && (
                          <ButtonLink href={primary.href} size="lg" variant="accent" className="gap-3.5" {...x.box("primary", { label: "Main button", kind: "button" })}>
                            {x.text("primary.label", primary.label, { label: "Main button label" })}
                            {arrow}
                          </ButtonLink>
                        )}
                        {secondary && (
                          <ButtonLink href={secondary.href} size="lg" variant="onPhoto" {...x.box("secondary", { label: "Second button", kind: "button" })}>
                            {x.text("secondary.label", secondary.label, { label: "Second button label" })}
                          </ButtonLink>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>, { section: true })}

            {/* The photo numbers on the left; the key facts on the right (wide screens). */}
            <div className="absolute inset-x-0 bottom-0 z-[2] flex items-end justify-between gap-8 px-[5vw] pb-[max(1.75rem,env(safe-area-inset-bottom))]">
              {stages ?? <span />}
              {facts.length > 0 && (
                <dl className={cx("hidden gap-x-8 lg:flex", ed && "flex")}>
                  {facts.map(({ label, value }, i) => (
                    <div key={i} className="max-w-[12rem] border-s border-gold ps-4">
                      <dt className="text-[0.78rem] text-white/65">{x.text(`facts.${i}.label`, label, { label: `Fact ${i + 1} label`, maxLength: 60 })}</dt>
                      <dd className="mt-1 text-[0.95rem] leading-snug text-white">
                        {x.text(`facts.${i}.value`, value, { label: `Fact ${i + 1} value`, maxLength: 40 })}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </>
        )}
      </HeroPhotos>
    </section>
  );
}

/**
 * The crossfading photos and their controls. The controls are handed to the hero's text column
 * (`children`) so they sit on its ruled line. `still`: the photos change only when one is picked by
 * its number (the live editor); `marks`: what makes the photo on screen selectable there.
 */
function HeroPhotos({ still, slides, marks, children }: { still: boolean; slides: string[]; marks: (i: number) => Record<string, string> | undefined; children: (stages: React.ReactNode) => React.ReactNode }) {
  const { t } = useTranslation("home");
  const reduced = useReducedMotion();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  // Only the first photo loads with the page; the others follow once it is quiet, or at once when
  // a visitor picks one.
  const [ready, setReady] = useState(false);
  const count = slides.length;
  const playing = !still && !reduced && !paused && ready && count > 1;
  // The admin may take photos away while editing: never point past the last one.
  const current = active % count;

  useEffect(() => {
    if (still) return;
    const id = window.setTimeout(() => setReady(true), PRELOAD_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [still]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setActive((i) => (i + 1) % count);
    }, INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [playing, count]);

  const show = (i: number) => {
    setReady(true);
    setActive(i);
  };

  // The first photo is the page's largest image: fetched early, at high priority.
  preload(slides[0], { as: "image", fetchPriority: "high" });

  // One photo: nothing to step through.
  const stages = count < 2 ? null : (
    // The design's numbered marks: a short line under each number, gold under the photo on screen.
    <div className="flex items-end gap-4" role="group" aria-label={t("hero.photos")}>
      <ol className="flex gap-[1.625rem]">
        {slides.map((src, i) => (
          <li key={`${i}-${src}`}>
            <button
              type="button"
              onClick={() => show(i)}
              aria-current={i === current ? "true" : undefined}
              aria-label={`${i + 1} / ${slides.length}`}
              className={cx(
                "min-h-11 min-w-11 border-b-2 pt-3 pb-2 text-start text-[0.8125rem] tabular-nums transition-[opacity,border-color]",
                i === current ? "border-gold opacity-100" : "border-white/20 opacity-60 hover:opacity-100",
              )}
            >
              {String(i + 1).padStart(2, "0")}
            </button>
          </li>
        ))}
      </ol>
      {!reduced && !still && (
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? t("hero.play") : t("hero.pause")}
          className="grid size-11 shrink-0 place-items-center text-white/45 transition-colors hover:text-white"
        >
          {paused ? <Play aria-hidden className="size-3" /> : <Pause aria-hidden className="size-3" />}
        </button>
      )}
    </div>
  );

  return (
    <>
      <div aria-hidden className="absolute inset-0 -z-10">
        {/* As the design draws them: full height, anchored right; the left is the dark stage. Each photo's
            own left edge is feathered into the dark (SLIDE_FEATHER), so a narrow photo blends in as
            softly as a wide one instead of ending in a hard line mid-screen. */}
        {slides.map((src, i) =>
          i === 0 || ready ? (
            // eslint-disable-next-line @next/next/no-img-element -- a decorative backdrop sized to the hero's height; preloaded above
            <img
              key={`${i}-${src}`}
              src={src}
              alt=""
              {...(i === current ? marks(i) : {})}
              draggable={false}
              decoding="async"
              fetchPriority={i === 0 ? "high" : "low"}
              className="hero-slide absolute top-0 end-0 h-full w-auto max-w-none select-none"
              style={SLIDE_FEATHER}
              data-active={i === current ? "" : undefined}
            />
          ) : null,
        )}
        {/* The shade (the design's gradient): solid behind the text, clearing towards the photo. */}
        <div className="absolute inset-0 bg-[linear-gradient(var(--to-end),var(--stage-93,#14130fee)_0%,var(--stage-60,#14130f99)_100%)] min-[861px]:bg-[linear-gradient(var(--to-end),var(--stage,#14130f)_0%,var(--stage,#14130f)_34%,var(--stage-60,#14130f99)_48%,var(--stage-0,#14130f00)_72%)]" />
      </div>
      {children(stages)}
    </>
  );
}
