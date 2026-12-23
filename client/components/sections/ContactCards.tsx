import { ArrowUpRight, Clock, Mail, MapPin, Phone, Share2, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ContactLink } from "@/components/contact/ContactLink";
import { SocialButtons } from "@/components/contact/SocialButtons";
import { getT } from "@/i18n/server";
import { formatPhone, mapsHref } from "@/lib/contact";
import { cx } from "@/lib/format";
import { getSettings } from "@/lib/public-api";
import { contactHref, socialLinks, type ContactChannel } from "@/lib/public-types";

const CARD = "glass on-dark flex h-full flex-col p-[1.625rem]";

/**
 * How to reach the company (the Contact page), in the same dark glass cards as the services: phone,
 * email, address, hours and the social profiles. The whole card is the link. The details come from
 * Admin › Settings; anything not filled in is left out.
 */
export async function ContactCards({ label }: { label?: string }) {
  const { t, locale } = await getT("contact");
  const { t: tc } = await getT("common");
  const s = await getSettings(locale);
  const map = mapsHref(s);
  const cards: { icon: LucideIcon; label: string; value: ReactNode; channel?: ContactChannel; href?: string | null }[] = [
    // Numbers and addresses read left to right in every language (Hebrew too).
    ...(s.phone ? [{ icon: Phone, label: t("details.phone"), value: <bdi dir="ltr" className="tabular-nums">{formatPhone(s.phone)}</bdi>, channel: "phone" as const, href: contactHref("phone", s) }] : []),
    ...(s.email ? [{ icon: Mail, label: t("details.email"), value: <bdi dir="ltr" className="wrap-anywhere">{s.email}</bdi>, channel: "email" as const, href: contactHref("email", s) }] : []),
    ...(s.address ? [{ icon: MapPin, label: t("details.studio"), value: s.address, channel: "map" as const, href: map }] : []),
    ...(s.hours ? [{ icon: Clock, label: t("details.hours"), value: s.hours }] : []),
  ];
  const follow = socialLinks(s).some((x) => x.href);
  const count = cards.length + (follow ? 1 : 0);
  if (!count) return null;

  return (
    <ul
      aria-label={label || t("channels.label")}
      className={cx(
        "grid gap-[1.125rem]",
        count > 1 && "min-[701px]:grid-cols-2",
        count === 3 && "min-[701px]:grid-cols-3",
        count === 4 && "min-[1001px]:grid-cols-4",
        count > 4 && "min-[1001px]:grid-cols-3",
      )}
    >
      {cards.map((c) => {
        const body = (
          <>
            <span className="flex items-start justify-between">
              <c.icon aria-hidden strokeWidth={1.4} className="size-9 text-gold" />
              {c.channel === "map" && c.href && <ArrowUpRight aria-hidden className="size-4 text-gold rtl:-scale-x-100" />}
            </span>
            <h2 className="mt-4 text-[1.125rem] leading-[1.15] font-bold text-white">{c.label}</h2>
            <p className="mt-2 text-[#e6e2d8]">{c.value}</p>
          </>
        );
        return (
          <li key={c.label}>
            {c.href && c.channel ? (
              <ContactLink channel={c.channel} href={c.href} className={cx(CARD, "glass-hover")}>
                {body}
                {/^https?:/i.test(c.href) && <span className="sr-only"> {tc("a11y.opensInNewTab")}</span>}
              </ContactLink>
            ) : (
              <div className={CARD}>{body}</div>
            )}
          </li>
        );
      })}
      {follow && (
        <li className={CARD}>
          <Share2 aria-hidden strokeWidth={1.4} className="size-9 text-gold" />
          <h2 className="mt-4 text-[1.125rem] leading-[1.15] font-bold text-white">{tc("footer.follow")}</h2>
          <SocialButtons className="mt-3 flex flex-wrap gap-2.5" />
        </li>
      )}
    </ul>
  );
}
