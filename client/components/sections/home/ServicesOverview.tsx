import { ArrowRight } from "lucide-react";
import { Img } from "@/components/ui/Img";
import { TextLink } from "@/components/ui/Button";
import { IMAGES } from "@/data/images";
import { LocaleLink as Link } from "@/i18n/LocaleLink";
import { getT } from "@/i18n/server";
import { cx } from "@/lib/format";
import { getServices } from "@/lib/public-api";

/** The editable texts and photo (Home's services section in the database). */
export type ServicesOverviewTexts = {
  eyebrow: string;
  title: string;
  lead: string;
  linkLabel: string;
  image: { src: string; alt: string } | null;
};

/** The working process as the Services page tells it (its numbered steps section). */
export type ProcessSteps = { eyebrow: string; title: string; items: { title: string; body: string }[] };

/**
 * What the company does and how: the visible services (managed in the admin), each linking to its
 * detail on /services, then the steps from first meeting to handover. The steps are the Services
 * page's own "How we work" section, so they are edited in one place and never fall out of step.
 * `texts`: the texts from the database; without them, the built-in texts.
 */
export async function ServicesOverview({ texts, process }: { texts?: ServicesOverviewTexts; process?: ProcessSteps | null } = {}) {
  const { t, locale } = await getT("home");
  const services = await getServices(locale);

  if (!services.length) return null;
  const { eyebrow, title, lead, linkLabel, image } = texts ?? {
    eyebrow: t("services.eyebrow"),
    title: t("services.title"),
    lead: t("services.lead"),
    linkLabel: t("services.link"),
    image: { src: IMAGES["villa-modern-white"].src, alt: t("services.imageAlt") },
  };

  return (
    <section className="section-y" aria-labelledby="services-title">
      <div className="shell grid gap-x-12 gap-y-12 lg:grid-cols-12">
        <div className="lg:col-span-5">
          {eyebrow && <p className="t-eyebrow text-muted">{eyebrow}</p>}
          <h2 id="services-title" className={cx("t-h2", eyebrow && "mt-4", "max-w-[16ch]")}>
            {title}
          </h2>
          <hr className="rule-gold mt-7 w-20" />
          {lead && <p className="t-lead mt-7 max-w-md text-ink-soft">{lead}</p>}
          {image && (
            <div className="relative mt-10 hidden aspect-[4/5] overflow-hidden lg:block xl:aspect-[5/6]">
              <Img src={image.src} alt={image.alt} sizes="(min-width: 1440px) 560px, 38vw" />
            </div>
          )}
        </div>

        <div className="lg:col-span-7 lg:pt-2">
          <ol className="border-t border-line-strong">
            {services.map((s, i) => (
              <li key={s.id} className="border-b border-line">
                <Link
                  // Anchors are the service's slug, the same in every language (see ServicesList).
                  href={`/services#${s.slug}`}
                  className="group grid grid-cols-[2.5rem_1fr_auto] items-baseline gap-x-4 py-6 sm:grid-cols-[3.5rem_1fr_auto] sm:py-8"
                >
                  <span className="t-meta text-muted tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                  <span>
                    <span className="t-h3 block">{s.title}</span>
                    <span className="mt-2 block max-w-xl text-[0.95rem] leading-relaxed text-ink-soft">{s.summary}</span>
                  </span>
                  <ArrowRight
                    aria-hidden
                    strokeWidth={1.5}
                    className="size-5 self-center text-muted transition-[transform,color] duration-300 group-hover:translate-x-1 group-hover:text-ink"
                  />
                </Link>
              </li>
            ))}
          </ol>
          {linkLabel && (
            <TextLink href="/services" className="mt-10">
              {linkLabel}
            </TextLink>
          )}
        </div>
      </div>

      {process && process.items.length > 0 && <Process steps={process} linkLabel={t("process.link")} />}
    </section>
  );
}

/** The steps in a row: a number on a ruled line, the step's name and one sentence. */
function Process({ steps, linkLabel }: { steps: ProcessSteps; linkLabel: string }) {
  return (
    <div className="shell mt-[clamp(4.5rem,9vw,7.5rem)]">
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          {steps.eyebrow && <p className="t-eyebrow text-muted">{steps.eyebrow}</p>}
          <h3 id="process-title" className={cx("t-h2 max-w-[22ch]", steps.eyebrow && "mt-4")}>
            {steps.title}
          </h3>
        </div>
        <TextLink href="/services" className="self-start md:self-auto">
          {linkLabel}
        </TextLink>
      </div>
      <ol
        style={{ "--steps": String(Math.min(steps.items.length, 5)) } as React.CSSProperties}
        className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-[repeat(var(--steps),minmax(0,1fr))]"
      >
        {steps.items.map((step, i) => (
          <li key={i} className="border-t border-line-strong pt-5">
            <p className="t-figure text-[2rem]">{String(i + 1).padStart(2, "0")}</p>
            <h4 className="t-h3 mt-5">{step.title}</h4>
            {step.body && <p className="mt-2 text-[0.92rem] leading-relaxed text-ink-soft">{step.body}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}
