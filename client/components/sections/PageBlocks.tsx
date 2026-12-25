import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { TextEditing } from "@/components/live-edit/TextEditing";
import { Gallery } from "@/components/sections/Gallery";
import { Band, type SectionBand } from "@/components/sections/Band";
import { sectionTexts, type SectionTexts } from "@/components/sections/texts";
import { LiveSlot } from "@/components/site-edit/SiteEdit";
import { VideoEmbed } from "@/components/sections/VideoEmbed";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { Img } from "@/components/ui/Img";
import { isLiveType, type ButtonLook, type LiveType, type PublicBlock, type PublicElement, type Size3 } from "@/lib/api";
import { isAllowedFrameSrc } from "@/lib/embeds";
import { cx } from "@/lib/format";
import { isSafeHref } from "@/lib/richtext";
import { FaqSection, FeatureSection, HeroSection, PointsSection, StatsSection, StepsSection } from "@/components/sections/builtin/content";
import { LiveHeadings } from "@/components/sections/builtin/live-headings";
import { ALIGN_CLASS, LINES_CLASS, PADDING_CLASS, SURFACE_CLASS, cleanSectionStyle, sectionColorStyle, textStyle, type Align, type Width } from "@/lib/style";

/**
 * The sections of an admin-built page, in the site's editorial style. Each section sits in its own
 * band: its colors come from validated hex values (inline), and alignment, spacing and width from
 * fixed classes. Nothing is rendered as HTML, and button links outside the safe list are dropped.
 */
/**
 * How the website draws live sections (server components; the live editor shows placeholders).
 * It gets the section's band (classes and colors) and draws it itself, so a live section with
 * nothing to show leaves no empty band behind.
 */
export type LiveRenderer = (block: PublicBlock, band: SectionBand) => ReactNode;

/**
 * `flush`: no space below the last section (built-in pages end on their own padded section).
 * `live`: the renderer for live sections (components/sections/builtin/live.tsx), on the website only.
 */
export function PageBlocks({ blocks, pageTitle, flush, live }: { blocks: PublicBlock[]; pageTitle: string; flush?: boolean; live?: LiveRenderer }) {
  return (
    <div className={flush ? undefined : "pb-[clamp(2.5rem,6vw,4.5rem)]"}>
      {blocks.map((b) => (
        <StyledSection key={b.id} block={b} pageTitle={pageTitle} live={live} />
      ))}
    </div>
  );
}

/** How wide a section's content is. Text reads in a column; galleries and cards use the page width; banners bleed. */
export type Kind = "column" | "wide" | "bleed";
export const KIND: Record<PublicBlock["type"], Kind> = {
  heading: "column",
  text: "column",
  image: "column",
  gallery: "wide",
  textImage: "wide",
  cards: "wide",
  banner: "bleed",
  button: "column",
  list: "column",
  quote: "column",
  divider: "column",
  video: "column",
  embed: "wide",
  columns: "wide",
  // The built-in page sections draw their own page-width layout.
  feature: "bleed",
  points: "bleed",
  stats: "bleed",
  steps: "bleed",
  faq: "bleed",
  team: "bleed",
  servicesList: "bleed",
  // Home's sections, likewise.
  hero: "bleed",
  slider: "bleed",
  servicesOverview: "bleed",
  featuredProjects: "bleed",
  testimonials: "bleed",
  reviews: "bleed",
  // Projects and Contact, likewise.
  projectsExplorer: "bleed",
  contact: "bleed",
};

export function containerClass(width: Width, kind: Kind): string {
  switch (width) {
    case "narrow":
      return "shell max-w-2xl";
    case "wide":
      return "shell";
    case "full":
      return kind === "bleed" ? "" : "px-[var(--gutter)]";
    default:
      return kind === "column" ? "shell max-w-3xl" : kind === "wide" ? "shell" : "";
  }
}

function StyledSection({ block, pageTitle, live }: { block: PublicBlock; pageTitle: string; live?: LiveRenderer }) {
  const style = cleanSectionStyle(block.style);
  // The API never sends hidden sections; checked again in case an old copy still has one.
  if (style.hidden) return null;
  const band: SectionBand = {
    className: cx(SURFACE_CLASS[style.surface], LINES_CLASS[style.lines], PADDING_CLASS[style.padding], ALIGN_CLASS[style.align]),
    style: sectionColorStyle(style),
    // Home's opening draws its own (HeroSection).
    look: block.type === "hero" ? undefined : style.elements?.section,
  };
  if (live && isLiveType(block.type)) return live(block, band);
  const content = BlockBody({ block, pageTitle, align: style.align, night: style.surface === "night" });
  if (content === null) return null;
  return (
    <Band band={band}>
      <div className={containerClass(style.width, KIND[block.type])}>
        {/* The live editor has only a map's address: it shows the map drawn here. */}
        {block.type === "embed" ? (
          <LiveSlot id={block.id} type={block.type}>
            {content}
          </LiveSlot>
        ) : (
          content
        )}
      </div>
    </Band>
  );
}

/** Centre or end-align elements that have their own max width (titles, lead text). */
export const blockAlign = (align: Align) => (align === "center" ? "mx-auto" : align === "right" ? "ms-auto" : "");

type BodyProps = {
  block: PublicBlock;
  pageTitle: string;
  align: Align;
  /** On the black band: light buttons and muted text. */
  night?: boolean;
  /** The live editor only: the built-in section types' texts are edited in place. */
  ed?: TextEditing;
  /** The live editor only: what the website shows for a live section (the services, the people…). */
  live?: ReactNode;
};

/**
 * A section's content, or null when it has nothing to show. A plain function (no hooks), so the
 * live editor can render the same thing for its previews.
 */
export function BlockBody({ block, pageTitle, align, night = false, ed, live }: BodyProps): ReactNode {
  const x = sectionTexts(block.style?.elements, ed);
  switch (block.type) {
    case "feature":
      return FeatureSection({ block, night, ed });
    case "points":
      return PointsSection({ block, night, ed });
    case "stats":
      return StatsSection({ block, night, ed });
    case "steps":
      return StepsSection({ block, night, ed });
    case "faq":
      return FaqSection({ block, night, ed });
    case "hero":
      return HeroSection({ block, ed });
    case "team":
    case "servicesList":
    case "slider":
    case "servicesOverview":
    case "featuredProjects":
    case "testimonials":
    case "reviews":
    case "projectsExplorer":
    case "contact":
      // On the website, StyledSection hands live sections to the page's live renderer instead.
      // While editing, the section's own texts show around the same items (or a note, when there are none).
      return ed ? <LiveHeadings block={block} ed={ed} items={live ?? <LivePlaceholder type={block.type} bare />} /> : <LivePlaceholder type={block.type} />;
    case "heading":
    case "button":
    case "list":
      return ElementView({ element: block, align, night, x });

    case "text":
      return x.doc("doc", block.doc, { label: "Text", className: "space-y-4 text-[1.05rem] leading-[1.75] text-ink-soft" });

    case "image":
      return (
        <figure>
          <div {...x.box("frame", PHOTO_FRAME, { aspectRatio: `${block.image.width} / ${block.image.height}` })} className="relative overflow-hidden rounded-[12px]">
            <Img src={block.image.src} alt={block.image.alt} sizes="(min-width: 768px) 48rem, 100vw" />
          </div>
          {block.caption && <figcaption className="mt-2 text-[0.85rem] text-muted">{x.text("caption", block.caption, { label: "Photo caption" })}</figcaption>}
        </figure>
      );

    case "banner":
      return <Banner block={block} align={align} />;

    case "gallery":
      return block.images.length ? <Gallery images={block.images.map((i) => i.src)} title={pageTitle} /> : null;

    case "textImage":
      return (
        <div className="grid items-center gap-[clamp(1.5rem,4vw,4rem)] lg:grid-cols-12">
          <div {...x.box("frame", PHOTO_FRAME)} className={cx("relative aspect-[4/3] overflow-hidden rounded-[12px] lg:col-span-6", block.imageSide === "left" ? "lg:order-1" : "lg:order-2")}>
            <Img src={block.image.src} alt={block.image.alt} sizes="(min-width: 1024px) 48vw, 100vw" />
          </div>
          <div className={cx("lg:col-span-6", block.imageSide === "left" ? "lg:order-2 lg:ps-4" : "lg:order-1 lg:pe-4")}>
            {block.title && <h2 className="t-h2">{x.text("title", block.title, { label: "Title" })}</h2>}
            {block.doc?.content && <div className={block.title ? "mt-6" : undefined}>{x.doc("doc", block.doc, { label: "Text", className: "space-y-4 leading-[1.75] text-ink-soft" })}</div>}
          </div>
        </div>
      );

    case "cards":
      return (
        <>
          {block.title && <h2 className={cx("t-h2 max-w-[20ch]", blockAlign(align))}>{x.text("title", block.title, { label: "Title" })}</h2>}
          {/* Two or four cards pair up (the design's About cards); otherwise rows of three. Cards
              without a photo are the design's text panels: a bullet before their line. */}
          <ul
            className={cx(
              "grid gap-[1.125rem] min-[701px]:grid-cols-2",
              block.items.length % 2 === 0 && block.items.length <= 4 ? "" : "lg:grid-cols-3",
              block.title && "mt-8",
            )}
          >
            {block.items.map((item, i) => (
              <li key={i} {...x.box(`items.${i}`, { label: "Card" })} className={cx("glass overflow-hidden", !item.image && CARD_PAD)}>
                {x.fill(`items.${i}`, <>
                {item.image && (
                  <div {...x.box(`items.${i}.frame`, PHOTO_FRAME)} className="relative aspect-[4/3] overflow-hidden">
                    <Img src={item.image.src} alt={item.image.alt} sizes="(min-width: 1024px) 31vw, (min-width: 640px) 48vw, 100vw" />
                  </div>
                )}
                <div className={item.image ? "p-6" : undefined}>
                  <h3 className="text-[1.25rem] leading-[1.15] font-bold">{x.text(`items.${i}.title`, item.title, { label: "Card title" })}</h3>
                  {item.text && (
                    <p className="mt-3 text-[1rem] leading-[1.55] text-[#e6e2d8]">
                      {!item.image && <span aria-hidden className="text-[#d4ba84]">• </span>}
                      {x.text(`items.${i}.text`, item.text, { label: "Card text" })}
                    </p>
                  )}
                </div>
                </>)}
              </li>
            ))}
          </ul>
        </>
      );

    case "quote":
      if (!block.text && !ed) return null;
      return (
        <blockquote className={cx("max-w-2xl border-s border-gold ps-6 text-start", blockAlign(align))}>
          <p className="text-[1.3rem] leading-snug [&:lang(ka)]:text-[1.15rem] [&:lang(ka)]:leading-relaxed">{x.text("text", block.text, { label: "Quote", maxLength: 500, multiline: true })}</p>
          {(block.source || ed) && <footer className="t-meta mt-3 text-muted">{x.text("source", block.source, { label: "Who said it", placeholder: "Who said it (optional)", maxLength: 120 })}</footer>}
        </blockquote>
      );

    case "divider":
      return block.variant === "line" ? <hr className={cx("border-line", LINE_MARGIN[block.size])} /> : <div aria-hidden className={SPACE_HEIGHT[block.size]} />;

    case "video":
      // Click to load: a poster first, the player only when the visitor presses play.
      return isAllowedFrameSrc(block.src) ? <VideoEmbed src={block.src} caption={block.caption} captionStyle={textStyle(block.style?.elements?.caption)} /> : null;

    case "embed":
      if (!isAllowedFrameSrc(block.src)) return null;
      return (
        <iframe
          src={block.src}
          title={block.title}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          className={cx("block w-full rounded-[12px] border-0 bg-paper-2", FRAME_HEIGHT[block.height])}
        />
      );

    case "columns": {
      if (!ed && !block.columns.some((c) => c.items.length)) return null;
      return (
        // One column is the Free section: its pieces stack across the section's width.
        <div className={cx("grid gap-[clamp(1.5rem,4vw,3rem)]", block.columns.length > 1 && "md:grid-cols-2", block.columns.length === 3 && "lg:grid-cols-3")}>
          {block.columns.map((column, c) => (
            <div key={c} className="space-y-5">
              {column.items.map((element, i) => (
                <div key={i}>{ElementView({ element, align, night, x, at: `columns.${c}.items.${element.at ?? i}.` })}</div>
              ))}
            </div>
          ))}
        </div>
      );
    }

    default:
      return null;
  }
}

/** A photo's frame, as a container: its size can be changed. */
/** Room around a card's texts and the photos added to it; a card with a photo of its own has that at its edges instead. */
export const CARD_PAD = "p-8 max-[520px]:p-6";
export const PHOTO_FRAME = { label: "Photo frame", kind: "frame" } as const;

const LIVE_LABEL: Record<LiveType, string> = {
  team: "Team members appear here. Edit them under Team in the admin panel.",
  servicesList: "The services list appears here. Edit it under Services in the admin panel.",
  slider: "Slides appear here. Edit them under Slides in the admin panel.",
  servicesOverview: "The services overview appears here. Edit the services under Services in the admin panel.",
  featuredProjects: "The website no longer shows projects: this section is empty. You can delete it.",
  testimonials: "Testimonials appear here. Edit them under Testimonials in the admin panel.",
  reviews: "Visitor reviews appear here, with the form to write one. Approve them under Reviews in the admin panel.",
  projectsExplorer: "The website no longer shows projects: this section is empty. You can delete it.",
  contact: "The contact cards and the map appear here.",
};

/** `bare`: inside a layout that has its own page margins. */
function LivePlaceholder({ type, bare }: { type: LiveType; bare?: boolean }) {
  return <p className={cx(!bare && "shell", "rounded-[12px] border border-dashed border-line-strong py-10 text-center text-[0.9rem] text-muted")}>{LIVE_LABEL[type]}</p>;
}

const LINE_MARGIN: Record<Size3, string> = { small: "my-2", medium: "my-6", large: "my-12" };
const SPACE_HEIGHT: Record<Size3, string> = { small: "h-8", medium: "h-16", large: "h-32" };
const FRAME_HEIGHT: Record<Size3, string> = { small: "h-[18rem]", medium: "h-[26rem]", large: "h-[36rem]" };
const JUSTIFY: Record<Align, string> = { left: "justify-start", center: "justify-center", right: "justify-end" };

/** One simple element: a whole button or list section, or one item inside columns. A plain function. */
export function ElementView({ element, align, night = false, x, at = "" }: { element: PublicElement; align: Align; night?: boolean; x: SectionTexts; /** Where the element is in its section: "columns.0.items.2." */ at?: string }): ReactNode {
  switch (element.type) {
    case "heading": {
      if (!element.text && !x.ed) return null;
      const text = x.text(`${at}text`, element.text, { label: "Heading", maxLength: 150 });
      return element.level === 2 ? <h2 className="t-h2">{text}</h2> : <h3 className="t-h3">{text}</h3>;
    }
    case "text":
      return x.doc(`${at}doc`, element.doc, { label: "Text", className: "space-y-4 leading-[1.75] text-ink-soft" });
    case "image":
      return (
        <figure>
          {/* No photo yet: only in the live editor. */}
          <div className="relative overflow-hidden rounded-[12px] bg-paper-2" style={{ aspectRatio: element.image ? `${element.image.width} / ${element.image.height}` : "16 / 9" }}>
            {element.image && <Img marks={x.photo(`${at}image`)} src={element.image.src} alt={element.image.alt} sizes="(min-width: 1024px) 31vw, (min-width: 768px) 48vw, 100vw" />}
          </div>
          {(element.caption || x.ed) && (
            <figcaption className="mt-2 text-[0.85rem] text-muted">{x.text(`${at}caption`, element.caption, { label: "Photo caption", placeholder: "Caption (optional)", maxLength: 200 })}</figcaption>
          )}
        </figure>
      );
    case "button": {
      // Each keeps its place in the saved list, which its look is known by.
      const items = element.items.map((b, i) => ({ ...b, path: `${at}items.${i}` })).filter((b) => x.ed || (b.label && isSafeHref(b.href)));
      if (!items.length) return null;
      return (
        <div className={cx("flex flex-wrap items-center gap-x-6 gap-y-3", JUSTIFY[align])}>
          {items.map((b) => (
            <ActionLink key={b.path} {...b} night={night} x={x} />
          ))}
        </div>
      );
    }
    case "list": {
      const items = element.items.map((text, i) => ({ text, path: `${at}items.${i}.text` })).filter((i) => i.text || x.ed);
      if (!items.length) return null;
      const List = element.ordered ? "ol" : "ul";
      return (
        <List className={cx("inline-block max-w-2xl space-y-2 ps-5 text-start text-[1.05rem] leading-[1.75] text-ink-soft", element.ordered ? "list-decimal" : "list-disc")}>
          {items.map(({ text, path }) => (
            <li key={path}>{x.text(path, text, { label: "List point", maxLength: 300 })}</li>
          ))}
        </List>
      );
    }
    default:
      return null;
  }
}

/** One button or text link. Site paths use client navigation; outside links open a new tab only when asked. */
function ActionLink({ label, href, look, newTab, night, path, x }: { label: string; href: string; look: ButtonLook; newTab: boolean; night: boolean; path: string; x: SectionTexts }) {
  const variant = look === "primary" ? (night ? "light" : "primary") : "outline";
  const className = look === "link" ? "font-medium text-ink underline decoration-1 underline-offset-4 hover:decoration-2" : buttonClass(variant, "lg");
  const text = x.text(`${path}.label`, label, { label: "Button label", maxLength: 40, className: "select-text" });
  const box = look === "link" ? {} : x.box(path, { label: "Button", kind: "button" });
  // In the live editor the label is edited in place, so nothing here may leave the page.
  if (x.ed) return <span className={className} {...box}>{text}</span>;
  if (href.startsWith("/") && !newTab) {
    return look === "link" ? (
      <Link href={href} className={className}>
        {text}
      </Link>
    ) : (
      <ButtonLink href={href} variant={variant} size="lg" {...box}>
        {text}
      </ButtonLink>
    );
  }
  return (
    <a href={href} className={className} {...box} {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {text}
      {/^https?:/i.test(href) && <ArrowUpRight aria-hidden className="size-4" />}
    </a>
  );
}

function Banner({ block, align }: { block: Extract<PublicBlock, { type: "banner" }>; align: Align }) {
  const button = block.button && isSafeHref(block.button.href) ? block.button : null;
  const x = sectionTexts(block.style?.elements);
  const label = button && x.text("button.label", button.label, { label: "Button label" });
  const box = x.box("button", { label: "Button", kind: "button" });
  const external = button ? /^(https?:|mailto:|tel:)/i.test(button.href) : false;
  return (
    <div className="relative isolate flex min-h-[clamp(22rem,50vw,34rem)] flex-col justify-end overflow-hidden bg-night text-white">
      <Img src={block.image.src} alt={block.image.alt} sizes="100vw" className="-z-10" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 via-black/30 to-black/5" />
      <div className="shell py-[clamp(2rem,6vw,4rem)]">
        <h2 className={cx("t-h2 max-w-[18ch] text-white", blockAlign(align))}>{x.text("title", block.title, { label: "Banner title" })}</h2>
        {block.text && <p className={cx("t-lead mt-4 max-w-2xl text-white/85", blockAlign(align))}>{x.text("text", block.text, { label: "Banner text" })}</p>}
        {button &&
          (external ? (
            <a
              href={button.href}
              className={buttonClass("light", "lg", "mt-8")}
              {...box}
              {...(/^https?:/i.test(button.href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            >
              {label}
              <ArrowUpRight aria-hidden className="size-4" />
            </a>
          ) : (
            <ButtonLink href={button.href} variant="light" size="lg" className="mt-8" {...box}>
              {label}
            </ButtonLink>
          ))}
      </div>
    </div>
  );
}
