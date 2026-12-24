"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { BrandLogo } from "@/components/brand/Logo";
import { SiteText, useSiteBox } from "@/components/site-edit/SiteEdit";
import { useLocalePath, useTranslation } from "@/i18n/client";
import { LanguageSwitcher } from "@/i18n/LanguageSwitcher";
import { LocaleLink as Link } from "@/i18n/LocaleLink";
import { cx } from "@/lib/format";
import { isExternal, useNavigation, type Menus, type NavLink } from "@/lib/navigation";
import { useSiteSettings } from "./SiteSettings";

/** A menu label: an admin menu entry's own text, or one of the website's fixed ones (Home, Contact). */
function NavLabel({ link }: { link: NavLink }) {
  const k = link.ui ? `ui.${link.ui}` : link.id ? `nav.${link.id}.label` : null;
  return k ? <SiteText k={k}>{link.label}</SiteText> : link.label;
}

/** A menu link: site paths keep the visitor's language; outside addresses open as plain links. */
export function MenuLink({ link, className, onClick, current }: { link: NavLink; className?: string; onClick?: () => void; current?: boolean }) {
  if (isExternal(link.href)) {
    return (
      <a href={link.href} className={className} onClick={onClick} {...(link.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
        <NavLabel link={link} />
      </a>
    );
  }
  return (
    <Link
      href={link.href}
      className={className}
      onClick={onClick}
      aria-current={current ? "page" : undefined}
      {...(link.newTab ? { target: "_blank", rel: "noopener" } : {})}
    >
      <NavLabel link={link} />
    </Link>
  );
}

/** Where the menu's last link goes: the Contact page. */
const CONTACTS_HREF = "/contact";
const SERVICES_HREF = "/services";
/** "Services" opens its page, also where the menu still holds the older link to Home's services section. */
const toPage = (link: NavLink): NavLink => (link.href === "/#services" ? { ...link, href: SERVICES_HREF } : link);

/**
 * The site's top bar (the design's header): fixed, dark and translucent over every page, with the
 * gold logo, the menu (gold links; the current page is white with a gold underline), the language
 * menu and, up to 860px, a menu button that opens a full-screen dark menu of the same links.
 */
export function SiteHeader({ menus }: { menus?: Menus | null }) {
  const { t } = useTranslation("common");
  // The top menu is edited in the admin (Pages → Menu); Home opens it and Contacts closes it.
  const { header } = useNavigation(menus);
  const links: NavLink[] = [
    { href: "/", label: t("nav.home"), newTab: false, ui: "common:nav.home" },
    ...header
      .map(toPage)
      .filter((l, i, all) => l.href !== "/" && l.href !== CONTACTS_HREF && all.findIndex((x) => x.href === l.href) === i),
    { href: CONTACTS_HREF, label: t("nav.contact"), newTab: false, ui: "common:nav.contact" },
  ];
  const rawPathname = usePathname();
  const pathname = useLocalePath(rawPathname);
  const [menuOpen, setMenuOpen] = useState(false);
  const settings = useSiteSettings();
  const box = useSiteBox();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (menuOpen && !d.open) d.showModal();
    if (!menuOpen && d.open) d.close();
    document.documentElement.style.overflow = menuOpen ? "hidden" : "";
  }, [menuOpen]);

  // Close the menu after navigating.
  const [prevPath, setPrevPath] = useState(rawPathname);
  if (prevPath !== rawPathname) {
    setPrevPath(rawPathname);
    setMenuOpen(false);
  }

  // Links into a page's section (/#…) never mark a page as current.
  const isActive = (href: string) =>
    href.includes("#") ? false : href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <a
        href="#main"
        className="sr-only z-[60] rounded-sm bg-ink px-4 py-2 text-paper focus:not-sr-only focus:fixed focus:top-3 focus:start-3"
      >
        {t("a11y.skipToContent")}
      </a>
      <header {...box("box.header")} className="on-dark fixed inset-x-0 top-0 z-50 bg-[rgb(40_40_38/0.62)] pt-[env(safe-area-inset-top)] text-white backdrop-blur-[8px] max-[860px]:bg-[rgb(20_19_15/0.94)] max-[860px]:backdrop-blur-none">
        <div className="flex h-(--header-h) items-center justify-between gap-4 px-[5vw]">
          <Link href="/" className="shrink-0" aria-label={t("brand.home", { name: settings.companyName })}>
            {/* The logo and its size come from Admin › Settings › Logo; gold on the dark bar. */}
            <BrandLogo tone="gold" className="[--logo-h:2rem] min-[521px]:[--logo-h:2.375rem]" scale={settings.headerLogoScale} />
          </Link>

          {/* The design's menu from 861px; below, the menu button. */}
          <nav aria-label={t("a11y.primaryNav")} className="hidden min-[861px]:block">
            <ul className="flex items-center gap-[clamp(1.25rem,2.4vw,2.125rem)]">
              {links.map((item) => (
                <li key={item.href}>
                  <MenuLink
                    link={item}
                    current={isActive(item.href)}
                    className={cx(
                      "inline-flex items-center border-b-2 py-2 text-[0.9375rem] whitespace-nowrap transition-[border-color,color] duration-250",
                      isActive(item.href)
                        ? "border-gold text-white"
                        : "border-transparent text-gold hover:border-gold hover:text-white",
                    )}
                  />
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex items-center gap-1.5">
            {/* Visible at every width, beside the menu button on phones (the design). */}
            <LanguageSwitcher />
            <button
              type="button"
              className="-me-2 grid size-11 place-items-center text-white min-[861px]:hidden"
              aria-label={t("a11y.openMenu")}
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <Menu aria-hidden className="size-6" />
            </button>
          </div>
        </div>
      </header>

      <dialog
        ref={dialog}
        aria-label={t("a11y.siteMenu")}
        onCancel={(e) => {
          e.preventDefault();
          setMenuOpen(false);
        }}
        className="on-dark m-0 h-dvh max-h-none w-full max-w-none border-0 bg-[#14130f] p-0 text-white"
      >
        <div className="flex h-full flex-col overflow-y-auto">
          <div className="flex h-(--header-h) shrink-0 items-center justify-between px-[5vw] pt-[env(safe-area-inset-top)]">
            <Link href="/" onClick={() => setMenuOpen(false)} aria-label={t("brand.home", { name: settings.companyName })}>
              <BrandLogo tone="gold" className="[--logo-h:2rem] min-[521px]:[--logo-h:2.375rem]" scale={settings.headerLogoScale} />
            </Link>
            {/* As in the design, the languages stay next to the menu button while the menu is open. */}
            <div className="flex items-center gap-1.5">
              <LanguageSwitcher />
              <button
                type="button"
                className="-me-2 grid size-11 place-items-center"
                aria-label={t("a11y.closeMenu")}
                autoFocus
                onClick={() => setMenuOpen(false)}
              >
                <X aria-hidden className="size-6" />
              </button>
            </div>
          </div>
          <nav aria-label={t("a11y.mobileNav")} className="flex flex-1 flex-col items-center justify-center px-[5vw] pb-(--header-h)">
            <ul className="flex flex-col items-center gap-[1.875rem] text-center">
              {links.map((item) => (
                <li key={item.href}>
                  <MenuLink
                    link={item}
                    onClick={() => setMenuOpen(false)}
                    current={isActive(item.href)}
                    className={cx(
                      "inline-block border-b-2 py-2 text-[1.5rem] leading-[1.55] transition-colors",
                      isActive(item.href) ? "border-gold text-white" : "border-transparent text-gold hover:text-white",
                    )}
                  />
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </dialog>
    </>
  );
}
