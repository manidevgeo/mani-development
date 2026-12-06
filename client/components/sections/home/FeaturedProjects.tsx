import { ProjectCard } from "@/components/sections/ProjectCard";
import { Reveal } from "@/components/ui/Reveal";
import { TextLink } from "@/components/ui/Button";
import { getT } from "@/i18n/server";
import { cx } from "@/lib/format";
import { getProjects } from "@/lib/public-api";
import type { Project } from "@/lib/types";

const MAX = 3;

/** The projects shown: the flagged ones, topped up with private houses, at most three. */
export function pickFeatured(projects: Project[]): Project[] {
  return [
    ...projects.filter((p) => p.featured),
    ...projects.filter((p) => !p.featured && p.category === "residential"),
  ].slice(0, MAX);
}

/**
 * Featured projects (the admin "featured" flag), topped up with private houses if fewer than three
 * are flagged. One project leads in a tall frame; the other two stand beside it, one above the
 * other, and the lead's photo grows to their combined height. On tablets the lead runs full width with the others in a row beneath it.
 * `texts`: the texts from the database; without them, the built-in texts.
 */
export async function FeaturedProjects({ texts }: { texts?: { eyebrow: string; title: string } } = {}) {
  const { t, locale } = await getT("home");
  const projects = await getProjects(locale);
  const featured = pickFeatured(projects);
  const { eyebrow, title } = texts ?? { eyebrow: t("featured.eyebrow"), title: t("featured.title") };

  if (!featured.length) return null;
  const [lead, ...rest] = featured;

  return (
    <section className="section-y bg-paper-2" aria-labelledby="featured-title">
      <div className="shell">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            {eyebrow && <p className="t-eyebrow text-muted">{eyebrow}</p>}
            <h2 id="featured-title" className={cx("t-h2", eyebrow && "mt-4", "max-w-[18ch]")}>
              {title}
            </h2>
            <hr className="rule-gold mt-7 w-20" />
          </div>
          <TextLink href="/projects" className="self-start md:self-auto">
            {t("featured.allProjects", { count: projects.length })}
          </TextLink>
        </div>

        <ul className={cx("mt-12 grid gap-x-[clamp(1rem,2.5vw,2.5rem)] gap-y-12 md:mt-14", rest.length > 0 && "md:grid-cols-2 lg:grid-cols-12")}>
          <li className={cx(rest.length ? "md:col-span-2 lg:col-span-7 lg:row-span-2" : "")}>
            <ProjectCard
              project={lead}
              lead
              fill={rest.length > 0}
              aspect={rest.length ? "aspect-[4/3] md:aspect-[16/9]" : "aspect-[4/3] md:aspect-[2/1]"}
              sizes={rest.length ? "(min-width: 1024px) 56vw, 100vw" : "(min-width: 1440px) 1408px, 100vw"}
            />
          </li>
          {rest.map((p) => (
            <Reveal as="li" key={p.id} className="lg:col-span-5">
              <ProjectCard project={p} aspect="aspect-[4/3] lg:aspect-[16/10]" sizes="(min-width: 1024px) 38vw, (min-width: 768px) 48vw, 100vw" />
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
