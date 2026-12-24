import { ButtonArrow } from "@/components/site-edit/SiteEdit";
import type { ReactNode } from "react";
import { LocaleLink as Link } from "@/i18n/LocaleLink";
import { cx } from "@/lib/format";

/** A link label without a trailing arrow (the head draws its own). */
const bare = (label: string) => label.replace(/\s*[→›»]\s*$/u, "");

/**
 * A section's opening (the design's `.head`): a 3px gold rule across the full width, and under it
 * in one row the title, a short line and a "see all" link, spread apart; they wrap on narrow
 * screens. `titleId`: for the section's aria-labelledby. `as`: the heading level (h2 by default).
 * `rule={false}`: no gold rule, for a head that sits in its own panel. `linkSize="lg"`: a subtitle-sized
 * link, clearly smaller than the title (Home's services head, a service's "other services").
 */
export function SectionHead({
  titleId,
  eyebrow,
  title,
  lead,
  link,
  as: H = "h2",
  rule = true,
  linkSize = "sm",
  className,
}: {
  titleId?: string;
  eyebrow?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  /** `text`: the label as drawn, when it is more than its words (its own look, an editable field). */
  link?: { label: string; href: string; text?: ReactNode } | null;
  as?: "h2" | "h3";
  rule?: boolean;
  linkSize?: "sm" | "lg";
  className?: string;
}) {
  return (
    <div className={cx(rule && "sec-rule mb-8", "flex w-full flex-wrap items-center justify-between gap-6", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="t-eyebrow mt-4 text-muted">{eyebrow}</p>}
        <H id={titleId} className={cx("t-h2", eyebrow ? "mt-2" : "mt-[1.125rem]")}>
          {title}
        </H>
      </div>
      {lead && <p className="mt-[1.125rem] max-w-[21.25rem] text-ink-soft">{lead}</p>}
      {link && (
        <Link
          href={link.href}
          className={cx(
            "mt-[1.125rem] border-b border-gold text-accent-fg transition-colors hover:border-current",
            linkSize === "lg" ? "pb-1 text-[clamp(1rem,1.4vw,1.1875rem)] leading-[1.4] font-semibold" : "pb-[3px] text-[0.8125rem]",
          )}
        >
          {link.text ?? bare(link.label)} <ButtonArrow />
        </Link>
      )}
    </div>
  );
}
