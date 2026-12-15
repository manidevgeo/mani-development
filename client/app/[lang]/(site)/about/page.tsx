import type { Metadata } from "next";
import { BuiltInPage } from "@/components/sections/builtin/BuiltInPage";
import { ButtonLink } from "@/components/ui/Button";
import { getT } from "@/i18n/server";
import { getPageSeo } from "@/lib/public-api";
import { REQUEST_HREF } from "@/lib/request";
import { routeMetadata } from "@/lib/seo/route";

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getT("meta");
  return routeMetadata({
    path: "/about",
    title: t("about.title"),
    description: t("about.description"),
    seo: await getPageSeo("about", locale),
  });
}

// Built from its sections in the database (the admin edits them in place or in the admin panel),
// closed by the design's call to action: one line and the button that opens the request form.
export default async function AboutPage() {
  const { t } = await getT("common");
  return (
    <>
      <BuiltInPage slug="about" />
      <section className="mx-auto max-w-[77.5rem] px-[5vw] pt-[1.125rem] pb-[4.375rem]">
        <div className="glass flex flex-wrap items-center justify-between gap-5 p-8 max-[520px]:p-6">
          <p className="max-w-[47.5rem] text-[1rem] leading-[1.55] text-[#e6e2d8]">{t("aboutCta")}</p>
          <ButtonLink href={REQUEST_HREF} variant="accent" size="lg" className="gap-3.5 max-sm:w-full">
            {t("request.open")} <span aria-hidden className="inline-block rtl:-scale-x-100">→</span>
          </ButtonLink>
        </div>
      </section>
    </>
  );
}
