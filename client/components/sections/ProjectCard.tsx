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
      <div className={cx("relative overflow-hidden", aspect, fill && "lg:aspect-auto lg:min-h-[24rem] lg:flex-1")}>
        <Img
          src={p.cover}
          alt={tp("card.imageAlt", { title: p.title, location: p.location })}
          sizes={sizes}
          imgClassName="zoom-media group-hover:scale-[1.025]"
        />
        <StatusBadge
          status={p.status}
          label={t(`status.${p.status}`)}
          className="pointer-events-none absolute top-3 start-3 rounded-sm bg-card/90 sm:top-4 sm:start-4"
        />
      </div>
      <div className="flex-none px-5 pt-4 pb-5 sm:px-6">
        {/* The year sits on the title's baseline so a row of cards reads as a schedule. */}
        <div className="flex items-baseline justify-between gap-4">
          <h3 className={cx("t-h3", lead && "lg:text-[1.6rem]", "transition-colors group-hover:text-accent-fg")}>{p.title}</h3>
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

  // A dark glass card (redesign 2026-12): the photo on top, clipped by the card's corners.
  const frame = cx("glass glass-hover group overflow-hidden", fill ? "flex flex-col lg:h-full" : "flex flex-col", className);
  if (asPreview) return <div className={frame}>{body}</div>;
  return (
    <Link href={`/projects/${p.slug}`} className={frame}>
      {body}
    </Link>
  );
}
