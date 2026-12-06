"use client";

import { useFormatters, useTranslation } from "@/i18n/client";
import { LocaleLink as Link } from "@/i18n/LocaleLink";
import { Img } from "@/components/ui/Img";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { cx } from "@/lib/format";
import type { Project } from "@/lib/types";

type Props = {
  project: Project;
  sizes: string;
  /** Tailwind aspect class for the image frame. */
  aspect?: string;
  className?: string;
  /** The lead card of a group: a larger title for a full-width image. */
  lead?: boolean;
  /** From lg up, the photo grows to fill the card's height (a lead card beside a column of others). */
  fill?: boolean;
  /** Admin preview renders without a link. */
  asPreview?: boolean;
};

export function ProjectCard({ project: p, sizes, aspect = "aspect-[4/3]", lead, fill, className, asPreview }: Props) {
  const { t } = useTranslation("common");
  const { t: tp } = useTranslation("projects");
  const fmt = useFormatters();
  const year = p.status === "completed" ? fmt.year(p.completionDate) : fmt.estimatedYear(p.estimatedCompletion);
  const body = (
    <>
      <div className={cx("relative overflow-hidden", aspect, fill && "lg:aspect-auto lg:min-h-[26rem] lg:flex-1")}>
        <Img
          src={p.cover}
          alt={tp("card.imageAlt", { title: p.title, location: p.location })}
          sizes={sizes}
          imgClassName="zoom-media group-hover:scale-[1.025]"
        />
        <StatusBadge
          status={p.status}
          label={t(`status.${p.status}`)}
          className="pointer-events-none absolute top-3 left-3 bg-card/90 backdrop-blur-sm sm:top-4 sm:left-4"
        />
      </div>
      <div className="mt-5 border-t border-line pt-4">
        {/* The year sits on the title's baseline so a row of cards reads as a schedule. */}
        <div className="flex items-baseline justify-between gap-4">
          <h3 className={cx(lead ? "t-h2" : "t-h3", "transition-colors group-hover:text-accent-fg")}>{p.title}</h3>
          <span className="t-meta shrink-0 text-muted">{year}</span>
        </div>
        <p className="t-meta mt-2 text-muted">
          {p.location}
          <span aria-hidden className="mx-2 text-line-strong">
            /
          </span>
          {t(`category.${p.category}`)}
        </p>
        {lead && p.summary && <p className="mt-3 max-w-xl leading-relaxed text-ink-soft">{p.summary}</p>}
      </div>
    </>
  );

  const frame = cx("group", fill ? "block lg:flex lg:h-full lg:flex-col" : "block", className);
  if (asPreview) return <div className={frame}>{body}</div>;
  return (
    <Link href={`/projects/${p.slug}`} className={frame}>
      {body}
    </Link>
  );
}
