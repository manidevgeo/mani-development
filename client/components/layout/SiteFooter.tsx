"use client";

import { usePathname } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { Trans } from "react-i18next";
import { LogoStacked } from "@/components/brand/Logo";
import { ContactChannels } from "@/components/contact/ContactChannels";
import { ContactLink } from "@/components/contact/ContactLink";
import { openConsentBanner } from "@/components/consent/ConsentBanner";
import { ButtonLink } from "@/components/ui/Button";
import { useTranslation } from "@/i18n/client";
import { splitLocale } from "@/i18n/config";
import { LocaleLink } from "@/i18n/LocaleLink";
import { useNavigation, type Menus } from "@/lib/navigation";
import { contactHref } from "@/lib/public-types";
import { MenuLink } from "./SiteHeader";
import { useSiteSettings } from "./SiteSettings";

export function SiteFooter({ menus, analytics = false }: { menus?: Menus | null; analytics?: boolean }) {
  const { t } = useTranslation("common");
  const s = useSiteSettings();
  const pathname = splitLocale(usePathname()).path;
  // The footer menu is edited per page in the admin (Pages → Menu).
  const { footer } = useNavigation(menus);
  const tel = contactHref("phone", s);
  const mail = contactHref("email", s);
  const socials = [
    { label: "Instagram", href: s.instagramUrl },
    { label: "LinkedIn", href: s.linkedinUrl },
    { label: "Facebook", href: s.facebookUrl },
  ].filter((x) => /^https?:\/\//i.test(x.href));

  return (
    <footer className="surface-night">
      {/* Site-wide contact call to action; the contact page already is one. The diagonal hairlines are
          the brand book's construction lines (cover and closing page). */}
      {pathname !== "/contact" && (
        <div className="construction-lines">
          <div className="shell grid gap-10 py-[clamp(4rem,9vw,7rem)] md:grid-cols-[1.4fr_1fr] md:items-end">
            <div>
              <h2 className="t-h2 max-w-[16ch] lg:max-w-[18ch]">
                <Trans t={t} i18nKey="footer.ctaTitle" components={{ em: <span /> }} />
              </h2>
              <hr className="rule-gold mt-8 w-24" />
              <p className="mt-8 max-w-md text-night-muted">{t("footer.ctaBody")}</p>
            </div>
            <div className="flex flex-col items-start gap-5">
              <ButtonLink href="/contact" variant="light" size="lg">
                {t("footer.ctaButton")}
              </ButtonLink>
              {tel && (
                <p className="text-[0.95rem] text-night-muted">
                  {t("footer.orCall")}{" "}
                  <ContactLink channel="phone" href={tel} className="text-night-ink tabular-nums underline-offset-4 hover:text-gold hover:underline">
                    {s.phone}
                  </ContactLink>
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="shell grid grid-cols-2 gap-x-6 gap-y-10 border-t border-line py-12 md:grid-cols-4 md:py-16">
        <div className="col-span-2 md:col-span-1">
          <LocaleLink href="/" aria-label={t("brand.home", { name: s.companyName })} className="inline-block">
            <LogoStacked tone="gold" className="[--h:6rem] sm:[--h:6.75rem]" />
          </LocaleLink>
          {/* The brand slogan (brand book p.11), in gold on black. */}
          <p className="mt-6 font-display text-[1.05rem] font-bold tracking-[0.12em] text-gold uppercase [&:lang(ka)]:text-[1.2rem] [&:lang(ka)]:font-semibold [&:lang(ka)]:tracking-[0.03em] [&:lang(ka)]:normal-case">
            {t("footer.slogan")}
          </p>
          {(s.address || s.hours) && (
            <address className="mt-5 text-[0.92rem] leading-relaxed text-night-muted not-italic">
              {s.address}
              {s.address && s.hours && <br />}
              {s.hours}
            </address>
          )}
        </div>
        {/* Full width on phones so the email address fits on one line instead of breaking mid-word. */}
        <div className="max-sm:col-span-2">
          <p className="t-eyebrow text-night-muted">{t("footer.contact")}</p>
          <ul className="mt-4 space-y-2 text-[0.95rem]">
            {mail && (
              <li>
                <ContactLink channel="email" className="wrap-anywhere hover:text-gold" href={mail}>
                  {s.email}
                </ContactLink>
              </li>
            )}
            {tel && (
              <li>
                <ContactLink channel="phone" className="tabular-nums hover:text-gold" href={tel}>
                  {s.phone}
                </ContactLink>
              </li>
            )}
          </ul>
          <ContactChannels tone="night" className="mt-5" />
        </div>
        <nav aria-label={t("a11y.footerNav")}>
          <p className="t-eyebrow text-night-muted">{t("footer.explore")}</p>
          <ul className="mt-4 space-y-2 text-[0.95rem]">
            {footer.map((n) => (
              <li key={n.href}>
                <MenuLink link={n} className="hover:text-gold" />
              </li>
            ))}
          </ul>
        </nav>
        {socials.length > 0 && (
          <div>
            <p className="t-eyebrow text-night-muted">{t("footer.follow")}</p>
            <ul className="mt-4 space-y-2 text-[0.95rem]">
              {socials.map((x) => (
                <li key={x.label}>
                  <a href={x.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-gold">
                    {x.label}
                    <ArrowUpRight aria-hidden className="size-3.5" />
                    <span className="sr-only">{t("a11y.opensInNewTab")}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Leaves room on the right for the floating chat buttons so they never cover this row. */}
      <div className="shell flex flex-col gap-2 border-t border-line pt-6 pb-36 text-[0.78rem] text-night-muted sm:flex-row sm:justify-between sm:pe-20 sm:pb-6">
        <span>{t("footer.copyright", { company: s.companyName })}</span>
        <div className="flex flex-col gap-2 sm:flex-row sm:gap-6">
          <span>{t("footer.credit")}</span>
          {/* The admin panel is reached at /admin directly; it is not advertised to visitors. */}
          {analytics && (
            <button type="button" onClick={openConsentBanner} className="text-left hover:text-night-ink">
              {t("consent.settings")}
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}
