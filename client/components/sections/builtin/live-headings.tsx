// The live editor's view of a live section (team, services overview, featured projects,
// testimonials, reviews, slides, projects, contact): its own texts, editable in place and laid out as the website lays
// them out (the gold-ruled section head, dark glass panels), beside a placeholder for the items that
// come from the admin's lists. The website draws these sections with
// components/sections/builtin/live.tsx instead. Plain functions (no hooks).
import type { ReactNode } from "react";
import type { TextEditing } from "@/components/live-edit/TextEditing";
import type { PublicBlock } from "@/lib/api";
import { cx } from "@/lib/format";
import { EYEBROW_FIELD } from "./content";

const TITLE = { label: "Title", maxLength: 150 };

/**
 * The website's section head (components/sections/SectionHead.tsx) with editable texts: the gold rule
 * across the width, then the title, a short line and a "see all" link spread apart. The link is
 * drawn as text, so nothing leaves the editor.
 */
function Head({ eyebrow, title, lead, link }: { eyebrow?: ReactNode; title: ReactNode; lead?: ReactNode; link?: ReactNode }) {
  return (
    <div className="sec-rule mb-8 flex w-full flex-wrap items-center justify-between gap-6">
      <div className="min-w-0">
        {eyebrow && <p className="t-eyebrow mt-4 text-muted">{eyebrow}</p>}
        <h2 className={cx("t-h2", eyebrow ? "mt-2" : "mt-[1.125rem]")}>{title}</h2>
      </div>
      {lead && <p className="mt-[1.125rem] max-w-[21.25rem] text-ink-soft">{lead}</p>}
      {link && (
        <span className="mt-[1.125rem] border-b border-gold pb-[3px] text-[0.8125rem] text-accent-fg">
          {link} <span aria-hidden className="inline-block rtl:-scale-x-100">→</span>
        </span>
      )}
    </div>
  );
}

/** A live section's texts, editable, around `placeholder` (the note standing in for its items). */
export function LiveHeadings({ block, ed, placeholder }: { block: PublicBlock; ed: TextEditing; placeholder: ReactNode }): ReactNode {
  switch (block.type) {
    case "team":
      return (
        <div className="shell max-w-[77.5rem] py-[clamp(3rem,7vw,5rem)]">
          <Head eyebrow={ed.text("eyebrow", EYEBROW_FIELD)} title={ed.text("title", TITLE)} />
          {placeholder}
        </div>
      );
    case "servicesOverview":
      // The section's photo is not part of this design, so it isn't shown (the form keeps it).
      return (
        <div className="mx-auto max-w-[77.5rem] px-[5vw] py-[4.375rem]">
          <Head
            eyebrow={ed.text("eyebrow", EYEBROW_FIELD)}
            title={ed.text("title", TITLE)}
            lead={ed.text("lead", { label: "Short intro", placeholder: "Short intro (optional)", maxLength: 400, multiline: true })}
            link={ed.text("linkLabel", { label: "Link label", placeholder: "Link label (optional)", maxLength: 60 })}
          />
          {placeholder}
        </div>
      );
    case "featuredProjects":
      return (
        <div className="py-[clamp(3.5rem,6vw,4.5rem)]">
          <div className="shell max-w-[77.5rem]">
            <Head eyebrow={ed.text("eyebrow", EYEBROW_FIELD)} title={ed.text("title", TITLE)} />
            {placeholder}
          </div>
        </div>
      );
    case "testimonials":
      // The website shows this text as the section's title (empty: "What clients say").
      return (
        <div className="py-[clamp(3.5rem,6vw,4.5rem)]">
          <div className="shell max-w-[77.5rem]">
            <Head title={ed.text("eyebrow", { label: "Title", placeholder: "Title (optional: “What clients say”)", maxLength: 80 })} />
            <div className="glass px-[clamp(1.5rem,4vw,3.5rem)] py-[clamp(1.75rem,4vw,3rem)]">{placeholder}</div>
          </div>
        </div>
      );
    case "reviews":
      return (
        <div className="py-[clamp(3.5rem,6vw,4.5rem)]">
          <div className="shell sec-rule grid max-w-[77.5rem] gap-10 pt-[1.125rem] lg:grid-cols-12 lg:gap-x-10">
            <h2 className="t-h2 lg:col-span-4">{ed.text("title", TITLE)}</h2>
            <div className="min-w-0 lg:col-span-8">{placeholder}</div>
          </div>
        </div>
      );
    case "contact":
      // The details label is the details panel's accessible name, never shown: edited in the side panel.
      return (
        <div className="shell grid max-w-[77.5rem] gap-[1.125rem] pt-2 pb-[clamp(3rem,7vw,5rem)] lg:grid-cols-12">
          <div className="glass p-6 sm:p-7 lg:order-last lg:col-span-5">{placeholder}</div>
          <div className="glass p-6 sm:p-8 lg:col-span-7 lg:row-start-1">
            <h2 className="mb-6 inline-block border-b border-gold pb-2.5 text-[1.3rem] font-semibold [&:lang(ka)]:font-normal">
              {ed.text("formTitle", { label: "Form title", maxLength: 150 })}
            </h2>
          </div>
        </div>
      );
    default:
      // Slides, the services list and the project list have no texts of their own.
      return <div className="shell max-w-[77.5rem]">{placeholder}</div>;
  }
}
