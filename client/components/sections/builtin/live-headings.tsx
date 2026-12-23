// The live editor's view of a live section (team, services overview, featured projects,
// testimonials, reviews, slides, projects, contact): its own texts, editable in place and laid out as the website lays
// them out (the gold-ruled section head, dark glass panels), beside a placeholder for the items that
// come from the admin's lists. The website draws these sections with
// components/sections/builtin/live.tsx instead. Plain functions (no hooks).
import type { ReactNode } from "react";
import type { TextEditing } from "@/components/live-edit/TextEditing";
import type { PublicBlock } from "@/lib/api";
import { CONTACT_CARD_ICON } from "@/components/contact/cardIcons";
import { contactGrid } from "@/lib/contact-cards";
import { cx } from "@/lib/format";
import { EYEBROW_FIELD } from "./content";

/** The usual titles of the contact cards, shown while a card has none of its own. */
const CARD_TITLE = { phone: "Phone", email: "Email", address: "Studio", hours: "Hours", social: "Follow", custom: "Card title" };

const TITLE = { label: "Title", maxLength: 150 };

/**
 * The website's section head (components/sections/SectionHead.tsx) with editable texts: the gold rule
 * across the width, then the title and a "see all" link spread apart. The link is
 * drawn as text, so nothing leaves the editor.
 */
function Head({ eyebrow, title, link }: { eyebrow?: ReactNode; title: ReactNode; link?: ReactNode }) {
  return (
    <div className="sec-rule mb-8 flex w-full flex-wrap items-center justify-between gap-6">
      <div className="min-w-0">
        {eyebrow && <p className="t-eyebrow mt-4 text-muted">{eyebrow}</p>}
        <h2 className={cx("t-h2", eyebrow ? "mt-2" : "mt-[1.125rem]")}>{title}</h2>
      </div>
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
      // The section's photo and short intro are not part of this design, so neither is shown (both are kept).
      return (
        <div className="mx-auto max-w-[77.5rem] px-[5vw] py-[4.375rem]">
          <Head
            eyebrow={ed.text("eyebrow", EYEBROW_FIELD)}
            title={ed.text("title", TITLE)}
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
        <div className="mx-auto grid max-w-[77.5rem] gap-[1.125rem] px-[5vw] pb-[4.375rem]">
          {!!block.cards?.length && (
            <ul className={contactGrid(block.cards.length)}>
              {block.cards.map((c, i) => {
                const Icon = CONTACT_CARD_ICON[c.icon];
                const own = c.source === "custom";
                return (
                  <li key={i} className="glass on-dark flex h-full flex-col p-[1.625rem]">
                    <Icon aria-hidden strokeWidth={1.4} className="size-9 text-gold" />
                    <h2 className="mt-4 text-[1.125rem] leading-[1.15] font-bold text-white">
                      {ed.text(`cards.${i}.title`, { label: "Card title", placeholder: CARD_TITLE[c.source], maxLength: 80 })}
                    </h2>
                    <p className="mt-2 text-[#e6e2d8]">
                      {ed.text(`cards.${i}.text`, { label: "Card text", placeholder: own ? "Short text (optional)" : "From Settings; type to replace it", maxLength: 300, multiline: true })}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
          {placeholder}
          {block.showRequest !== false && (
            <div className="glass p-8 max-[520px]:p-6">
              <p className="max-w-[47.5rem] text-[1rem] leading-[1.55] text-[#e6e2d8]">
                {ed.text("formTitle", { label: "Line beside the request button", maxLength: 150 })}
              </p>
            </div>
          )}
        </div>
      );
    default:
      // Slides, the services list and the project list have no texts of their own.
      return <div className="shell max-w-[77.5rem]">{placeholder}</div>;
  }
}
