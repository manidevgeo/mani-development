"use client";

import type { ReactNode } from "react";
import { ContactLink } from "@/components/contact/ContactLink";
import { SiteIcon, useSiteBox } from "@/components/site-edit/SiteEdit";
import { useTranslation } from "@/i18n/client";
import { formatPhone } from "@/lib/contact";
import { cx } from "@/lib/format";
import { contactHref } from "@/lib/public-types";
import { useSiteSettings } from "./SiteSettings";

// Round gold buttons with white icons (redesign 2026-12).
const circle = "peer fab";

/**
 * Phone, WhatsApp and Messenger buttons fixed to every public page: at the right edge, half-way down,
 * on wide screens, and in the bottom-right corner on phones. Each does one thing: the phone button
 * calls. Its name slides out beside it on hover. Each one appears only when its number or username is
 * filled in under Admin → Settings. The social profiles sit in the home page's contact card and on the
 * Contact page.
 */
export function FloatingContact() {
  const { t } = useTranslation("common");
  const { t: tc } = useTranslation("contact");
  const settings = useSiteSettings();
  const box = useSiteBox();
  const whatsapp = contactHref("whatsapp", settings);
  const whatsappText = `?text=${encodeURIComponent(tc("actions.whatsappMessage", { company: settings.companyName }))}`;

  const channels = [
    {
      key: "phone" as const,
      name: "Phone",
      label: t("header.call", { phone: formatPhone(settings.phone) }),
      icon: <SiteIcon k="icon.floating-phone" name="phone" className="size-[1.35rem]" strokeWidth={1.75} />,
      href: contactHref("phone", settings),
      external: false,
    },
    {
      key: "whatsapp" as const,
      name: "WhatsApp",
      label: t("chat.whatsapp"),
      icon: <SiteIcon k="icon.floating-whatsapp" name="whatsapp" className="shrink-0 size-[1.4rem]" strokeWidth={1.75} />,
      href: whatsapp && `${whatsapp}${whatsappText}`,
      external: true,
    },
    {
      key: "messenger" as const,
      name: "Messenger",
      label: t("chat.messenger"),
      icon: <SiteIcon k="icon.floating-messenger" name="messenger" className="shrink-0 size-[1.4rem]" strokeWidth={1.75} />,
      href: contactHref("messenger", settings),
      external: true,
    },
  ];

  if (!channels.some((c) => c.href) && process.env.NODE_ENV !== "development") return null;

  return (
    <aside
      aria-label={t("chat.region")}
      className="fixed end-[max(1rem,env(safe-area-inset-right))] bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex flex-col gap-2.5 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2"
    >
      {channels.map((c) => (
        <Item key={c.key} tooltip={c.label}>
          {c.href ? (
            <ContactLink channel={c.key} href={c.href} aria-label={c.external ? `${c.label} ${t("a11y.opensInNewTab")}` : c.label} className={circle} {...box("box.floating")}>
              {c.icon}
            </ContactLink>
          ) : process.env.NODE_ENV === "development" ? (
            // Dev-only placeholder for a channel with no destination yet.
            <span title={`Not configured: set ${c.name} in Admin → Settings (hidden in production builds).`} className={cx(circle, "opacity-40")}>
              {c.icon}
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
