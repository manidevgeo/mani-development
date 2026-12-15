"use client";

import type { ReactNode } from "react";
import { Phone } from "lucide-react";
import { usePathname } from "next/navigation";
import { MessengerIcon, WhatsAppIcon } from "@/components/brand/ChannelIcons";
import { SocialIcon } from "@/components/brand/SocialIcons";
import { ContactLink } from "@/components/contact/ContactLink";
import { useLocalePath, useTranslation } from "@/i18n/client";
import { formatPhone } from "@/lib/contact";
import { cx } from "@/lib/format";
import { contactHref, socialLinks } from "@/lib/public-types";
import { useSiteSettings } from "./SiteSettings";

// Round gold buttons with white icons (redesign 2026-12).
const circle = "peer fab";

/**
 * Phone, WhatsApp and Messenger buttons fixed to every public page: at the right edge, half-way down,
 * on wide screens, and in the bottom-right corner on phones. Under them, on wide screens only (on a
 * phone the column would cover the page), Facebook, Instagram, LinkedIn and Behance. Each one appears
 * only when its number, username or link is filled in under Admin → Settings. The Contact page lists the same channels in its
 * own content, so the buttons stay off it rather than cover its map.
 */
export function FloatingContact() {
  const { t } = useTranslation("common");
  const { t: tc } = useTranslation("contact");
  const settings = useSiteSettings();
  const onContactPage = useLocalePath(usePathname()) === "/contact";
  const whatsapp = contactHref("whatsapp", settings);
  const socials = socialLinks(settings);

  const channels = [
    {
      key: "phone" as const,
      name: "Phone",
      label: t("header.call", { phone: formatPhone(settings.phone) }),
      icon: <Phone aria-hidden className="size-[1.35rem]" strokeWidth={1.75} />,
      href: contactHref("phone", settings),
      external: false,
    },
    {
      key: "whatsapp" as const,
      name: "WhatsApp",
      label: t("chat.whatsapp"),
      icon: <WhatsAppIcon className="size-[1.4rem]" strokeWidth={1.75} />,
      href: whatsapp && `${whatsapp}?text=${encodeURIComponent(tc("actions.whatsappMessage", { company: settings.companyName }))}`,
      external: true,
    },
    {
      key: "messenger" as const,
      name: "Messenger",
      label: t("chat.messenger"),
      icon: <MessengerIcon className="size-[1.4rem]" strokeWidth={1.75} />,
      href: contactHref("messenger", settings),
      external: true,
    },
  ];

  if (onContactPage) return null;
  if (!channels.some((c) => c.href) && !socials.some((x) => x.href) && process.env.NODE_ENV !== "development") return null;

  return (
    <aside
      aria-label={t("chat.region")}
      className="fixed end-[max(1rem,env(safe-area-inset-right))] bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex flex-col gap-2.5 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2"
    >
      {channels.map((c) => (
        <Item key={c.key} tooltip={c.label}>
          {c.href ? (
            <ContactLink channel={c.key} href={c.href} aria-label={c.external ? `${c.label} ${t("a11y.opensInNewTab")}` : c.label} className={circle}>
              {c.icon}
            </ContactLink>
          ) : process.env.NODE_ENV === "development" ? (
            // Dev-only placeholder for a channel with no destination yet.
            <span
              title={`Not configured: set ${c.name} in Admin → Settings (hidden in production builds).`}
              className={cx(circle, "opacity-40")}
            >
              {c.icon}
            </span>
          ) : null}
        </Item>
      ))}
      {socials.map((x) => (
        <Item key={x.network} tooltip={x.name} className="max-sm:hidden">
          {x.href ? (
            <a href={x.href} target="_blank" rel="noopener noreferrer" aria-label={`${x.name} ${t("a11y.opensInNewTab")}`} className={circle}>
              <SocialIcon network={x.network} className="size-[1.3rem]" strokeWidth={1.75} />
            </a>
          ) : process.env.NODE_ENV === "development" ? (
            // Dev-only placeholder, at full strength so the column can be judged: no link yet.
            <span title={`Not configured: set ${x.name} in Admin → Settings → Social links (hidden in production builds).`} className={circle}>
              <SocialIcon network={x.network} className="size-[1.3rem]" strokeWidth={1.75} />
            </span>
          ) : null}
        </Item>
      ))}
    </aside>
  );
}

/** Wraps a button with a label that slides out on hover or keyboard focus (pointer devices only). */
function Item({ tooltip, className, children }: { tooltip: string; className?: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <div className={cx("relative flex items-center justify-end", className)}>
      {children}
      <span
        aria-hidden
        className="pointer-events-none absolute end-full me-3 translate-x-1 rtl:-translate-x-1 rounded-sm bg-ink px-2.5 py-1.5 text-[0.8rem] whitespace-nowrap text-paper opacity-0 transition-[opacity,transform] duration-200 peer-hover:translate-x-0 rtl:peer-hover:translate-x-0 peer-hover:opacity-100 peer-focus-visible:translate-x-0 rtl:peer-focus-visible:translate-x-0 peer-focus-visible:opacity-100 max-[480px]:hidden"
      >
        {tooltip}
      </span>
    </div>
  );
}
