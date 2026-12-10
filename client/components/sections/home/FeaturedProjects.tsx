import { ProjectCard } from "@/components/sections/ProjectCard";
import { Reveal } from "@/components/ui/Reveal";
import { SectionHead } from "@/components/sections/SectionHead";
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
    <section className="py-[clamp(3.5rem,6vw,4.5rem)]" aria-labelledby="featured-title">
      <div className="shell max-w-[77.5rem]">
        <SectionHead titleId="featured-title" eyebrow={eyebrow || undefined} title={title} link={{ label: t("featured.allProjects", { count: projects.length }), href: "/projects" }} />

        <ul className={cx("grid gap-[1.125rem]", rest.length > 0 && "md:grid-cols-2 lg:grid-cols-12")}>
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
