import { SectionHead } from "@/components/sections/SectionHead";
import { ServiceGrid } from "@/components/sections/home/ServiceGrid";
import { getT } from "@/i18n/server";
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
 * What the company does (the design's services section, `#services`): the gold-ruled head with the
 * title, a short line and the link to every service, then the visible services (managed in the
 * admin) as dark glass cards, each opening its details. `texts`: the texts from the database;
 * without them, the built-in texts.
 */
export async function ServicesOverview({ texts }: { texts?: ServicesOverviewTexts } = {}) {
  const { t, locale } = await getT("home");
  const services = await getServices(locale);

  if (!services.length) return null;
  // The section photo (texts.image) stays editable in the admin but is not drawn in this design.
  const { eyebrow, title, lead, linkLabel } = texts ?? {
    eyebrow: t("services.eyebrow"),
    title: t("services.title"),
    lead: t("services.lead"),
    linkLabel: t("services.link"),
  };

  // Two balanced rows on wide screens (the design's 4 + 5 for nine services; 3 + 4 for seven);
  // one row up to five; past ten, rows of four.
  const n = services.length;
  const rows = n <= 5 ? [n] : n <= 10 ? [Math.floor(n / 2), Math.ceil(n / 2)] : [4];

  return (
    <section id="services" className="scroll-mt-[4.375rem]" aria-labelledby="services-title">
      <div className="mx-auto max-w-[77.5rem] px-[5vw] py-[4.375rem]">
        <SectionHead titleId="services-title" eyebrow={eyebrow || undefined} title={title} lead={lead || undefined} link={linkLabel ? { label: linkLabel, href: "/services" } : null} />
        <ServiceGrid
          rows={rows}
          services={services.map((s) => ({ id: s.id, slug: s.slug, title: s.title, summary: s.summary, features: s.features ?? [] }))}
        />
      </div>
    </section>
  );
}
