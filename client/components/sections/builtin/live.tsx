// Live sections: their items come from the admin's own lists (team members, services, slides,
// projects, testimonials, reviews, the project list, and the contact details and form). Server components that read the API, so only the website
// renders them (never the live editor, which shows a placeholder card instead). Passed to
// <PageBlocks live={renderLive}>.
import type { ReactNode } from "react";
import { ContactChannels } from "@/components/contact/ContactChannels";
import { ContactDetails } from "@/components/sections/ContactDetails";
import { ContactForm } from "@/components/sections/ContactForm";
import { OfficeMap } from "@/components/sections/OfficeMap";
import { ProjectsExplorer } from "@/components/sections/ProjectsExplorer";
import { ServicesList } from "@/components/sections/ServicesList";
import { TeamGrid } from "@/components/sections/TeamGrid";
import { sectionPhoto } from "@/components/sections/builtin/content";
import { FeaturedProjects, pickFeatured } from "@/components/sections/home/FeaturedProjects";
import { Reviews } from "@/components/sections/home/Reviews";
import { ServicesOverview } from "@/components/sections/home/ServicesOverview";
import { Slider } from "@/components/sections/home/Slider";
import { Testimonials } from "@/components/sections/home/Testimonials";
import { getLocale } from "@/i18n/server";
import type { SectionBand } from "@/components/sections/PageBlocks";
import type { PublicBlock } from "@/lib/api";
import { fetchPage, getContactForm, getProjects, getReviews, getServices, getSlides, getTeam, getTestimonials } from "@/lib/public-api";

type Of<T extends PublicBlock["type"]> = Extract<PublicBlock, { type: T }>;

/** The website's rendering of a live section, inside its band; null for any other type. */
export function renderLive(block: PublicBlock, band: SectionBand): ReactNode {
  switch (block.type) {
    case "team":
      return (
        <TeamSection eyebrow={block.eyebrow} title={block.title} band={band} />
      );
    case "servicesList":
      // The list says so itself when there are no services yet.
      return (
        <section className={band.className} style={band.style}>
          <ServicesList />
        </section>
      );
    case "slider":
      return <SliderSection band={band} />;
    case "servicesOverview":
      return <ServicesOverviewSection block={block} band={band} />;
    case "featuredProjects":
      return <FeaturedProjectsSection block={block} band={band} />;
    case "testimonials":
      return <TestimonialsSection block={block} band={band} />;
    case "reviews":
      return <ReviewsSection block={block} band={band} />;
    case "projectsExplorer":
      return <ProjectsExplorerSection band={band} />;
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
async function SliderSection({ band }: { band: SectionBand }) {
  const slides = await getSlides(await getLocale());
  if (!slides.length) return null;
  return (
    <section className={band.className} style={band.style}>
      <Slider slides={slides} />
    </section>
  );
}

/**
 * What the company offers, each service linking to its detail on /services, followed by how it
 * works: the Services page's numbered steps section, read from that page (cached), so the process
 * is told the same way on both pages. Left out when the Services page has no such section.
 */
async function ServicesOverviewSection({ block, band }: { block: Of<"servicesOverview">; band: SectionBand }) {
  const locale = await getLocale();
  if (!(await getServices(locale)).length) return null;
  const image = sectionPhoto(block.image, block.imageKey, block.imageAlt);
  const steps = (await fetchPage("services", locale))?.blocks.find((b): b is Of<"steps"> => b.type === "steps" && b.marker === "number");
  return (
    <section className={band.className} style={band.style}>
      <ServicesOverview
        texts={{ eyebrow: block.eyebrow, title: block.title, lead: block.lead, linkLabel: block.linkLabel, image }}
        process={steps ? { eyebrow: steps.eyebrow, title: steps.title, items: steps.items } : null}
      />
    </section>
  );
}

/** The featured projects, topped up with private houses. */
async function FeaturedProjectsSection({ block, band }: { block: Of<"featuredProjects">; band: SectionBand }) {
  if (!pickFeatured(await getProjects(await getLocale())).length) return null;
  return (
    <section className={band.className} style={band.style}>
      <FeaturedProjects texts={{ eyebrow: block.eyebrow, title: block.title }} />
    </section>
  );
}

/** What clients say, one quote at a time. */
async function TestimonialsSection({ block, band }: { block: Of<"testimonials">; band: SectionBand }) {
  const items = await getTestimonials(await getLocale());
  if (!items.length) return null;
  return (
    <section className={band.className} style={band.style}>
      <Testimonials items={items} eyebrow={block.eyebrow} />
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
      <Reviews title={block.title} items={reviews.map((r) => ({ ...r, dateText: reviewDate.format(new Date(r.createdAt)) }))} />
    </section>
  );
}

// Projects and Contact.

/** The project list with its filters. Read on the server (cached), so the list is in the first HTML. */
async function ProjectsExplorerSection({ band }: { band: SectionBand }) {
  const projects = await getProjects(await getLocale());
  return (
    <section className={band.className} style={band.style}>
      <ProjectsExplorer initialProjects={projects} />
    </section>
  );
}

/** The contact details, channels and map beside the form. The form's fields are the admin's (Inquiries › Contact form). */
async function ContactSection({ block, band }: { block: Of<"contact">; band: SectionBand }) {
  const form = await getContactForm(await getLocale());
  return (
    <section className={band.className} style={band.style}>
      <section className="shell grid gap-12 pb-[clamp(4rem,9vw,7rem)] lg:grid-cols-12 lg:gap-14">
        {/* Direct details come first on small screens, where calling is often quicker than a form. */}
        <aside className="space-y-8 lg:order-last lg:col-span-4 lg:col-start-9" aria-label={block.detailsLabel || undefined}>
          <ContactDetails />
          <ContactChannels />
          <OfficeMap />
        </aside>
        <div className="lg:col-span-7 lg:row-start-1">
          <h2 className="t-h3 mb-6">{block.formTitle}</h2>
          <ContactForm fields={form?.fields} settings={form?.settings ?? undefined} />
        </div>
      </section>
    </section>
  );
}

/** The people (About › Team). Left out entirely, band and all, when nobody is listed. */
async function TeamSection({
  eyebrow,
  title,
  band,
}: {
  eyebrow: string;
  title: string;
  band: SectionBand;
}) {
  const locale = await getLocale();
  if ((await getTeam(locale)).length === 0) return null;
  return (
    <section className={band.className} style={band.style}>
      <div className="shell py-[clamp(4rem,9vw,7rem)]">
        <div className="mb-12 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            {eyebrow && <p className="t-eyebrow text-muted">{eyebrow}</p>}
            <h2 className={eyebrow ? "t-h2 mt-4" : "t-h2"}>{title}</h2>
          </div>
        </div>
        <TeamGrid />
      </div>
    </section>
  );
}
