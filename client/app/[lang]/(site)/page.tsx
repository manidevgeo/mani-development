import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/JsonLd";
import { BuiltInPage } from "@/components/sections/builtin/BuiltInPage";
import { getLocale, getT } from "@/i18n/server";
import { getPageSeo, getSettings } from "@/lib/public-api";
import { contractorJsonLd, websiteJsonLd } from "@/lib/seo/jsonld";
import { routeMetadata } from "@/lib/seo/route";

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getT("meta");
  // The home page record's title already names the company, so it is used without the suffix.
  return routeMetadata({ path: "/", title: t("site.title"), absoluteTitle: true, seo: await getPageSeo("home", locale) });
}

// Built from its sections in the database: the opening with the self-building 3D house, the
// slider (when the admin added slides), the services, the featured projects, who the company is,
// what clients say and visitor reviews (with the form to write one). The admin edits them in place
// or in the admin panel. The site footer closes every page with the contact call to action.
export default async function HomePage() {
  const locale = await getLocale();
  const settings = await getSettings(locale);
  return (
    <>
      <JsonLd data={[websiteJsonLd(settings, locale), contractorJsonLd(settings, locale)]} />
      <BuiltInPage slug="home" />
    </>
  );
}
