"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Phone } from "lucide-react";
import { usePathname } from "next/navigation";
import { MessengerIcon, WhatsAppIcon } from "@/components/brand/ChannelIcons";
import { ContactLink } from "@/components/contact/ContactLink";
import { useLocalePath, useTranslation } from "@/i18n/client";
import { formatPhone } from "@/lib/contact";
import { cx } from "@/lib/format";
import { contactHref } from "@/lib/public-types";
import { useSiteSettings } from "./SiteSettings";

// Round gold buttons with white icons (redesign 2026-12).
const circle = "peer fab";

/**
 * Phone, WhatsApp and Messenger buttons fixed to every public page: at the right edge, half-way down,
 * on wide screens, and in the bottom-right corner on phones. The phone button offers a choice: a call
 * or a WhatsApp chat (on hover with a mouse, on tap otherwise). Each one appears only when its number
 * or username is filled in under Admin → Settings. The social profiles sit in the home page's contact
 * card. The Contact page lists the same channels in its own content, so the buttons stay off it
 * rather than cover its map.
 */
export function FloatingContact() {
  const { t } = useTranslation("common");
  const { t: tc } = useTranslation("contact");
  const settings = useSiteSettings();
  const onContactPage = useLocalePath(usePathname()) === "/contact";
  const whatsapp = contactHref("whatsapp", settings);
  const whatsappText = `?text=${encodeURIComponent(tc("actions.whatsappMessage", { company: settings.companyName }))}`;
  // The phone's WhatsApp choice: the WhatsApp number, else the phone number itself.
  const phoneDigits = settings.phone.replace(/\D/g, "");
  const phoneWhatsapp = whatsapp ?? (phoneDigits.length >= 8 && phoneDigits.length <= 15 ? `https://wa.me/${phoneDigits}` : null);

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
      href: whatsapp && `${whatsapp}${whatsappText}`,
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
  if (!channels.some((c) => c.href) && process.env.NODE_ENV !== "development") return null;

  return (
    <aside
      aria-label={t("chat.region")}
      className="fixed end-[max(1rem,env(safe-area-inset-right))] bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex flex-col gap-2.5 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2"
    >
      {channels.map((c) =>
        c.key === "phone" && c.href ? (
          <PhoneChoice key={c.key} tel={c.href} callLabel={c.label} icon={c.icon} whatsapp={phoneWhatsapp && `${phoneWhatsapp}${whatsappText}`} />
        ) : (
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
        ),
      )}
    </aside>
  );
}

const CHOICE =
  "group flex min-h-11 items-center gap-2.5 rounded-full bg-[#1b1a17] py-2 ps-2.5 pe-4 text-[0.875rem] font-medium whitespace-nowrap text-white shadow-[0_4px_14px_rgb(0_0_0/0.32)] ring-1 ring-gold/40 transition-colors hover:bg-gold hover:text-[#1c1a16] focus-visible:bg-gold focus-visible:text-[#1c1a16]";

/**
 * The phone button: two choices slide out beside it, a phone call and a WhatsApp chat. With a mouse
 * they open on hover; on touch screens and from the keyboard, the button opens and closes them.
 * Escape or a tap elsewhere closes them.
 */
function PhoneChoice({ tel, callLabel, icon, whatsapp }: { tel: string; callLabel: string; icon: ReactNode; whatsapp: string | null }) {
  const { t } = useTranslation("common");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      if (box.current?.contains(document.activeElement)) button.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  // Without a WhatsApp number the button simply calls.
  if (!whatsapp) {
    return (
      <Item tooltip={callLabel}>
        <ContactLink channel="phone" href={tel} aria-label={callLabel} className={circle}>
          {icon}
        </ContactLink>
      </Item>
    );
  }

  return (
    <div
      ref={box}
      className="relative flex items-center justify-end"
      // Mouse only: on touch screens a tap also fires this, and the click below would close it again.
      onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
    >
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={t("chat.phoneChoice")}
        className="fab cursor-pointer"
      >
        {icon}
      </button>
      {/* pe-3 keeps the gap to the button inside the hover area, so the pointer can cross it. */}
      <div
        id={menuId}
        hidden={!open}
        className="absolute end-full top-1/2 -translate-y-1/2 pe-3"
      >
        <ul className="flex flex-col items-end gap-2" aria-label={t("chat.phoneChoice")}>
          <li>
            <ContactLink channel="phone" href={tel} className={CHOICE} onClick={() => setOpen(false)}>
              <Phone aria-hidden className="size-[1.125rem] shrink-0 text-gold group-hover:text-current group-focus-visible:text-current" strokeWidth={1.75} />
              {callLabel}
            </ContactLink>
          </li>
          <li>
            <ContactLink channel="whatsapp" href={whatsapp} className={CHOICE} onClick={() => setOpen(false)} aria-label={`${t("chat.whatsapp")} ${t("a11y.opensInNewTab")}`}>
              <WhatsAppIcon className="size-[1.125rem] shrink-0 text-gold group-hover:text-current group-focus-visible:text-current" strokeWidth={1.75} />
              {t("chat.whatsapp")}
            </ContactLink>
          </li>
        </ul>
      </div>
    </div>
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
