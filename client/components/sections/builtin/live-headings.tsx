"use client";

// The live editor's view of a live section (team, services overview, testimonials, reviews, slides,
// contact): its own texts, editable in place, around the very items visitors see (`items`: what the
// website drew for the section, kept by <LiveSlot>, or a note when there are none). The website draws
// these sections with components/sections/builtin/live.tsx instead.
import type { ReactNode } from "react";
import type { TextEditing } from "@/components/live-edit/TextEditing";
import { SocialButtons } from "@/components/contact/SocialButtons";
import { useSiteSettings } from "@/components/layout/SiteSettings";
import { SERVICES_CONTAINER, SERVICES_HEAD } from "@/components/sections/home/services-head";
import { OfficeMap } from "@/components/sections/OfficeMap";
import { SectionHead } from "@/components/sections/SectionHead";
import { sectionTexts } from "@/components/sections/texts";
import { ButtonArrow, SectionEditProvider, UiText, useSiteBox } from "@/components/site-edit/SiteEdit";
import { buttonClass } from "@/components/ui/Button";
import { useTranslation } from "@/i18n/client";
import type { PublicBlock } from "@/lib/api";
import { formatPhone } from "@/lib/contact";
import { contactGrid } from "@/lib/contact-cards";
import { EYEBROW_FIELD } from "./content";

const TITLE = { label: "Title", maxLength: 150 };

/** A live section's texts, editable, around its `items`. */
export function LiveHeadings({ block, ed, items }: { block: PublicBlock; ed: TextEditing; items: ReactNode }): ReactNode {
  switch (block.type) {
    case "team":
      return (
        <div className="shell max-w-[77.5rem] py-[clamp(3rem,7vw,5rem)]">
          <SectionHead eyebrow={ed.text("eyebrow", EYEBROW_FIELD)} title={ed.text("title", TITLE)} />
          {items}
        </div>
      );
    case "servicesOverview":
      // The section's photo and short intro are not part of this design, so neither is shown (both are kept).
      return (
        <div className={SERVICES_CONTAINER}>
          <div {...ed.box("panel", "Panel")} className={SERVICES_HEAD}>
            {sectionTexts(undefined, ed).fill("panel", <SectionHead
              eyebrow={ed.text("eyebrow", EYEBROW_FIELD)}
              title={ed.text("title", TITLE)}
              link={{ label: "", href: "/services", text: ed.text("linkLabel", { label: "Link label", placeholder: "Link label (optional)", maxLength: 60 }) }}
              rule={false}
              linkSize="lg"
            />)}
          </div>
          {items}
        </div>
      );
    case "testimonials":
    case "reviews":
      // Their title stands inside what the website draws (<SectionText>), and becomes a field there.
      return <SectionEditProvider value={ed}>{items}</SectionEditProvider>;
    case "contact":
      return <LiveContact block={block} ed={ed} />;
    default:
      // Slides and the services list have no texts of their own besides their items'.
      return items;
  }
}

/** The Contact section with the cards' own texts as fields; what a card takes from Settings shows as it does to visitors. */
function LiveContact({ block, ed }: { block: Extract<PublicBlock, { type: "contact" }>; ed: TextEditing }) {
  const { t } = useTranslation("contact");
  const { t: tc } = useTranslation("common");
  const s = useSiteSettings();
  const box = useSiteBox();
  const x = sectionTexts(block.style?.elements, ed);
  const usual = {
    phone: { title: t("details.phone"), text: s.phone && formatPhone(s.phone) },
    email: { title: t("details.email"), text: s.email },
    address: { title: t("details.studio"), text: s.address },
    hours: { title: t("details.hours"), text: s.hours },
    social: { title: tc("footer.follow"), text: "" },
    custom: { title: "", text: "" },
  };
  return (
    <div className="mx-auto grid max-w-[77.5rem] gap-[1.125rem] px-[5vw] pb-[4.375rem]">
      {!!block.cards?.length && (
        <ul className={contactGrid(block.cards.length)}>
          {block.cards.map((c, i) => {
            const from = usual[c.source];
            return (
              <li key={i}>
                <div {...ed.box(`cards.${i}`, "Card")} className="glass on-dark flex h-full flex-col p-[1.625rem]">
                  {x.fill(`cards.${i}`, <>
                  {x.icon(`cards.${i}.icon`, c.icon, { fallback: "info", strokeWidth: 1.4, className: "size-9 text-gold" })}
                  <h2 className="mt-4 text-[1.125rem] leading-[1.15] font-bold text-white">
                    {ed.text(`cards.${i}.title`, { label: "Card title", placeholder: from.title || undefined, solid: !!from.title, maxLength: 80 })}
                  </h2>
                  <p className="mt-2 text-[#e6e2d8]">
                    {ed.text(`cards.${i}.text`, { label: "Card text", placeholder: from.text || "Short text (optional)", solid: !!from.text, maxLength: 300, multiline: true })}
                  </p>
                  {c.source === "social" && (
                    <div className="mt-3">
                      <SocialButtons className="flex flex-wrap gap-2.5" />
                    </div>
                  )}
                  </>, { layout: "flex flex-col" })}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {block.showMap !== false && <OfficeMap />}
      {block.showRequest !== false && (
        <div {...ed.box("request", "Request panel")} className="glass flex flex-wrap items-center justify-between gap-5 p-8 max-[520px]:p-6">
          {x.fill("request", <>
          <p className="max-w-[47.5rem] text-[1rem] leading-[1.55] text-[#e6e2d8]">{ed.text("formTitle", { label: "Line beside the request button", maxLength: 150 })}</p>
          <span {...box("box.request-button")} className={buttonClass("accent", "lg", "gap-3.5 max-sm:w-full")}>
            <UiText id="common:request.open" /> <ButtonArrow />
          </span>
          </>, { layout: "flex flex-wrap items-center justify-between gap-5", row: true })}
        </div>
      )}
    </div>
  );
}
