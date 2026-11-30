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

/**
 * Compact list of the visible services (managed in the admin), each linking to its detail on /services.
 * `texts`: the texts from the database; without them, the built-in texts.
 */
export async function ServicesOverview({ texts }: { texts?: ServicesOverviewTexts } = {}) {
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
    <section className="border-t border-line py-[clamp(4rem,9vw,7rem)]" aria-labelledby="services-title">
      <div className="shell grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-[calc(var(--header-h)+2rem)]">
            {eyebrow && <p className="t-eyebrow text-muted">{eyebrow}</p>}
            <h2 id="services-title" className={cx("t-h2", eyebrow && "mt-4", "max-w-[16ch]")}>
              {title}
            </h2>
            {lead && <p className="mt-5 max-w-md leading-relaxed text-ink-soft">{lead}</p>}
            {image && (
              <div className="relative mt-10 hidden aspect-[4/3] overflow-hidden lg:block">
                <Img src={image.src} alt={image.alt} sizes="38vw" />
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7">
          <ul className="border-t border-line">
            {services.map((s) => (
              <li key={s.id} className="border-b border-line">
                <Link
                  // Anchors are the service's slug, the same in every language (see ServicesList).
                  href={`/services#${s.slug}`}
                  className="group block py-6 sm:py-7"
                >
                  <span className="t-h3 block transition-colors group-hover:text-accent-fg">{s.title}</span>
                  <span className="mt-2 block max-w-lg text-[0.95rem] leading-relaxed text-ink-soft">{s.summary}</span>
                </Link>
              </li>
            ))}
          </ul>
          {linkLabel && (
            <TextLink href="/services" className="mt-10">
              {linkLabel}
            </TextLink>
          )}
        </div>
      </div>
    </section>
  );
}
