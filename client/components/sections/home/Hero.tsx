"use client";

import { useEffect, useLayoutEffect, useState, type CSSProperties } from "react";
import { Pause, Play } from "lucide-react";
import { Trans } from "react-i18next";
import type { TextEditing } from "@/components/live-edit/TextEditing";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { InlineScript } from "@/components/ui/InlineScript";
import { Img } from "@/components/ui/Img";
import { IMAGES, type ImageKey } from "@/data/images";
import { useReducedMotion } from "@/hooks/useMediaQuery";
import { useTranslation } from "@/i18n/client";
import { factColumns } from "@/lib/builtin-layout";
import { cx } from "@/lib/format";

/** The hero's editable texts (Home's hero section in the database). */
export type HeroContent = {
  title: string;
  lead: string;
  primary: { label: string; href: string } | null;
  secondary: { label: string; href: string } | null;
  facts: { label: string; value: string }[];
};

/**
 * The photographs behind the hero, one per stage of a house: the drawings, the structure on site
 * and the finished home. `stage` is the stage's place in the process (its label in home:hero.stages).
 * The finished house shows first: it is the strongest single image, and the one that stays when the
 * visitor asks for reduced motion. `position` keeps each photo's subject in frame on narrow screens.
 * These are the website's stand-in photos until the client supplies their own (DESIGN.md › Imagery).
 */
const SLIDES: { key: ImageKey; stage: number; position: string }[] = [
  { key: "house-dusk", stage: 2, position: "object-[58%_55%]" },
  { key: "drawings", stage: 0, position: "object-[45%_70%]" },
  { key: "site-rebar", stage: 1, position: "object-[50%_45%]" },
];
const INTERVAL_MS = 7000;

/**
 * Marks <html> while a hero is on screen, so the fixed header turns white and transparent over the
 * photo (globals.css). Not a CSS :has() test on the hero itself: Next keeps a page it navigated away
 * from in the document, hidden (React Activity), so the hero would still be found on every other
 * page. React cleans up a hidden page's effects, which removes the mark here. A count, in case two
 * heroes are ever mounted at once (the live editor's preview beside the page).
 */
const PHOTO_HEADER = "data-photo-header";
let heroesOnScreen = 0;
/** The same mark during the server-rendered first paint, before React has hydrated. */
const PHOTO_HEADER_SCRIPT = `document.documentElement.setAttribute("${PHOTO_HEADER}","")`;

function usePhotoHeader() {
  useLayoutEffect(() => {
    heroesOnScreen += 1;
    document.documentElement.setAttribute(PHOTO_HEADER, "");
    return () => {
      heroesOnScreen -= 1;
      if (heroesOnScreen === 0) document.documentElement.removeAttribute(PHOTO_HEADER);
    };
  }, []);
}
/** The other photos start loading this long after the page is ready, so they never compete with it. */
const PRELOAD_DELAY_MS = 2500;

/**
 * Homepage opening: a full-width photograph of a house and how it came to be, with what the
 * company does, the two main actions and a few key facts. The photos change slowly (a crossfade, no
 * movement); a pause button stops them, and they stay still for visitors who ask for reduced motion.
 * The photos are decorative (the text says what the company does), so they carry no alt text.
 *
 * A client component so its text always follows the active language (it reads the same translation
 * provider as the header when the language is switched in place).
 * `content`: the texts from the database; without it, the built-in texts.
 * `ed`: in the live editor, the texts are edited in place (the buttons are drawn without their links).
 */
export function Hero({ content, ed }: { content?: HeroContent; ed?: TextEditing } = {}) {
  const { t } = useTranslation("home");
  const { t: tc } = useTranslation("company");
  const facts = content ? content.facts : tc("heroFacts", { returnObjects: true });
  const lead = content ? content.lead : t("hero.lead");
  const primary = content ? content.primary : { label: t("hero.primaryCta"), href: "/contact" };
  const secondary = content ? content.secondary : { label: t("hero.secondaryCta"), href: "/projects" };
  const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;
  usePhotoHeader();

  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate flex min-h-[max(38rem,min(100svh,64rem))] flex-col justify-end overflow-hidden bg-[var(--brand-black)] text-white"
    >
      <InlineScript html={PHOTO_HEADER_SCRIPT} />
      <HeroPhotos still={!!ed}>
        {(stages) => (
          <div className="shell pt-[calc(var(--header-h)+2.5rem)] pb-[clamp(1.5rem,3vw,2.5rem)]">
            <div className="max-w-[44rem]">
              <h1 id="hero-title" className="t-h1 rise-in text-white">
                {ed ? ed.text("title", { label: "Title", maxLength: 200 }) : content ? content.title : <Trans t={t} i18nKey="hero.title" components={{ em: <span /> }} />}
              </h1>
              <hr className="rule-gold rise-in mt-7 w-20" style={delay(80)} />
              {(lead || ed) && (
                <p className="t-lead rise-in mt-7 max-w-[36rem] text-white/[0.88]" style={delay(120)}>
                  {ed ? ed.text("lead", { label: "Short intro", placeholder: "Short intro (optional)", maxLength: 400, multiline: true }) : lead}
                </p>
              )}
              {/* On phones the two actions stack at full width instead of two ragged lengths. */}
              {(primary || secondary || ed) && (
                <div className="rise-in mt-9 flex flex-wrap gap-3" style={delay(180)}>
                  {ed ? (
                    <>
                      <span className={buttonClass("accent", "lg", "max-sm:w-full")}>
                        {ed.text("primary.label", { label: "Main button label", placeholder: "Main button label (optional)", maxLength: 40, className: "select-text" })}
                      </span>
                      <span className={buttonClass("onPhoto", "lg", "max-sm:w-full")}>
                        {ed.text("secondary.label", { label: "Second button label", placeholder: "Second button label (optional)", maxLength: 40, className: "select-text" })}
                      </span>
                    </>
                  ) : (
                    <>
                      {primary && (
                        <ButtonLink href={primary.href} size="lg" variant="accent" className="max-sm:w-full">
                          {primary.label}
                        </ButtonLink>
                      )}
                      {secondary && (
                        <ButtonLink href={secondary.href} size="lg" variant="onPhoto" className="max-sm:w-full">
                          {secondary.label}
                        </ButtonLink>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* The facts on the left, the photo stages on the right, on one ruled line. */}
            <div className="mt-[clamp(2.5rem,6vh,4.5rem)] flex flex-col gap-6 border-t border-white/25 pt-5 lg:flex-row lg:items-start lg:justify-between lg:gap-12 lg:pe-20">
              {facts.length > 0 && (
                // On phones the facts are a short list (label and value on one line); from sm, columns.
                <dl className={cx("grid max-w-[46rem] flex-1 gap-x-6 gap-y-2.5 sm:gap-y-4", factColumns(facts.length), "max-sm:grid-cols-1")}>
                  {facts.map(({ label, value }, i) => (
                    <div key={i} className="max-sm:flex max-sm:items-baseline max-sm:justify-between max-sm:gap-4">
                      <dt className="t-meta shrink-0 text-white/65">{ed ? ed.text(`facts.${i}.label`, { label: `Fact ${i + 1} label`, maxLength: 60 }) : label}</dt>
                      <dd className="text-[0.88rem] leading-snug max-sm:text-right sm:mt-1 sm:text-[0.95rem]">
                        {ed ? ed.text(`facts.${i}.value`, { label: `Fact ${i + 1} value`, maxLength: 40 }) : value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {stages}
            </div>
          </div>
        )}
      </HeroPhotos>
    </section>
  );
}

/**
 * The crossfading photos and their controls. The controls are handed to the hero's text column
 * (`children`) so they sit on its ruled line. `still`: one photo, no controls (the live editor).
 */
function HeroPhotos({ still, children }: { still: boolean; children: (stages: React.ReactNode) => React.ReactNode }) {
  const { t } = useTranslation("home");
  const reduced = useReducedMotion();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  // Only the first photo loads with the page; the others follow once it is quiet, or at once when
  // a visitor picks one.
  const [ready, setReady] = useState(false);
  const stageNames = t("hero.stages", { returnObjects: true });
  const playing = !still && !reduced && !paused && ready;

  useEffect(() => {
    if (still) return;
    const id = window.setTimeout(() => setReady(true), PRELOAD_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [still]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setActive((i) => (i + 1) % SLIDES.length);
    }, INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [playing]);

  const show = (i: number) => {
    setReady(true);
    setActive(i);
  };

  // Listed in the order of the process (design, construction, home), whatever order they play in.
  const byStage = SLIDES.map((s, i) => ({ ...s, index: i })).sort((a, b) => a.stage - b.stage);
  const stages = still ? null : (
    // From lg the group rides up onto the ruled line (its parent's top padding), so each stage's gold
    // mark sits on that line; on phones the group has a hairline of its own.
    <div className="flex items-start justify-between gap-1 max-lg:border-t max-lg:border-white/15 lg:-mt-5 lg:shrink-0" role="group" aria-label={t("hero.photos")}>
      <ol className="flex">
        {byStage.map((s) => (
          <li key={s.key}>
            <button
              type="button"
              onClick={() => show(s.index)}
              aria-current={s.index === active ? "true" : undefined}
              className={cx(
                "relative flex min-h-11 items-start gap-2 pt-4 pr-3 text-left text-[0.8rem] transition-colors sm:pr-5",
                s.index === active ? "text-white" : "text-white/60 hover:text-white",
              )}
            >
              {/* The gold mark on the line above the stage being shown. */}
              <span aria-hidden className={cx("absolute -top-px right-3 left-0 h-0.5 transition-colors sm:right-5", s.index === active ? "bg-gold" : "bg-transparent")} />
              <span className="tabular-nums text-white/60">{String(s.stage + 1).padStart(2, "0")}</span>
              {/* Under 360px only the stage being shown spells out its name; the others keep their number. */}
              <span className={cx(s.index !== active && "max-[359px]:sr-only")}>{stageNames[s.stage]}</span>
            </button>
          </li>
        ))}
      </ol>
      {!reduced && (
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? t("hero.play") : t("hero.pause")}
          className="mt-1.5 -mr-3 grid size-11 shrink-0 place-items-center text-white/75 transition-colors hover:text-white"
        >
          {paused ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
        </button>
      )}
    </div>
  );

  return (
    <>
      <div aria-hidden className="absolute inset-0 -z-10">
        {SLIDES.map((s, i) =>
          i === 0 || (ready && !still) ? (
            <div key={s.key} className="hero-slide absolute inset-0" data-active={i === active ? "" : undefined}>
              <Img src={IMAGES[s.key].src} alt="" sizes="100vw" quality={80} preload={i === 0} imgClassName={s.position} />
            </div>
          ) : null,
        )}
        {/* Scrims: the text column (left and bottom) and the header (top) stay legible over any photo. */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/10" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/55 via-black/15 to-transparent max-md:hidden" />
        <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/50 to-transparent" />
      </div>
      {children(stages)}
    </>
  );
}
