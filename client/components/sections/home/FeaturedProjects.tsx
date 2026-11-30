import { ProjectCard } from "@/components/sections/ProjectCard";
import { Reveal } from "@/components/ui/Reveal";
import { TextLink } from "@/components/ui/Button";
import { getT } from "@/i18n/server";
import { cx } from "@/lib/format";
import { getProjects } from "@/lib/public-api";
import type { Project } from "@/lib/types";

const MAX = 4;

// Columns for the row under the lead project (at most three).
const ROW: Record<number, string> = { 0: "", 1: "md:grid-cols-1", 2: "md:grid-cols-2", 3: "md:grid-cols-3" };

/** The projects shown: the flagged ones, topped up with private houses, at most four. */
export function pickFeatured(projects: Project[]): Project[] {
  return [
    ...projects.filter((p) => p.featured),
    ...projects.filter((p) => !p.featured && p.category === "residential"),
  ].slice(0, MAX);
}

/**
 * Featured projects (the admin "featured" flag), topped up with private houses if fewer than four are flagged.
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
    <section className="surface-night py-[clamp(4.5rem,10vw,8rem)]" aria-labelledby="featured-title">
      <div className="shell">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            {eyebrow && <p className="t-eyebrow text-muted">{eyebrow}</p>}
            <h2 id="featured-title" className={cx("t-h2", eyebrow && "mt-4", "max-w-[18ch]")}>
              {title}
            </h2>
            <hr className="rule-gold mt-7 w-24" />
          </div>
          <TextLink href="/projects" className="self-start md:self-auto">
            {t("featured.allProjects", { count: projects.length })}
          </TextLink>
        </div>

        {/* One project leads at full width; the others follow in a single row beneath it. */}
        <ul className={cx("mt-10 grid gap-x-[clamp(1rem,2.5vw,2.5rem)] gap-y-12 md:mt-14", ROW[rest.length])}>
          <li className="md:col-span-full">
            <ProjectCard project={lead} lead aspect="aspect-[4/3] md:aspect-[2/1] xl:aspect-[12/5]" sizes="(min-width: 1440px) 1408px, 100vw" />
          </li>
          {rest.map((p) => (
            <Reveal as="li" key={p.id}>
              <ProjectCard project={p} sizes={rest.length > 1 ? `(min-width: 768px) ${Math.round(92 / rest.length)}vw, 100vw` : "100vw"} />
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
