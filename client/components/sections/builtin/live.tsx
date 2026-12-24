// Live sections: their items come from the admin's own lists (team members, services, slides,
// testimonials, reviews, and the contact details). Server components that read the API, so only the website
// renders them. What it draws is kept by <LiveSlot>, so the live editor shows the very same items. Passed to
// <PageBlocks live={renderLive}>.
import type { ReactNode } from "react";
import { ContactCards } from "@/components/sections/ContactCards";
import { OfficeMap } from "@/components/sections/OfficeMap";
import { ServicesList } from "@/components/sections/ServicesList";
import { TeamGrid } from "@/components/sections/TeamGrid";
import { SectionHead } from "@/components/sections/SectionHead";
import { EYEBROW_FIELD, sectionPhoto } from "@/components/sections/builtin/content";
import { Reviews } from "@/components/sections/home/Reviews";
import { ServicesOverview } from "@/components/sections/home/ServicesOverview";
import { Slider } from "@/components/sections/home/Slider";
import { Testimonials } from "@/components/sections/home/Testimonials";
import { sectionTexts } from "@/components/sections/texts";
import { ButtonArrow, LiveSlot, UiText } from "@/components/site-edit/SiteEdit";
import { ButtonLink } from "@/components/ui/Button";
import { getLocale } from "@/i18n/server";
import type { SectionBand } from "@/components/sections/PageBlocks";
import type { PublicBlock } from "@/lib/api";
import { getReviews, getServices, getSlides, getTeam, getTestimonials } from "@/lib/public-api";
import { REQUEST_HREF } from "@/lib/request";

type Of<T extends PublicBlock["type"]> = Extract<PublicBlock, { type: T }>;

/** The website's rendering of a live section, inside its band; null for any other type. */
export function renderLive(block: PublicBlock, band: SectionBand): ReactNode {
  switch (block.type) {
    case "team":
      return (
        <TeamSection block={block} band={band} />
      );
    case "servicesList":
      // The list says so itself when there are no services yet.
      return (
        <section className={band.className} style={band.style}>
          <LiveSlot id={block.id} type={block.type}>
            <ServicesList />
          </LiveSlot>
        </section>
      );
    case "slider":
      return <SliderSection block={block} band={band} />;
    case "servicesOverview":
      return <ServicesOverviewSection block={block} band={band} />;
    case "testimonials":
      return <TestimonialsSection block={block} band={band} />;
    case "reviews":
      return <ReviewsSection block={block} band={band} />;
    // The website has no projects any more: a page saved with one of these shows nothing for it.
    case "featuredProjects":
    case "projectsExplorer":
      return null;
    case "contact":
      return <ContactSection block={block} band={band} />;
    default:
      return null;
  }
}

// Home's live sections. Each is left out entirely, band and all, when its list is empty (reviews
// excepted: their empty state invites the first one). The lists are cached (lib/public-api.ts), so
// reading one here and again inside the section costs nothing.

/** The admin's slides (Home › Slider). Below the hero, so its photos load lazily. */
async function SliderSection({ block, band }: { block: Of<"slider">; band: SectionBand }) {
  const slides = await getSlides(await getLocale());
  if (!slides.length) return null;
  return (
    <section className={band.className} style={band.style}>
      <LiveSlot id={block.id} type={block.type}>
        <Slider slides={slides} />
      </LiveSlot>
    </section>
  );
}

/** What the company offers (the design's service cards, each leading to its own page). */
async function ServicesOverviewSection({ block, band }: { block: Of<"servicesOverview">; band: SectionBand }) {
  const locale = await getLocale();
  if (!(await getServices(locale)).length) return null;
  const image = sectionPhoto(block.image, block.imageKey, block.imageAlt);
  return (
    <section className={band.className} style={band.style}>
      <ServicesOverview
        slot={block.id}
        elements={block.style?.elements}
        texts={{ eyebrow: block.eyebrow, title: block.title, lead: block.lead, linkLabel: block.linkLabel, image }}
      />
    </section>
  );
}

/** What clients say, one quote at a time. */
async function TestimonialsSection({ block, band }: { block: Of<"testimonials">; band: SectionBand }) {
  const items = await getTestimonials(await getLocale());
  if (!items.length) return null;
  return (
    <section className={band.className} style={band.style}>
      <LiveSlot id={block.id} type={block.type}>
        <Testimonials items={items} eyebrow={block.eyebrow} elements={block.style?.elements} />
      </LiveSlot>
    </section>
  );
}

/** Visitor reviews, with the form to write one; shown even when there are none yet. */
async function ReviewsSection({ block, band }: { block: Of<"reviews">; band: SectionBand }) {
  const locale = await getLocale();
  const reviews = await getReviews();
  // Written out here, on the server: some browsers have no Georgian month names, and would print a
  // different text than the server. Fixed time zone so every visitor sees the same month.
  const reviewDate = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "Asia/Tbilisi" });
  return (
    <section className={band.className} style={band.style}>
      <LiveSlot id={block.id} type={block.type}>
        <Reviews title={block.title} elements={block.style?.elements} items={reviews.map((r) => ({ ...r, dateText: reviewDate.format(new Date(r.createdAt)) }))} />
      </LiveSlot>
    </section>
  );
}

/**
 * The Contact page, as plain as About and Services: the ways to reach the company as cards, the office
 * on the map, and one line with the button that opens the request form (as on About). The admin edits the cards and may leave out
 * the map or the line.
 */
async function ContactSection({ block, band }: { block: Of<"contact">; band: SectionBand }) {
  const x = sectionTexts(block.style?.elements);
  return (
    <section className={band.className} style={band.style}>
      <div className="mx-auto grid max-w-[77.5rem] gap-[1.125rem] px-[5vw] pb-[4.375rem]">
        <ContactCards label={block.detailsLabel} cards={block.cards} elements={block.style?.elements} />
        {block.showMap !== false && <OfficeMap />}
        {block.showRequest !== false && (
          <div {...x.box("request", { label: "Request panel" })} className="glass flex flex-wrap items-center justify-between gap-5 p-8 max-[520px]:p-6">
            <p className="max-w-[47.5rem] text-[1rem] leading-[1.55] text-[#e6e2d8]">{x.text("formTitle", block.formTitle, { label: "Line beside the request button" })}</p>
            <ButtonLink href={REQUEST_HREF} variant="accent" size="lg" className="gap-3.5 max-sm:w-full">
              <UiText id="common:request.open" /> <ButtonArrow />
            </ButtonLink>
          </div>
        )}
      </div>
    </section>
  );
}

/** The people (About › Team). Left out entirely, band and all, when nobody is listed. */
async function TeamSection({ block, band }: { block: Of<"team">; band: SectionBand }) {
  const locale = await getLocale();
  if ((await getTeam(locale)).length === 0) return null;
  const x = sectionTexts(block.style?.elements);
  return (
    <section className={band.className} style={band.style}>
      <div className="shell max-w-[77.5rem] py-[clamp(3rem,7vw,5rem)]">
        <SectionHead eyebrow={block.eyebrow && x.text("eyebrow", block.eyebrow, EYEBROW_FIELD)} title={x.text("title", block.title, { label: "Title" })} />
        <LiveSlot id={block.id} type={block.type}>
          <TeamGrid />
        </LiveSlot>
      </div>
    </section>
  );
}
