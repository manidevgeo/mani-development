// The live editor's view of a live section (team, services overview, featured projects,
// testimonials, reviews, slides, projects, contact): its own texts, editable in place and laid out as the website lays
// them out, beside a placeholder for the items that come from the admin's lists. The website draws
// these sections with components/sections/builtin/live.tsx instead. Plain functions (no hooks).
import type { ReactNode } from "react";
import type { TextEditing } from "@/components/live-edit/TextEditing";
import { textLinkClass } from "@/components/ui/Button";
import { Img } from "@/components/ui/Img";
import type { PublicBlock } from "@/lib/api";
import { EYEBROW_FIELD, sectionPhoto } from "./content";

const TITLE = { label: "Title", maxLength: 150 };

/** A live section's texts, editable, around `placeholder` (the note standing in for its items). */
export function LiveHeadings({ block, ed, placeholder }: { block: PublicBlock; ed: TextEditing; placeholder: ReactNode }): ReactNode {
  switch (block.type) {
    case "team":
      return (
        <div className="shell py-[clamp(4rem,9vw,7rem)]">
          <div className="mb-12">
            <p className="t-eyebrow text-muted">{ed.text("eyebrow", EYEBROW_FIELD)}</p>
            <h2 className="t-h2 mt-4">{ed.text("title", TITLE)}</h2>
          </div>
          {placeholder}
        </div>
      );
    case "servicesOverview": {
      const image = sectionPhoto(block.image, block.imageKey, block.imageAlt);
      return (
        <div className="border-t border-line py-[clamp(4rem,9vw,7rem)]">
          <div className="shell grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="t-eyebrow text-muted">{ed.text("eyebrow", EYEBROW_FIELD)}</p>
              <h2 className="t-h2 mt-4 max-w-[16ch]">{ed.text("title", TITLE)}</h2>
              <p className="mt-5 max-w-md leading-relaxed text-ink-soft">
                {ed.text("lead", { label: "Short intro", placeholder: "Short intro (optional)", maxLength: 400, multiline: true })}
              </p>
              {image && (
                <div className="relative mt-10 hidden aspect-[4/3] overflow-hidden lg:block">
                  <Img src={image.src} alt={image.alt} sizes="38vw" />
                </div>
              )}
            </div>
            <div className="lg:col-span-7">
              {placeholder}
              <span className={textLinkClass("mt-10")}>{ed.text("linkLabel", { label: "Link label", placeholder: "Link label (optional)", maxLength: 60 })}</span>
            </div>
          </div>
        </div>
      );
    }
    case "featuredProjects":
      return (
        <div className="surface-night py-[clamp(4.5rem,10vw,8rem)]">
          <div className="shell">
            <p className="t-eyebrow text-muted">{ed.text("eyebrow", EYEBROW_FIELD)}</p>
            <h2 className="t-h2 mt-4 max-w-[18ch]">{ed.text("title", TITLE)}</h2>
            <hr className="rule-gold mt-7 w-24" />
            <div className="mt-10 md:mt-14">{placeholder}</div>
          </div>
        </div>
      );
    case "testimonials":
      return (
        <div className="border-t border-line py-[clamp(4rem,9vw,7rem)]">
          <div className="shell grid gap-8 lg:grid-cols-12 lg:gap-x-10">
            <p className="t-eyebrow text-muted lg:col-span-3">
              {ed.text("eyebrow", { label: "Small line above the testimonials", placeholder: "Small line above the testimonials (optional)", maxLength: 80 })}
            </p>
            <div className="lg:col-span-9">{placeholder}</div>
          </div>
        </div>
      );
    case "reviews":
      return (
        <div className="border-t border-line py-[clamp(4rem,9vw,7rem)]">
          <div className="shell grid gap-10 lg:grid-cols-12 lg:gap-x-10">
            <h2 className="t-h2 lg:col-span-4">{ed.text("title", TITLE)}</h2>
            <div className="min-w-0 lg:col-span-8">{placeholder}</div>
          </div>
        </div>
      );
    case "contact":
      // The details label is the details column's accessible name, never shown: edited in the side panel.
      return (
        <div className="shell grid gap-12 pb-[clamp(4rem,9vw,7rem)] lg:grid-cols-12 lg:gap-14">
          <div className="lg:order-last lg:col-span-4 lg:col-start-9">{placeholder}</div>
          <div className="lg:col-span-7 lg:row-start-1">
            <h2 className="t-h3 mb-6">{ed.text("formTitle", { label: "Form title", maxLength: 150 })}</h2>
          </div>
        </div>
      );
    default:
      // Slides, the services list and the project list have no texts of their own.
      return <div className="shell">{placeholder}</div>;
  }
}
