import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import { ContactLink } from "@/components/contact/ContactLink";
import { SocialButtons } from "@/components/contact/SocialButtons";
import { sectionTexts } from "@/components/sections/texts";
import { LocaleLink as Link } from "@/i18n/LocaleLink";
import { getT } from "@/i18n/server";
import { formatPhone, mapsHref } from "@/lib/contact";
import { contactGrid, defaultContactCards, linkFromText, type PublicContactCard } from "@/lib/contact-cards";
import { cx } from "@/lib/format";
import { getSettings } from "@/lib/public-api";
import { contactHref, socialLinks, type ContactChannel } from "@/lib/public-types";
import { isSafeHref } from "@/lib/richtext";
import type { ElementStyles } from "@/lib/style";

const CARD = "glass on-dark flex h-full flex-col p-[1.625rem]";

/** The channel a link is counted under in the analytics; null for links to other places. */
function channelOf(href: string, source: PublicContactCard["source"]): ContactChannel | null {
  if (/^tel:/i.test(href)) return "phone";
  if (/^mailto:/i.test(href)) return "email";
  return source === "address" && /^https?:/i.test(href) ? "map" : null;
}

/**
 * How to reach the company (the Contact page), in the same dark glass cards as the services. The
 * whole card is the link. `cards`: the ones set on the page (Admin › Pages › Contact); without them,
 * one per detail in Admin › Settings. A card from Settings shows its own title, text or link where the
 * admin wrote one, and what Settings has otherwise; with neither, it is left out.
 */
export async function ContactCards({ label, cards: chosen, elements }: { label?: string; cards?: PublicContactCard[] | null; elements?: ElementStyles }) {
  const { t, locale } = await getT("contact");
  const { t: tc } = await getT("common");
  const s = await getSettings(locale);
  const x = sectionTexts(elements);
  const hasSocial = socialLinks(s).some((x) => x.href);

  // What Settings has for a card: its usual title, the detail, and where it leads.
  const fromSettings = (source: PublicContactCard["source"]): { title: string; value: ReactNode; href: string | null } => {
    switch (source) {
      // Numbers and addresses read left to right in every language (Hebrew too).
      case "phone":
        return { title: t("details.phone"), value: s.phone && <bdi dir="ltr" className="tabular-nums">{formatPhone(s.phone)}</bdi>, href: contactHref("phone", s) };
      case "email":
        return { title: t("details.email"), value: s.email && <bdi dir="ltr" className="wrap-anywhere">{s.email}</bdi>, href: contactHref("email", s) };
      case "address":
        return { title: t("details.studio"), value: s.address, href: mapsHref(s) };
      case "hours":
        return { title: t("details.hours"), value: s.hours, href: null };
      case "social":
        return { title: tc("footer.follow"), value: hasSocial && <SocialButtons className="flex flex-wrap gap-2.5" />, href: null };
      case "custom":
        return { title: "", value: null, href: null };
    }
  };

  const cards = (chosen ?? defaultContactCards()).flatMap((c, i) => {
    const usual = fromSettings(c.source);
    if (c.source !== "custom" && !c.text && !usual.value) return [];
    const own = c.href && isSafeHref(c.href) ? c.href : null;
    return [
      {
        source: c.source,
        icon: c.icon,
        // The card's place in the saved list, which its look is known by.
        at: `cards.${i}`,
        title: c.title || usual.title,
        // Typed texts keep their line breaks; numbers in them still read left to right.
        text: c.text ? <bdi className="whitespace-pre-line wrap-anywhere">{c.text}</bdi> : c.source === "social" ? null : usual.value,
        // The profiles are links of their own, so that card is never one big link.
        social: c.source === "social" ? usual.value : null,
        href: c.source === "social" ? null : (own ?? linkFromText(c.source, c.text) ?? usual.href),
      },
    ];
  });
  if (!cards.length) return null;

  return (
    <ul aria-label={label || t("channels.label")} className={contactGrid(cards.length)}>
      {cards.map((c, i) => {
        const outside = !!c.href && /^https?:/i.test(c.href);
        const channel = c.href ? channelOf(c.href, c.source) : null;
        const className = cx(CARD, "glass-hover");
        const box = x.box(c.at, { label: "Card" });
        const body = x.fill(
          c.at,
          <>
            <span className="flex items-start justify-between">
              {x.icon(`${c.at}.icon`, c.icon, { fallback: "info", strokeWidth: 1.4, className: "size-9 text-gold" })}
              {outside && <ArrowUpRight aria-hidden className="size-4 text-gold rtl:-scale-x-100" />}
            </span>
            <h2 className="mt-4 text-[1.125rem] leading-[1.15] font-bold text-white">{x.text(`${c.at}.title`, c.title, { label: "Card title" })}</h2>
            {c.text && <p className="mt-2 text-[#e6e2d8]">{x.text(`${c.at}.text`, c.text, { label: "Card text" })}</p>}
            {c.social && <div className="mt-3">{c.social}</div>}
            {outside && <span className="sr-only"> {tc("a11y.opensInNewTab")}</span>}
          </>,
          { layout: "flex flex-col" },
        );
        return (
          <li key={i}>
            {!c.href ? (
              <div className={CARD} {...box}>{body}</div>
            ) : channel ? (
              <ContactLink channel={channel} href={c.href} className={className} {...box}>
                {body}
              </ContactLink>
            ) : outside ? (
              <a href={c.href} target="_blank" rel="noopener noreferrer" className={className} {...box}>
                {body}
              </a>
            ) : (
              <Link href={c.href} className={className} {...box}>
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
