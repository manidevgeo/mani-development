import { SectionHead } from "@/components/sections/SectionHead";
import { ServiceGrid } from "@/components/sections/home/ServiceGrid";
import { SERVICES_CONTAINER, SERVICES_HEAD } from "@/components/sections/home/services-head";
import { sectionTexts } from "@/components/sections/texts";
import { LiveSlot } from "@/components/site-edit/SiteEdit";
import { getT } from "@/i18n/server";
import { getServices } from "@/lib/public-api";
import { balancedRows } from "@/lib/service-rows";
import type { ElementStyles } from "@/lib/style";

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
 * the visible services (managed in the admin) as dark glass cards, each leading to its own page. On
 * large screens the section grows with the screen. `texts`: the texts from the database;
 * without them, the built-in texts.
 */
export async function ServicesOverview({ texts, elements, slot = "services" }: { texts?: ServicesOverviewTexts; elements?: ElementStyles; /** The section's id, for the live editor. */ slot?: string } = {}) {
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

  const x = sectionTexts(elements);
  const rows = balancedRows(services.length);

  return (
    <section id="services" className="scroll-mt-[4.375rem]" aria-labelledby="services-title">
      <div className={SERVICES_CONTAINER}>
        {/* Only the head has the header's background: the same dark tone and blur, framed like the cards. */}
        <div {...x.box("panel", { label: "Panel" })} className={SERVICES_HEAD}>
          {x.fill("panel", <SectionHead
            titleId="services-title"
            eyebrow={eyebrow && x.text("eyebrow", eyebrow, { label: "Small line above the title" })}
            title={x.text("title", title, { label: "Title" })}
            link={linkLabel ? { label: linkLabel, href: "/services", text: elements?.linkLabel && x.text("linkLabel", linkLabel, { label: "Link label" }) } : null}
            rule={false}
            linkSize="lg"
          />)}
        </div>
        <LiveSlot id={slot} type="servicesOverview">
          <ServiceGrid
            rows={rows}
            services={services.map((s) => ({ id: s.id, slug: s.slug, title: s.title, summary: s.summary }))}
          />
        </LiveSlot>
      </div>
    </section>
  );
}
