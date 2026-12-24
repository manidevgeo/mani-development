"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ContactLink } from "@/components/contact/ContactLink";
import { SiteIcon, UiText, useIsEditing, useSiteBox, useSiteButton } from "@/components/site-edit/SiteEdit";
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
 * Contact page. In the edit page each button has its own icon, background and size, and its label its
 * own text, look and background.
 */
export function FloatingContact() {
  const { t } = useTranslation("common");
  const { t: tc } = useTranslation("contact");
  const settings = useSiteSettings();
  const button = useSiteButton();
  const phone = formatPhone(settings.phone);
  const whatsapp = contactHref("whatsapp", settings);
  const whatsappText = `?text=${encodeURIComponent(tc("actions.whatsappMessage", { company: settings.companyName }))}`;

  const channels = [
    {
      key: "phone" as const,
      name: "Phone",
      label: t("header.call", { phone }),
      text: <UiText id="common:header.call" vars={{ phone }} />,
      icon: <SiteIcon k="icon.floating-phone" name="phone" className="size-[1.35rem]" strokeWidth={1.75} />,
      href: contactHref("phone", settings),
      external: false,
    },
    {
      key: "whatsapp" as const,
      name: "WhatsApp",
      label: t("chat.whatsapp"),
      text: <UiText id="common:chat.whatsapp" />,
      icon: <SiteIcon k="icon.floating-whatsapp" name="whatsapp" className="shrink-0 size-[1.4rem]" strokeWidth={1.75} />,
      href: whatsapp && `${whatsapp}${whatsappText}`,
      external: true,
    },
    {
      key: "messenger" as const,
      name: "Messenger",
      label: t("chat.messenger"),
      text: <UiText id="common:chat.messenger" />,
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
        <Item key={c.key} label={c.text} box={`box.floating-${c.key}-label`}>
          {c.href ? (
            <ContactLink channel={c.key} href={c.href} aria-label={c.external ? `${c.label} ${t("a11y.opensInNewTab")}` : c.label} className={circle} {...button(`box.floating-${c.key}`)}>
              {c.icon}
            </ContactLink>
          ) : process.env.NODE_ENV === "development" ? (
            // Dev-only placeholder for a channel with no destination yet.
            <span title={`Not configured: set ${c.name} in Admin → Settings (hidden in production builds).`} className={cx(circle, "opacity-40")} {...button(`box.floating-${c.key}`)}>
              {c.icon}
            </span>
          ) : null}
        </Item>
      ))}
    </aside>
  );
}

/**
 * Wraps a button with a label that slides out on hover or keyboard focus (pointer devices only). In
 * the edit page the label of the button being edited stays out, so it can be edited too.
 */
function Item({ label, box: boxKey, children }: { label: ReactNode; box: string; children: ReactNode }) {
  const editing = useIsEditing();
  const box = useSiteBox();
  const item = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState(false);
  useEffect(() => {
    if (!editing) return;
    const onPointer = (e: PointerEvent) => {
      const at = e.target as Element;
      // The editor's own bars and dialogs change what is chosen; they don't leave it.
      if (!at.closest?.("[data-ed-chrome], dialog")) setChosen(!!item.current?.contains(at));
    };
    document.addEventListener("pointerdown", onPointer, true);
    return () => document.removeEventListener("pointerdown", onPointer, true);
  }, [editing]);
  if (!children) return null;
  const out = editing && chosen;
  return (
    <div ref={item} className="relative flex items-center justify-end">
      {children}
      <span
        aria-hidden={!out}
        className={cx(
          "absolute end-full me-3 rounded-sm bg-ink px-2.5 py-1.5 text-[0.8rem] whitespace-nowrap text-paper transition-[opacity,transform] duration-200",
          !out &&
            "pointer-events-none translate-x-1 rtl:-translate-x-1 opacity-0 peer-hover:translate-x-0 rtl:peer-hover:translate-x-0 peer-hover:opacity-100 peer-focus-visible:translate-x-0 rtl:peer-focus-visible:translate-x-0 peer-focus-visible:opacity-100 max-[480px]:hidden",
        )}
        inert={editing && !chosen}
        {...box(boxKey)}
      >
        {label}
      </span>
    </div>
  );
}
