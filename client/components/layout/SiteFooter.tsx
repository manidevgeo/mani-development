"use client";

import { usePathname } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { Trans } from "react-i18next";
import { BrandLogo } from "@/components/brand/Logo";
import { ContactLink } from "@/components/contact/ContactLink";
import { openConsentBanner } from "@/components/consent/ConsentBanner";
import { ButtonLink } from "@/components/ui/Button";
import { useTranslation } from "@/i18n/client";
import { splitLocale } from "@/i18n/config";
import { LocaleLink } from "@/i18n/LocaleLink";
import { formatPhone, mapsHref } from "@/lib/contact";
import { cx } from "@/lib/format";
import { useNavigation, type Menus } from "@/lib/navigation";
import { contactHref } from "@/lib/public-types";
import { MenuLink } from "./SiteHeader";
import { useSiteSettings } from "./SiteSettings";

/** Column headings: small, quiet labels above each group. */
const LABEL = "t-eyebrow text-night-muted";
const LINK = "transition-colors hover:text-gold";

/**
 * Closes every public page: the invitation to get in touch (a light band, left out where the page
 * already is one), then the footer itself on brand black: who the company is, the pages, how to
 * reach it, where to follow it, and the legal line. Every detail comes from the site settings and
 * the footer menu (Admin › Settings and Pages › Menu); anything not filled in is left out, and the
 * columns close up around what remains.
 */
export function SiteFooter({ menus, analytics = false }: { menus?: Menus | null; analytics?: boolean }) {
  const { t } = useTranslation("common");
  const { t: tc } = useTranslation("contact");
  const s = useSiteSettings();
  const path = splitLocale(usePathname()).path;
  const { footer } = useNavigation(menus);
  const tel = contactHref("phone", s);
  const mail = contactHref("email", s);
  const map = mapsHref(s);
  const socials = [
    { label: "Instagram", href: s.instagramUrl },
    { label: "Facebook", href: s.facebookUrl },
    { label: "LinkedIn", href: s.linkedinUrl },
  ].filter((x) => /^https?:\/\//i.test(x.href));
  // The contact page is the invitation itself; a project page ends on its own, about that project.
  const invite = path !== "/contact" && !path.startsWith("/projects/");
  const hasContact = !!(s.address || tel || mail || s.hours);

  return (
    <footer>
      {invite && (
        <section aria-labelledby="footer-cta-title" className="border-t border-line bg-paper-2">
          <div className="shell section-y grid gap-10 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <p className="t-eyebrow text-muted">{t("footer.ctaEyebrow")}</p>
              <h2 id="footer-cta-title" className="t-h2 mt-4 max-w-[20ch]">
                <Trans t={t} i18nKey="footer.ctaTitle" components={{ em: <span /> }} />
              </h2>
              <hr className="rule-gold mt-7 w-20" />
              <p className="mt-7 max-w-lg leading-relaxed text-ink-soft">{t("footer.ctaBody")}</p>
            </div>
            <div className="flex flex-col items-start gap-5 lg:col-span-4 lg:col-start-9">
              <ButtonLink href="/contact" size="lg" className="max-sm:w-full">
                {t("footer.ctaButton")}
              </ButtonLink>
              {tel && (
                <p className="text-[0.95rem] text-ink-soft">
                  {t("footer.orCall")}{" "}
                  <ContactLink channel="phone" href={tel} className="font-medium text-ink tabular-nums underline decoration-gold underline-offset-4 hover:decoration-current">
                    {formatPhone(s.phone)}
                  </ContactLink>
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* The hairline separates the footer from a dark band above it (dark theme). */}
      <div className="surface-night border-t border-line">
        <div className="shell grid gap-x-8 gap-y-12 pt-[clamp(3.5rem,7vw,5.5rem)] pb-[clamp(3rem,6vw,4.5rem)] md:grid-cols-2 lg:grid-cols-12">
          <div className="md:col-span-2 lg:col-span-4">
            <LocaleLink href="/" aria-label={t("brand.home", { name: s.companyName })} className="inline-flex">
              <BrandLogo tone="white" className="[--logo-h:2.1rem] sm:[--logo-h:2.4rem]" scale={s.footerLogoScale} />
            </LocaleLink>
            {/* The brand slogan (brand book p.11): gold on black. */}
            <p className="mt-6 text-[0.8rem] font-bold tracking-[0.14em] text-gold uppercase [&:lang(ka)]:text-[0.9rem] [&:lang(ka)]:font-semibold">
              {t("footer.slogan")}
            </p>
            <p className="mt-4 max-w-sm text-[0.92rem] leading-relaxed text-night-muted">{t("footer.about")}</p>
          </div>

          <nav aria-label={t("a11y.footerNav")} className="lg:col-span-2 lg:col-start-6">
            <p className={LABEL}>{t("footer.explore")}</p>
            <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 text-[0.95rem] md:grid-cols-1">
              {footer.map((n) => (
                <li key={n.href}>
                  <MenuLink link={n} className={LINK} />
                </li>
              ))}
            </ul>
          </nav>

          {hasContact && (
            <div className={cx(socials.length ? "lg:col-span-3" : "lg:col-span-4", "lg:col-start-8")}>
              <p className={LABEL}>{t("footer.contact")}</p>
              <dl className="mt-5 grid gap-4 text-[0.95rem]">
                {s.address && (
                  <div>
                    <dt className="t-meta text-night-muted">{tc("details.studio")}</dt>
                    <dd className="mt-0.5">
                      {map ? (
                        <ContactLink channel="map" href={map} className={cx("group inline", LINK)}>
                          {s.address}
                          <ArrowUpRight aria-hidden className="ml-1 inline size-3.5 align-[-0.1em] text-night-muted transition-colors group-hover:text-gold" />
                          <span className="sr-only"> {t("a11y.opensInNewTab")}</span>
                        </ContactLink>
                      ) : (
                        <address className="not-italic">{s.address}</address>
                      )}
                    </dd>
                  </div>
                )}
                {tel && (
                  <div>
                    <dt className="t-meta text-night-muted">{tc("details.phone")}</dt>
                    <dd className="mt-0.5">
                      <ContactLink channel="phone" href={tel} className={cx("tabular-nums", LINK)}>
                        {formatPhone(s.phone)}
                      </ContactLink>
                    </dd>
                  </div>
                )}
                {mail && (
                  <div>
                    <dt className="t-meta text-night-muted">{tc("details.email")}</dt>
                    <dd className="mt-0.5">
                      {/* Breaks anywhere only as a last resort, so a long address never widens a phone screen. */}
                      <ContactLink channel="email" href={mail} className={cx("wrap-anywhere", LINK)}>
                        {s.email}
                      </ContactLink>
                    </dd>
                  </div>
                )}
                {s.hours && (
                  <div>
                    <dt className="t-meta text-night-muted">{tc("details.hours")}</dt>
                    <dd className="mt-0.5">{s.hours}</dd>
                  </div>
                )}
              </dl>
            </div>
          )}

          {socials.length > 0 && (
            <div className="lg:col-span-2 lg:col-start-11">
              <p className={LABEL}>{t("footer.follow")}</p>
              <ul className="mt-5 grid gap-3 text-[0.95rem]">
                {socials.map((x) => (
                  <li key={x.label}>
                    <a href={x.href} target="_blank" rel="noopener noreferrer" className={cx("group inline-flex items-center gap-1", LINK)}>
                      {x.label}
                      <ArrowUpRight aria-hidden className="size-3.5 text-night-muted transition-colors group-hover:text-gold" />
                      <span className="sr-only">{t("a11y.opensInNewTab")}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* The legal line. Extra room at the bottom on phones and at the end on wider screens keeps
            the floating chat buttons from covering it. */}
        <div className="border-t border-line">
          <div className="shell flex flex-col gap-3 pt-6 pb-28 text-[0.8rem] text-night-muted sm:flex-row sm:items-center sm:justify-between sm:pe-20 sm:pb-6">
            <p>{t("footer.copyright", { company: s.companyName })}</p>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
              {/* The admin panel is reached at /admin directly; it is not advertised to visitors. */}
              {analytics && (
                <button type="button" onClick={openConsentBanner} className="text-left underline-offset-4 hover:text-night-ink hover:underline">
                  {t("consent.settings")}
                </button>
              )}
              <p>{t("footer.credit")}</p>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
