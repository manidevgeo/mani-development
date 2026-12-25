import type { Metadata } from "next";
import { BuiltInPage } from "@/components/sections/builtin/BuiltInPage";
import { ButtonArrow, SiteBox, SiteBoxLink, UiText } from "@/components/site-edit/SiteEdit";
import { buttonClass } from "@/components/ui/Button";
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
export default function AboutPage() {
  return (
    <>
      <BuiltInPage slug="about" />
      <section className="mx-auto max-w-[77.5rem] px-[5vw] pt-[1.125rem] pb-[4.375rem]">
        <SiteBox k="box.about-cta" row layout="flex flex-wrap items-center justify-between gap-5" className="glass flex flex-wrap items-center justify-between gap-5 p-8 max-[520px]:p-6">
          <p className="max-w-[47.5rem] text-[1rem] leading-[1.55] text-[#e6e2d8]"><UiText id="common:aboutCta" /></p>
          <SiteBoxLink k="box.request-button" href={REQUEST_HREF} className={buttonClass("accent", "lg", "gap-3.5 max-sm:w-full")}>
            <UiText id="common:request.open" /> <ButtonArrow />
          </SiteBoxLink>
        </SiteBox>
      </section>
    </>
  );
}
