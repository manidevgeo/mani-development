import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { RichText } from "@/components/RichText";
import type { TextEditing } from "@/components/live-edit/TextEditing";
import { Gallery } from "@/components/sections/Gallery";
import { VideoEmbed } from "@/components/sections/VideoEmbed";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { Img } from "@/components/ui/Img";
import { isLiveType, type ButtonLook, type LiveType, type PublicBlock, type PublicElement, type Size3 } from "@/lib/api";
import { isAllowedFrameSrc } from "@/lib/embeds";
import { cx } from "@/lib/format";
import { isSafeHref } from "@/lib/richtext";
import { FaqSection, FeatureSection, HeroSection, PointsSection, StatsSection, StepsSection } from "@/components/sections/builtin/content";
import { LiveHeadings } from "@/components/sections/builtin/live-headings";
import { ALIGN_CLASS, LINES_CLASS, PADDING_CLASS, SURFACE_CLASS, cleanSectionStyle, sectionColorStyle, type Align, type Width } from "@/lib/style";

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
export type SectionBand = { className: string; style?: CSSProperties };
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
  };
  if (live && isLiveType(block.type)) return live(block, band);
  const content = BlockBody({ block, pageTitle, align: style.align, night: style.surface === "night" });
  if (content === null) return null;
  return (
    <section style={band.style} className={band.className}>
      <div className={containerClass(style.width, KIND[block.type])}>{content}</div>
    </section>
  );
}

/** Centre or right-align elements that have their own max width (titles, lead text). */
export const blockAlign = (align: Align) => (align === "center" ? "mx-auto" : align === "right" ? "ml-auto" : "");

type BodyProps = {
  block: PublicBlock;
  pageTitle: string;
  align: Align;
  /** On the black band: light buttons and muted text. */
  night?: boolean;
  /** The live editor only: the built-in section types' texts are edited in place. */
  ed?: TextEditing;
};

/**
 * A section's content, or null when it has nothing to show. A plain function (no hooks), so the
 * live editor can render the same thing for its previews.
 */
export function BlockBody({ block, pageTitle, align, night = false, ed }: BodyProps): ReactNode {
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
      // While editing, the section's own texts show around the placeholder.
      return ed ? LiveHeadings({ block, ed, placeholder: <LivePlaceholder type={block.type} bare /> }) : <LivePlaceholder type={block.type} />;
    case "heading":
      if (!block.text) return null;
      return block.level === 2 ? <h2 className="t-h2">{block.text}</h2> : <h3 className="t-h3">{block.text}</h3>;

    case "text":
      if (!block.doc?.content) return null;
      return <RichText doc={block.doc} className="space-y-4 text-[1.05rem] leading-[1.75] text-ink-soft" />;

    case "image":
      return (
        <figure>
          <div className="relative overflow-hidden rounded-[12px]" style={{ aspectRatio: `${block.image.width} / ${block.image.height}` }}>
            <Img src={block.image.src} alt={block.image.alt} sizes="(min-width: 768px) 48rem, 100vw" />
          </div>
          {block.caption && <figcaption className="mt-2 text-[0.85rem] text-muted">{block.caption}</figcaption>}
        </figure>
      );

    case "banner":
      return <Banner block={block} align={align} />;

    case "gallery":
      return block.images.length ? <Gallery images={block.images.map((i) => i.src)} title={pageTitle} /> : null;

    case "textImage":
      return (
        <div className="grid items-center gap-[clamp(1.5rem,4vw,4rem)] lg:grid-cols-12">
          <div className={cx("relative aspect-[4/3] overflow-hidden rounded-[12px] lg:col-span-6", block.imageSide === "left" ? "lg:order-1" : "lg:order-2")}>
            <Img src={block.image.src} alt={block.image.alt} sizes="(min-width: 1024px) 48vw, 100vw" />
          </div>
          <div className={cx("lg:col-span-6", block.imageSide === "left" ? "lg:order-2 lg:pl-4" : "lg:order-1 lg:pr-4")}>
            {block.title && <h2 className="t-h2">{block.title}</h2>}
            {block.doc?.content && <RichText doc={block.doc} className={cx("space-y-4 leading-[1.75] text-ink-soft", block.title && "mt-6")} />}
          </div>
        </div>
      );

    case "cards":
      return (
        <>
          {block.title && <h2 className={cx("t-h2 max-w-[20ch]", blockAlign(align))}>{block.title}</h2>}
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
              <li key={i} className="glass overflow-hidden">
                {item.image && (
                  <div className="relative aspect-[4/3] overflow-hidden">
                    <Img src={item.image.src} alt={item.image.alt} sizes="(min-width: 1024px) 31vw, (min-width: 640px) 48vw, 100vw" />
                  </div>
                )}
                <div className={item.image ? "p-6" : "p-8 max-[520px]:p-6"}>
                  <h3 className="text-[1.25rem] leading-[1.15] font-bold">{item.title}</h3>
                  {item.text && (
                    <p className="mt-3 text-[1rem] leading-[1.55] text-[#e6e2d8]">
                      {!item.image && <span aria-hidden className="text-[#d4ba84]">• </span>}
                      {item.text}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      );

    case "button":
    case "list":
      return ElementView({ element: block, align, night });

    case "quote":
      if (!block.text) return null;
      return (
        <blockquote className={cx("max-w-2xl border-l border-gold pl-6 text-left", blockAlign(align))}>
          <p className="text-[1.3rem] leading-snug [&:lang(ka)]:text-[1.15rem] [&:lang(ka)]:leading-relaxed">{block.text}</p>
          {block.source && <footer className="t-meta mt-3 text-muted">{block.source}</footer>}
        </blockquote>
      );

    case "divider":
      return block.variant === "line" ? <hr className={cx("border-line", LINE_MARGIN[block.size])} /> : <div aria-hidden className={SPACE_HEIGHT[block.size]} />;

    case "video":
      // Click to load: a poster first, the player only when the visitor presses play.
      return isAllowedFrameSrc(block.src) ? <VideoEmbed src={block.src} caption={block.caption} /> : null;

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
      if (!block.columns.some((c) => c.items.length)) return null;
      return (
        // One column is the Free section: its pieces stack across the section's width.
        <div className={cx("grid gap-[clamp(1.5rem,4vw,3rem)]", block.columns.length > 1 && "md:grid-cols-2", block.columns.length === 3 && "lg:grid-cols-3")}>
          {block.columns.map((column, c) => (
            <div key={c} className="space-y-5">
              {column.items.map((element, i) => (
                <div key={i}>{ElementView({ element, align, night })}</div>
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

const LIVE_LABEL: Record<LiveType, string> = {
  team: "Team members appear here. Edit them under Team in the admin panel.",
  servicesList: "The services list appears here. Edit it under Services in the admin panel.",
  slider: "Slides appear here. Edit them under Homepage slider in the admin panel.",
  servicesOverview: "The services overview appears here. Edit the services under Services in the admin panel.",
  featuredProjects: "Featured projects appear here. Mark projects as featured under Projects in the admin panel.",
  testimonials: "Testimonials appear here. Edit them under Testimonials in the admin panel.",
  reviews: "Visitor reviews appear here, with the form to write one. Approve them under Reviews in the admin panel.",
  projectsExplorer: "The project list appears here, with its filters and search. Edit the projects under Projects in the admin panel.",
  contact: "The contact details, map and form appear here. Edit the details under Settings in the admin panel.",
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
export function ElementView({ element, align, night = false }: { element: PublicElement; align: Align; night?: boolean }): ReactNode {
  switch (element.type) {
    case "heading":
      if (!element.text) return null;
      return element.level === 2 ? <h2 className="t-h2">{element.text}</h2> : <h3 className="t-h3">{element.text}</h3>;
    case "text":
      return element.doc?.content ? <RichText doc={element.doc} className="space-y-4 leading-[1.75] text-ink-soft" /> : null;
    case "image":
      return (
        <figure>
          <div className="relative overflow-hidden rounded-[12px]" style={{ aspectRatio: `${element.image.width} / ${element.image.height}` }}>
            <Img src={element.image.src} alt={element.image.alt} sizes="(min-width: 1024px) 31vw, (min-width: 768px) 48vw, 100vw" />
          </div>
          {element.caption && <figcaption className="mt-2 text-[0.85rem] text-muted">{element.caption}</figcaption>}
        </figure>
      );
    case "button": {
      const items = element.items.filter((b) => b.label && isSafeHref(b.href));
      if (!items.length) return null;
      return (
        <div className={cx("flex flex-wrap items-center gap-x-6 gap-y-3", JUSTIFY[align])}>
          {items.map((b, i) => (
            <ActionLink key={i} {...b} night={night} />
          ))}
        </div>
      );
    }
    case "list": {
      const items = element.items.filter(Boolean);
      if (!items.length) return null;
      const List = element.ordered ? "ol" : "ul";
      return (
        <List className={cx("inline-block max-w-2xl space-y-2 pl-5 text-left text-[1.05rem] leading-[1.75] text-ink-soft", element.ordered ? "list-decimal" : "list-disc")}>
          {items.map((text, i) => (
            <li key={i}>{text}</li>
          ))}
        </List>
      );
    }
    default:
      return null;
  }
}

/** One button or text link. Site paths use client navigation; outside links open a new tab only when asked. */
function ActionLink({ label, href, look, newTab, night }: { label: string; href: string; look: ButtonLook; newTab: boolean; night: boolean }) {
  const variant = look === "primary" ? (night ? "light" : "primary") : "outline";
  const className = look === "link" ? "font-medium text-ink underline decoration-1 underline-offset-4 hover:decoration-2" : buttonClass(variant, "lg");
  const internal = href.startsWith("/");
  if (internal && !newTab) {
    return look === "link" ? (
      <Link href={href} className={className}>
        {label}
      </Link>
    ) : (
      <ButtonLink href={href} variant={variant} size="lg">
        {label}
      </ButtonLink>
    );
  }
  return (
    <a href={href} className={className} {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {label}
      {/^https?:/i.test(href) && <ArrowUpRight aria-hidden className="size-4" />}
    </a>
  );
}

function Banner({ block, align }: { block: Extract<PublicBlock, { type: "banner" }>; align: Align }) {
  const button = block.button && isSafeHref(block.button.href) ? block.button : null;
  const external = button ? /^(https?:|mailto:|tel:)/i.test(button.href) : false;
  return (
    <div className="relative isolate flex min-h-[clamp(22rem,50vw,34rem)] flex-col justify-end overflow-hidden bg-night text-white">
      <Img src={block.image.src} alt={block.image.alt} sizes="100vw" className="-z-10" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 via-black/30 to-black/5" />
      <div className="shell py-[clamp(2rem,6vw,4rem)]">
        <h2 className={cx("t-h2 max-w-[18ch] text-white", blockAlign(align))}>{block.title}</h2>
        {block.text && <p className={cx("t-lead mt-4 max-w-2xl text-white/85", blockAlign(align))}>{block.text}</p>}
        {button &&
          (external ? (
            <a
              href={button.href}
              className={buttonClass("light", "lg", "mt-8")}
              {...(/^https?:/i.test(button.href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            >
              {button.label}
              <ArrowUpRight aria-hidden className="size-4" />
            </a>
          ) : (
            <ButtonLink href={button.href} variant="light" size="lg" className="mt-8">
              {button.label}
            </ButtonLink>
          ))}
      </div>
    </div>
  );
}
