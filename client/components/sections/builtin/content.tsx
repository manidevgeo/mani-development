// The content sections that rebuild the built-in pages (About, Services, …). Each one draws the same
// markup the fixed page drew, with the texts from the database. Plain functions (no hooks), safe in
// the live editor too.
import { Plus } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { RichText } from "@/components/RichText";
import { AboutSection } from "@/components/sections/home/AboutSection";
import { Hero } from "@/components/sections/home/Hero";
import { Img } from "@/components/ui/Img";
import type { ApiImage, PublicBlock } from "@/lib/api";
import { builtInImage } from "@/lib/builtin-images";
import { featureColumns } from "@/lib/builtin-layout";
import { cx } from "@/lib/format";
import { isSafeHref } from "@/lib/richtext";

type Of<T extends PublicBlock["type"]> = Extract<PublicBlock, { type: T }>;

const SPACE = "py-[clamp(4rem,9vw,7rem)]";

function Eyebrow({ text, night }: { text: string; night: boolean }) {
  return text ? <p className={cx("t-eyebrow", night ? "text-night-muted" : "text-muted")}>{text}</p> : null;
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
export function HeroSection({ block }: { block: Of<"hero"> }): ReactNode {
  return (
    <Hero
      content={{ title: block.title, lead: block.lead, primary: safeLink(block.primary), secondary: safeLink(block.secondary), facts: block.facts }}
    />
  );
}

/**
 * Story-like section: a photo beside a title, paragraphs and an optional quote (About › Story).
 * The "teaser" look is Home's About part instead, with its points, figures and link.
 */
export function FeatureSection({ block, night }: { block: Of<"feature">; night: boolean }): ReactNode {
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
          link: safeLink(block.link ?? null),
        }}
      />
    );
  }
  const columns = featureColumns(photo !== null, block.imageSide);
  return (
    <div className={cx("shell grid gap-10 pb-[clamp(4rem,9vw,7rem)] lg:grid-cols-12")}>
      {photo && (
        <div className={cx("relative aspect-[4/3] overflow-hidden lg:aspect-[4/5]", columns.photo)}>
          <Img src={photo.src} alt={photo.alt} sizes="(min-width: 1024px) 40vw, 100vw" />
        </div>
      )}
      <div className={cx("flex flex-col justify-center", columns.text)}>
        <Eyebrow text={block.eyebrow} night={night} />
        <h2 className={cx("t-h2", block.eyebrow && "mt-4")}>{block.title}</h2>
        {block.doc?.content && <RichText doc={block.doc} className={cx("mt-6 space-y-4 leading-[1.75]", night ? "text-night-muted" : "text-ink-soft")} />}
        {block.quote && (
          <blockquote className="mt-10 border-l border-gold pl-6">
            <p className="text-[1.3rem] leading-snug [&:lang(ka)]:text-[1.15rem] [&:lang(ka)]:leading-relaxed">{block.quote}</p>
            {block.quoteSource && <footer className={cx("t-meta mt-3", night ? "text-night-muted" : "text-muted")}>{block.quoteSource}</footer>}
          </blockquote>
        )}
      </div>
    </div>
  );
}

/** A heading with a set of points: values, standards, engagement models. */
export function PointsSection({ block, night }: { block: Of<"points">; night: boolean }): ReactNode {
  const muted = night ? "text-night-muted" : "text-muted";
  const items = <PointItems block={block} night={night} />;
  if (block.layout === "side") {
    const wide = block.look === "tiles"; // the values band gives the list more room
    return (
      <div className={SPACE}>
        <div className="shell grid gap-12 lg:grid-cols-12">
          <div className={wide ? "lg:col-span-5" : "lg:col-span-4"}>
            <Eyebrow text={block.eyebrow} night={night} />
            <h2 className={cx("t-h2", block.eyebrow && "mt-4")}>{block.title}</h2>
            {block.lead && <p className={cx("t-lead mt-6", muted)}>{block.lead}</p>}
          </div>
          <div className={cx(wide ? "lg:col-span-7" : "lg:col-span-8")}>
            {items}
            {block.note && <p className={cx("mt-8 text-[0.8rem]", muted)}>{block.note}</p>}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className={SPACE}>
      <div className="shell">
        <Eyebrow text={block.eyebrow} night={night} />
        <h2 className={cx("t-h2 max-w-[18ch]", block.eyebrow && "mt-4")}>{block.title}</h2>
        {block.lead && <p className={cx("t-lead mt-6 max-w-2xl", muted)}>{block.lead}</p>}
        <div className="mt-12">{items}</div>
        {block.note && <p className={cx("mt-8 text-[0.8rem]", muted)}>{block.note}</p>}
      </div>
    </div>
  );
}

function PointItems({ block, night }: { block: Of<"points">; night: boolean }) {
  const muted = night ? "text-night-muted" : "text-muted";
  const soft = night ? "text-night-muted" : "text-ink-soft";
  switch (block.look) {
    case "tiles":
      return (
        <ol className="grid gap-px overflow-hidden bg-line sm:grid-cols-2">
          {block.items.map((item, i) => (
            <li key={i} className={cx(night ? "bg-night" : "bg-paper", "p-7")}>
              <h3 className="t-h3 text-balance">{item.title}</h3>
              <p className={cx("mt-2 text-[0.95rem] leading-relaxed", muted)}>{item.body}</p>
              {item.extra && <p className={cx("t-meta mt-3", muted)}>{item.extra}</p>}
            </li>
          ))}
        </ol>
      );
    case "ruled":
      return (
        <div className="grid gap-8 sm:grid-cols-2">
          {block.items.map((item, i) => (
            <div key={i} className="border-t border-gold pt-5">
              <h3 className="t-h3">{item.title}</h3>
              <p className={cx("mt-2 leading-relaxed", soft)}>{item.body}</p>
              {item.extra && <p className={cx("t-meta mt-3", muted)}>{item.extra}</p>}
            </div>
          ))}
        </div>
      );
    case "cards":
      return (
        <div className={cx("grid gap-px overflow-hidden border border-line bg-line", block.layout === "side" ? "sm:grid-cols-2" : "lg:grid-cols-3")}>
          {block.items.map((item, i) => (
            <div key={i} className={cx("flex flex-col p-7 sm:p-9", night ? "bg-night" : "bg-paper")}>
              <h3 className="t-h3">{item.title}</h3>
              <p className={cx("mt-3 leading-relaxed", soft)}>{item.body}</p>
              {item.extra && <p className={cx("t-meta mt-auto border-t border-line pt-4", muted)}>{item.extra}</p>}
            </div>
          ))}
        </div>
      );
  }
}

/** Figures in a row (About › Numbers). */
export function StatsSection({ block, night }: { block: Of<"stats">; night: boolean }): ReactNode {
  const muted = night ? "text-night-muted" : "text-muted";
  return (
    <dl aria-label={block.label || undefined} className="shell grid grid-cols-2 gap-x-6 gap-y-10 py-[clamp(3rem,7vw,5rem)] lg:grid-cols-4">
      {block.items.map((s, i) => (
        <div key={i}>
          <dt className={cx("t-eyebrow", muted)}>{s.label}</dt>
          <dd className="t-figure mt-3 text-[clamp(2.6rem,1.8rem+3vw,4.5rem)]">{s.value}</dd>
          {s.note && <dd className={cx("mt-2 text-[0.85rem] text-pretty", muted)}>{s.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** Numbered steps (Services › How we work) or a dated timeline (About › Milestones). */
export function StepsSection({ block, night }: { block: Of<"steps">; night: boolean }): ReactNode {
  const muted = night ? "text-night-muted" : "text-muted";
  const soft = night ? "text-night-muted" : "text-ink-soft";
  // As many columns as steps on wide screens (today: 7 milestones, 5 steps).
  const columns = { "--steps": String(block.items.length) } as CSSProperties;
  if (block.marker === "label") {
    return (
      <div className={SPACE}>
        <div className="shell">
          <Eyebrow text={block.eyebrow} night={night} />
          <h2 className={cx("t-h2", block.eyebrow && "mt-4")}>{block.title}</h2>
          <ol style={columns} className="relative mt-14 border-l border-line-strong lg:mt-16 xl:grid xl:grid-cols-[repeat(var(--steps),minmax(0,1fr))] xl:border-t xl:border-l-0">
            {block.items.map((item, i) => (
              <li key={i} className="relative pb-10 pl-7 xl:pt-8 xl:pr-5 xl:pb-0 xl:pl-0">
                <span aria-hidden className="absolute top-1.5 -left-[5px] size-[9px] rotate-45 bg-gold xl:-top-[5px] xl:left-0" />
                {item.label && <p className="t-figure text-[2rem]">{item.label}</p>}
                <h3 className={cx("text-[0.98rem] font-semibold", item.label && "mt-3")}>{item.title}</h3>
                {item.body && <p className={cx("mt-1.5 text-[0.88rem] leading-relaxed", soft)}>{item.body}</p>}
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
        <Eyebrow text={block.eyebrow} night={night} />
        <h2 className={cx("t-h2 max-w-[20ch]", block.eyebrow && "mt-4")}>{block.title}</h2>
        <ol style={columns} className="mt-12 grid gap-px overflow-hidden bg-line sm:grid-cols-2 xl:grid-cols-[repeat(var(--steps),minmax(0,1fr))]">
          {block.items.map((item, i) => (
            <li key={i} className={cx(night ? "bg-night" : "bg-paper", "p-6 lg:p-7")}>
              <p className="t-figure text-[2rem]">{String(i + 1).padStart(2, "0")}</p>
              <h3 className="t-h3 mt-4">{item.title}</h3>
              {item.body && <p className={cx("mt-2 text-[0.92rem] leading-relaxed", muted)}>{item.body}</p>}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** Questions that open on click (Services › FAQ). The rule above the list is part of this look. */
export function FaqSection({ block, night }: { block: Of<"faq">; night: boolean }): ReactNode {
  return (
    <div className="shell grid gap-10 border-t border-line py-[clamp(4rem,9vw,7rem)] lg:grid-cols-12">
      <h2 className="t-h2 lg:col-span-4">{block.title}</h2>
      <div className="border-t border-line lg:col-span-8">
        {block.items.map((item, i) => (
          <details key={i} className="group border-b border-line">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[1.05rem] font-medium [&::-webkit-details-marker]:hidden">
              {item.q}
              <Plus aria-hidden className="size-5 shrink-0 transition-transform duration-300 group-open:rotate-45" />
            </summary>
            <p className={cx("max-w-2xl pb-6 leading-relaxed", night ? "text-night-muted" : "text-ink-soft")}>{item.a}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
