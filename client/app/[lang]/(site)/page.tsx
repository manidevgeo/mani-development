import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/JsonLd";
import { BuiltInPage } from "@/components/sections/builtin/BuiltInPage";
import { HomeContacts } from "@/components/sections/home/HomeContacts";
import { getLocale, getT } from "@/i18n/server";
import { getPageSeo, getSettings, getTestimonials } from "@/lib/public-api";
import { contractorJsonLd, websiteJsonLd } from "@/lib/seo/jsonld";
import { routeMetadata } from "@/lib/seo/route";

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getT("meta");
  // The home page record's title already names the company, so it is used without the suffix.
  return routeMetadata({ path: "/", title: t("site.title"), absoluteTitle: true, seo: await getPageSeo("home", locale) });
}

// The design's one page: the sections in the database (the hero and the services; the admin edits
// them in place or in the admin panel), then the contacts row: the contact card, client reviews
// (Admin › Testimonials) and the map.
export default async function HomePage() {
  const locale = await getLocale();
  const [settings, reviews] = await Promise.all([getSettings(locale), getTestimonials(locale)]);
  return (
    <>
      <JsonLd data={[websiteJsonLd(settings, locale), contractorJsonLd(settings, locale)]} />
      <BuiltInPage slug="home" />
      <HomeContacts reviews={reviews} />
    </>
  );
}
