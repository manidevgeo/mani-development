import { SectionHead } from "@/components/sections/SectionHead";
import { ServiceGrid } from "@/components/sections/home/ServiceGrid";
import { getT } from "@/i18n/server";
import { getServices } from "@/lib/public-api";
import { balancedRows } from "@/lib/service-rows";

/** The editable texts and photo (Home's services section in the database). */
export type ServicesOverviewTexts = {
  eyebrow: string;
  title: string;
  lead: string;
  linkLabel: string;
  image: { src: string; alt: string } | null;
};

/**
 * What the company does (the design's services section, `#services`): the head (the title and the
 * link to every service) in a panel with the header's dark tone and blur, as wide as the cards, then
 * the visible services (managed in the admin) as dark glass cards, each opening its details. On
 * large screens the section grows with the screen. `texts`: the texts from the database;
 * without them, the built-in texts.
 */
export async function ServicesOverview({ texts }: { texts?: ServicesOverviewTexts } = {}) {
  const { t, locale } = await getT("home");
  const services = await getServices(locale);

  if (!services.length) return null;
  // The section photo (texts.image) and its short line (texts.lead) stay editable in the admin but
  // are not drawn in this design: the head holds only the title and the link.
  const { eyebrow, title, linkLabel } = texts ?? {
    eyebrow: t("services.eyebrow"),
    title: t("services.title"),
    linkLabel: t("services.link"),
  };

  const rows = balancedRows(services.length);

  return (
    <section id="services" className="scroll-mt-[4.375rem]" aria-labelledby="services-title">
      <div className="mx-auto max-w-[77.5rem] px-[5vw] py-[4.375rem] min-[1600px]:max-w-[92rem] min-[1600px]:py-[5.5rem] min-[2200px]:max-w-[118rem] min-[2200px]:py-[7rem]">
        {/* Only the head has the header's background: the same dark tone and blur, framed like the cards. */}
        <div className="services-head on-dark mb-[1.125rem] rounded-[12px] border border-[rgb(181_151_91/0.3)] bg-[rgb(40_40_38/0.62)] px-[1.375rem] pt-1 pb-[1.125rem] text-white backdrop-blur-[8px] min-[1600px]:mb-6 min-[1600px]:px-8 min-[1600px]:pb-7 min-[2200px]:mb-8">
          <SectionHead
            titleId="services-title"
            eyebrow={eyebrow || undefined}
            title={title}
            link={linkLabel ? { label: linkLabel, href: "/services" } : null}
            rule={false}
            linkSize="lg"
          />
        </div>
        <ServiceGrid
          rows={rows}
          services={services.map((s) => ({ id: s.id, slug: s.slug, title: s.title, summary: s.summary, features: s.features ?? [] }))}
        />
      </div>
    </section>
  );
}
