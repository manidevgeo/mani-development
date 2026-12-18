import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/JsonLd";
import { BuiltInPage } from "@/components/sections/builtin/BuiltInPage";
import { HomeContacts, type ContactReview } from "@/components/sections/home/HomeContacts";
import { getLocale, getT } from "@/i18n/server";
import { getHomeReviews, getPageSeo, getSettings } from "@/lib/public-api";
import { contractorJsonLd, websiteJsonLd } from "@/lib/seo/jsonld";
import { routeMetadata } from "@/lib/seo/route";

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getT("meta");
  // The home page record's title already names the company, so it is used without the suffix.
  return routeMetadata({ path: "/", title: t("site.title"), absoluteTitle: true, seo: await getPageSeo("home", locale) });
}

// The design's one page: the sections in the database (the hero and the services; the admin edits
// them in place or in the admin panel), then the contacts row: the contact card, client reviews and
// the map. The reviews are the (at most 5) approved visitors' reviews the admin picked for the home
// page in Admin › Reviews.
export default async function HomePage() {
  const locale = await getLocale();
  const [settings, visitorReviews] = await Promise.all([getSettings(locale), getHomeReviews()]);
  // Written out here, on the server: some browsers have no Georgian month names, and would print a
  // different text than the server. Fixed time zone so every visitor sees the same month.
  const month = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "Asia/Tbilisi" });
  const reviews: ContactReview[] = visitorReviews.map((r) => ({
    id: `review-${r.id}`,
    text: r.text,
    author: r.fullName,
    rating: r.rating,
    date: { iso: r.createdAt, text: month.format(new Date(r.createdAt)) },
  }));
  return (
    <>
      <JsonLd data={[websiteJsonLd(settings, locale), contractorJsonLd(settings, locale)]} />
      <BuiltInPage slug="home" />
      <HomeContacts reviews={reviews} />
    </>
  );
}
