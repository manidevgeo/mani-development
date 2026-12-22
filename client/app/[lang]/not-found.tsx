import type { Metadata } from "next";
import { BrandLogo } from "@/components/brand/Logo";
import { ButtonLink } from "@/components/ui/Button";
import { LocaleLink as Link } from "@/i18n/LocaleLink";
import { getT } from "@/i18n/server";
import { getSettings } from "@/lib/public-api";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT("meta");
  return { title: t("notFound.title") };
}

export default async function NotFound() {
  const { t } = await getT("errors");
  const { t: tc, locale } = await getT("common");
  const { companyName, logoOnLight, logoOnDark, headerLogoScale } = await getSettings(locale);
  return (
    // A black brand page, like the brand book's cover and closing page. This page renders outside
    // the (site) layout, so it adds the website skin itself: gold buttons, as on every public page.
    <div className="site-skin">
      <main className="surface-night flex min-h-dvh flex-col [--band:var(--night)]">
        <div className="shell flex h-(--header-h) items-center">
          <Link href="/" aria-label={tc("brand.home", { name: companyName })} className="inline-flex">
            <BrandLogo tone="gold" className="[--logo-h:2rem] min-[521px]:[--logo-h:2.375rem]" scale={headerLogoScale} logos={{ onLight: logoOnLight, onDark: logoOnDark }} />
          </Link>
        </div>
        <div className="shell flex flex-1 flex-col justify-center py-16">
          <p className="t-eyebrow text-muted">{t("notFound.eyebrow")}</p>
          <h1 className="t-display mt-6 max-w-[14ch]">
            {t("notFound.title")}
          </h1>
          <hr className="rule-gold mt-8 w-24" />
          <p className="t-lead mt-8 max-w-xl text-ink-soft">{t("notFound.body")}</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <ButtonLink href="/" size="lg">
              {t("notFound.home")}
            </ButtonLink>
            <ButtonLink href="/projects" variant="outline" size="lg">
              {t("notFound.projects")}
            </ButtonLink>
          </div>
        </div>
      </main>
    </div>
  );
}
