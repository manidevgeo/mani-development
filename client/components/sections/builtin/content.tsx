// The content sections that rebuild the built-in pages (About, Services, …). Each one draws the same
// markup the fixed page drew, with the texts from the database. Plain functions (no hooks), safe in
// the live editor too, where `ed` (in-place text editing) turns each text into an editable field.
// Without `ed` (the website) they draw exactly the texts.
import type { CSSProperties, ReactNode } from "react";
import type { TextEditing, TextOpts } from "@/components/live-edit/TextEditing";
import { AboutSection } from "@/components/sections/home/AboutSection";
import { Hero } from "@/components/sections/home/Hero";
import { sectionTexts, type SectionTexts } from "@/components/sections/texts";
import { Img } from "@/components/ui/Img";
import type { ApiImage, PublicBlock } from "@/lib/api";
import { builtInImage } from "@/lib/builtin-images";
import { featureColumns } from "@/lib/builtin-layout";
import { HERO_TAGLINE, heroPhotoSrc } from "@/lib/hero-photos";
import { cx } from "@/lib/format";
import { isSafeHref } from "@/lib/richtext";
import { cleanSectionStyle } from "@/lib/style";

type Of<T extends PublicBlock["type"]> = Extract<PublicBlock, { type: T }>;

const SPACE = "py-[clamp(4rem,9vw,7rem)]";

export const EYEBROW_FIELD: TextOpts = { label: "Small line above the title", placeholder: "Small line above the title (optional)", maxLength: 80 };

function Eyebrow({ text, night, x }: { text: string; night: boolean; x: SectionTexts }) {
  return text || x.ed ? <p className={cx("t-eyebrow", night ? "text-night-muted" : "text-muted")}>{x.text("eyebrow", text, EYEBROW_FIELD)}</p> : null;
}

/** A section's photo: the uploaded one, else the website's own photo named by its key, else none. */
export function sectionPhoto(image: ApiImage | null, imageKey: string | null, imageAlt: string): { src: string; alt: string } | null {
  if (image) return { src: image.src, alt: image.alt };
  const b = builtInImage(imageKey);
  return b ? { src: b.src, alt: imageAlt } : null;
}

/** A link from the database, kept only when its address is on the safe list. */
const safeLink = (link: { label: string; href: string } | null) => (link && link.label && isSafeHref(link.href) ? link : null);

/** Home's opening (a client component: its 3D house runs in the browser). */
export function HeroSection({ block, ed }: { block: Of<"hero">; ed?: TextEditing }): ReactNode {
  // Uploaded photos come with their address, built-in ones by key.
  const photos = (block.photos ?? []).flatMap((p) => {
    const src = heroPhotoSrc(p as { src?: string; imageKey?: string });
    return src ? [{ src, alt: (p as { alt?: string }).alt }] : [];
  });
  // An older API (mid-deploy) sends no gold line: the brand's own.
  const tagline = block.tagline ?? HERO_TAGLINE;
  // While editing, both buttons show: their labels are edited in place, their links in the side panel.
  return ed ? (
    <Hero content={{ tagline, title: block.title, lead: block.lead, primary: block.primary, secondary: block.secondary, facts: block.facts, photos }} elements={block.style?.elements} stage={cleanSectionStyle(block.style).background} ed={ed} />
  ) : (
    <Hero content={{ tagline, title: block.title, lead: block.lead, primary: safeLink(block.primary), secondary: safeLink(block.secondary), facts: block.facts, photos }} elements={block.style?.elements} stage={cleanSectionStyle(block.style).background} />
  );
}

/**
 * Story-like section: a photo beside a title, paragraphs and an optional quote (About › Story).
 * The "teaser" look is Home's About part instead, with its points, figures and link.
 */
export function FeatureSection({ block, night, ed }: { block: Of<"feature">; night: boolean; ed?: TextEditing }): ReactNode {
  const x = sectionTexts(block.style?.elements, ed);
  const photo = sectionPhoto(block.image, block.imageKey, block.imageAlt);
  if (block.look === "teaser") {
    return (
      <AboutSection
        content={{
          image: photo,
          imageSide: block.imageSide,
          eyebrow: block.eyebrow,
          title: block.title,
          doc: block.doc,
          // `?? []`: an older API (mid-deploy) sends none.
          points: block.points ?? [],
          stats: block.stats ?? [],
          link: ed ? (block.link ?? null) : safeLink(block.link ?? null),
        }}
        elements={block.style?.elements}
        {...(ed ? { ed } : {})}
      />
    );
  }
  const columns = featureColumns(photo !== null, block.imageSide);
  return (
    <div className={cx("shell grid gap-10 pb-[clamp(4rem,9vw,7rem)] lg:grid-cols-12")}>
      {photo && (
        <div {...x.box("frame", { label: "Photo frame", kind: "frame" })} className={cx("relative aspect-[4/3] overflow-hidden rounded-[12px] shadow-[0_8px_28px_rgb(0_0_0/0.28)] lg:aspect-[4/5]", columns.photo)}>
          <Img marks={x.photo("image")} src={photo.src} alt={photo.alt} sizes="(min-width: 1024px) 40vw, 100vw" />
        </div>
      )}
      <div className={cx("flex flex-col justify-center", columns.text)}>
        <Eyebrow text={block.eyebrow} night={night} x={x} />
        <h2 className={cx("t-h2", (block.eyebrow || ed) && "mt-4")}>{x.text("title", block.title, { label: "Title", maxLength: 150 })}</h2>
        {(ed || block.doc?.content) && <div className="mt-6">{x.doc("doc", block.doc, { label: "Text", className: cx("space-y-4 leading-[1.75]", night ? "text-night-muted" : "text-ink-soft") })}</div>}
        {(block.quote || ed) && (
          <blockquote className="mt-10 border-s border-gold ps-6">
            <p className="text-[1.3rem] leading-snug [&:lang(ka)]:text-[1.15rem] [&:lang(ka)]:leading-relaxed">
              {x.text("quote", block.quote, { label: "Quote", placeholder: "Quote (optional)", maxLength: 400, multiline: true })}
            </p>
            {(block.quoteSource || ed) && (
              <footer className={cx("t-meta mt-3", night ? "text-night-muted" : "text-muted")}>
                {x.text("quoteSource", block.quoteSource, { label: "Who said it", placeholder: "Who said it (optional)", maxLength: 120 })}
              </footer>
            )}
          </blockquote>
        )}
      </div>
    </div>
  );
}

/** A heading with a set of points: values, standards, engagement models. */
export function PointsSection({ block, night, ed }: { block: Of<"points">; night: boolean; ed?: TextEditing }): ReactNode {
  const x = sectionTexts(block.style?.elements, ed);
  const muted = night ? "text-night-muted" : "text-muted";
  const items = <PointItems block={block} x={x} />;
  const title = x.text("title", block.title, { label: "Title", maxLength: 150 });
  const lead = x.text("lead", block.lead, { label: "Short intro", placeholder: "Short intro (optional)", maxLength: 400, multiline: true });
  const note = x.text("note", block.note, { label: "Note under the points", placeholder: "Note under the points (optional)", maxLength: 300 });
  if (block.layout === "side") {
    const wide = block.look === "tiles"; // the values band gives the list more room
    return (
      <div className={SPACE}>
        <div className="shell grid gap-12 lg:grid-cols-12">
          <div className={wide ? "lg:col-span-5" : "lg:col-span-4"}>
            <Eyebrow text={block.eyebrow} night={night} x={x} />
            <h2 className={cx("t-h2", (block.eyebrow || ed) && "mt-4")}>{title}</h2>
            {(block.lead || ed) && <p className={cx("t-lead mt-6", muted)}>{lead}</p>}
          </div>
          <div className={cx(wide ? "lg:col-span-7" : "lg:col-span-8")}>
            {items}
            {(block.note || ed) && <p className={cx("mt-8 text-[0.8rem]", muted)}>{note}</p>}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className={SPACE}>
      <div className="shell">
        <Eyebrow text={block.eyebrow} night={night} x={x} />
        <h2 className={cx("t-h2 max-w-[18ch]", (block.eyebrow || ed) && "mt-4")}>{title}</h2>
        {(block.lead || ed) && <p className={cx("t-lead mt-6 max-w-2xl", muted)}>{lead}</p>}
        <div className="mt-12">{items}</div>
        {(block.note || ed) && <p className={cx("mt-8 text-[0.8rem]", muted)}>{note}</p>}
      </div>
    </div>
  );
}

/** A point's texts: as they are, or editable in place. */
function pointTexts(x: SectionTexts, item: Of<"points">["items"][number], i: number) {
  return {
    title: x.text(`items.${i}.title`, item.title, { label: `Point ${i + 1} title`, maxLength: 120 }),
    body: x.text(`items.${i}.body`, item.body, { label: `Point ${i + 1} text`, maxLength: 600, multiline: true }),
    extra: x.text(`items.${i}.extra`, item.extra, { label: `Point ${i + 1} small line`, placeholder: "Small line (optional)", maxLength: 160 }),
    hasExtra: !!(item.extra || x.ed),
    box: x.box(`items.${i}`, { label: "Card" }),
    fill: (children: ReactNode, layout?: string) => x.fill(`items.${i}`, children, { layout }),
  };
}

/** The points as dark glass cards; the colors come from the glass itself, on any band. */
function PointItems({ block, x }: { block: Of<"points">; x: SectionTexts }) {
  const texts = block.items.map((item, i) => pointTexts(x, item, i));
  switch (block.look) {
    case "tiles":
      return (
        <ol className="grid gap-[1.125rem] sm:grid-cols-2">
          {texts.map((item, i) => (
            <li key={i} {...item.box} className="glass p-7">
              {item.fill(<>
                <h3 className="t-h3 text-balance">{item.title}</h3>
                <p className="mt-2 text-[0.95rem] leading-relaxed text-ink-soft">{item.body}</p>
                {item.hasExtra && <p className="t-meta mt-3 text-muted">{item.extra}</p>}
              </>)}
            </li>
          ))}
        </ol>
      );
    case "ruled":
      return (
        <div className="grid gap-[1.125rem] sm:grid-cols-2">
          {texts.map((item, i) => (
            // The design's about cards: a title, then the text after a gold bullet.
            <div key={i} {...item.box} className="glass p-8">
              {item.fill(<>
                <h3 className="t-h3">{item.title}</h3>
                <p className="mt-3 leading-relaxed text-ink-soft before:text-[var(--gold-soft)] before:content-['•_']">{item.body}</p>
                {item.hasExtra && <p className="t-meta mt-3 text-muted">{item.extra}</p>}
              </>)}
            </div>
          ))}
        </div>
      );
    case "cards":
      return (
        <div className={cx("grid gap-[1.125rem]", block.layout === "side" ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3")}>
          {texts.map((item, i) => (
            <div key={i} {...item.box} className="glass flex flex-col p-7 sm:p-8">
              {item.fill(<>
                <h3 className="t-h3">{item.title}</h3>
                <p className="mt-3 leading-relaxed text-ink-soft">{item.body}</p>
                {item.hasExtra && <p className="t-meta mt-auto border-t border-line pt-4 text-muted">{item.extra}</p>}
              </>, "flex flex-col")}
            </div>
          ))}
        </div>
      );
  }
}

/** Figures in a row (About › Numbers). */
export function StatsSection({ block, ed }: { block: Of<"stats">; night: boolean; ed?: TextEditing }): ReactNode {
  const x = sectionTexts(block.style?.elements, ed);
  return (
    <dl aria-label={block.label || undefined} className="shell grid max-w-[77.5rem] grid-cols-2 gap-[1.125rem] py-[clamp(2rem,5vw,3.5rem)] lg:grid-cols-4">
      {block.items.map((s, i) => (
        // The design's figure cards: one gold rule on the left, the figure, then what it counts.
        <div key={i} {...x.box(`items.${i}`, { label: "Card" })} className="glass p-6 sm:p-7">
          {x.fill(`items.${i}`, <>
          <div className="flex flex-col border-s border-gold ps-4">
            <dt className="order-2 mt-2 text-[0.85rem] text-[#cfcac0]">{x.text(`items.${i}.label`, s.label, { label: `Figure ${i + 1}: what it counts`, maxLength: 80 })}</dt>
            <dd className="order-1 font-[Arial,var(--font-arimo),sans-serif] text-[clamp(1.75rem,1.3rem+1.8vw,3.25rem)] leading-[1.05] font-light text-[var(--gold-soft)] tabular-nums">
              {x.text(`items.${i}.value`, s.value, { label: `Figure ${i + 1}: number`, maxLength: 20 })}
            </dd>
          </div>
          {(s.note || ed) && (
            <dd className="mt-4 text-[0.85rem] text-pretty text-muted">{x.text(`items.${i}.note`, s.note, { label: `Figure ${i + 1} note`, placeholder: "Note (optional)", maxLength: 200 })}</dd>
          )}
          </>)}
        </div>
      ))}
    </dl>
  );
}

/** Numbered steps (Services › How we work) or a dated timeline (About › Milestones). */
export function StepsSection({ block, night, ed }: { block: Of<"steps">; night: boolean; ed?: TextEditing }): ReactNode {
  const x = sectionTexts(block.style?.elements, ed);
  const soft = night ? "text-night-muted" : "text-ink-soft";
  // As many columns as steps on wide screens (today: 7 milestones, 5 steps).
  const columns = { "--steps": String(block.items.length) } as CSSProperties;
  const title = x.text("title", block.title, { label: "Title", maxLength: 150 });
  const stepTitle = (item: { title: string }, i: number) => x.text(`items.${i}.title`, item.title, { label: `Step ${i + 1} title`, maxLength: 120 });
  const stepBody = (item: { body: string }, i: number) =>
    x.text(`items.${i}.body`, item.body, { label: `Step ${i + 1} text`, placeholder: "Text (optional)", maxLength: 600, multiline: true });
  if (block.marker === "label") {
    return (
      <div className={SPACE}>
        <div className="shell">
          <Eyebrow text={block.eyebrow} night={night} x={x} />
          <h2 className={cx("t-h2", (block.eyebrow || ed) && "mt-4")}>{title}</h2>
          <ol style={columns} className="relative mt-14 border-s border-line-strong lg:mt-16 xl:grid xl:grid-cols-[repeat(var(--steps),minmax(0,1fr))] xl:border-t xl:border-s-0">
            {block.items.map((item, i) => (
              <li key={i} className="relative pb-10 ps-7 xl:pt-8 xl:pe-5 xl:pb-0 xl:ps-0">
                <span aria-hidden className="absolute top-1.5 -start-[5px] size-[9px] rotate-45 bg-gold xl:-top-[5px] xl:start-0" />
                {(item.label || ed) && (
                  <p className="t-figure text-[2rem]">{x.text(`items.${i}.label`, item.label, { label: `Step ${i + 1} label`, placeholder: "Label, e.g. 2015", maxLength: 20 })}</p>
                )}
                <h3 className={cx("text-[0.98rem] font-semibold", (item.label || ed) && "mt-3")}>{stepTitle(item, i)}</h3>
                {(item.body || ed) && <p className={cx("mt-1.5 text-[0.88rem] leading-relaxed", soft)}>{stepBody(item, i)}</p>}
              </li>
            ))}
          </ol>
        </div>
      </div>
    );
  }
  return (
    <div className={SPACE}>
      <div className="shell">
        <Eyebrow text={block.eyebrow} night={night} x={x} />
        <h2 className={cx("t-h2 max-w-[20ch]", (block.eyebrow || ed) && "mt-4")}>{title}</h2>
        <ol style={columns} className="mt-10 grid gap-[1.125rem] sm:grid-cols-2 xl:grid-cols-[repeat(var(--steps),minmax(0,1fr))]">
          {block.items.map((item, i) => (
            <li key={i} {...x.box(`items.${i}`, { label: "Card" })} className="glass p-6 lg:p-7">
              {x.fill(`items.${i}`, <>
              <p className="font-[Arial,var(--font-arimo),sans-serif] text-[2rem] leading-none font-light text-[var(--gold-soft)] tabular-nums">{String(i + 1).padStart(2, "0")}</p>
              <h3 className="t-h3 mt-4">{stepTitle(item, i)}</h3>
              {(item.body || ed) && <p className="mt-2 text-[0.92rem] leading-relaxed text-ink-soft">{stepBody(item, i)}</p>}
              </>)}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/**
 * Questions that open on click (Services › FAQ). The rule above the list is part of this look.
 * While editing, every answer shows, and clicking a question doesn't close it.
 */
export function FaqSection({ block, ed }: { block: Of<"faq">; night: boolean; ed?: TextEditing }): ReactNode {
  const x = sectionTexts(block.style?.elements, ed);
  return (
    <div className="shell sec-rule mt-[clamp(2rem,5vw,3.5rem)] grid max-w-[77.5rem] gap-8 pt-[1.125rem] pb-[clamp(3rem,7vw,5rem)] lg:grid-cols-12 lg:gap-10">
      <h2 className="t-h2 lg:col-span-4">{x.text("title", block.title, { label: "Title", maxLength: 150 })}</h2>
      <div {...x.box("panel", { label: "Panel" })} className="glass px-6 py-2 sm:px-8 lg:col-span-8">
        {x.fill("panel", block.items.map((item, i) => (
          <details key={i} className="group border-b border-line last:border-0" open={ed ? true : undefined}>
            <summary
              className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[1.05rem] font-medium [&::-webkit-details-marker]:hidden"
              onClick={ed ? (e) => e.preventDefault() : undefined}
            >
              {x.text(`items.${i}.q`, item.q, { label: `Question ${i + 1}`, maxLength: 200 })}
              {x.icon("icon", "plus", { fallback: "plus", strokeWidth: 2, className: "size-5 shrink-0 text-gold transition-transform duration-300 group-open:rotate-45" })}
            </summary>
            <p className="max-w-2xl pb-6 leading-relaxed text-ink-soft">
              {x.text(`items.${i}.a`, item.a, { label: `Answer ${i + 1}`, maxLength: 2000, multiline: true })}
            </p>
          </details>
        )))}
      </div>
    </div>
  );
}
