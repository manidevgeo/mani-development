import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/JsonLd";
import { BuiltInPage } from "@/components/sections/builtin/BuiltInPage";
import { HomeContacts, type ContactReview } from "@/components/sections/home/HomeContacts";
import { getLocale, getT } from "@/i18n/server";
import { getPageSeo, getReviews, getSettings, getTestimonials } from "@/lib/public-api";
import { contractorJsonLd, websiteJsonLd } from "@/lib/seo/jsonld";
import { routeMetadata } from "@/lib/seo/route";

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getT("meta");
  // The home page record's title already names the company, so it is used without the suffix.
  return routeMetadata({ path: "/", title: t("site.title"), absoluteTitle: true, seo: await getPageSeo("home", locale) });
}

// The design's one page: the sections in the database (the hero and the services; the admin edits
// them in place or in the admin panel), then the contacts row: the contact card, client reviews and
// the map. The reviews are visitors' own, once an admin approves them (Admin › Reviews), followed by
// the ones the admin wrote (Admin › Testimonials).
export default async function HomePage() {
  const locale = await getLocale();
  const [settings, testimonials, visitorReviews] = await Promise.all([getSettings(locale), getTestimonials(locale), getReviews()]);
  // Written out here, on the server: some browsers have no Georgian month names, and would print a
  // different text than the server. Fixed time zone so every visitor sees the same month.
  const month = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "Asia/Tbilisi" });
  const reviews: ContactReview[] = [
    ...visitorReviews.map((r) => ({
      id: `review-${r.id}`,
      text: r.text,
      author: r.fullName,
      rating: r.rating,
      date: { iso: r.createdAt, text: month.format(new Date(r.createdAt)) },
    })),
    ...testimonials.map((r) => ({ id: `testimonial-${r.id}`, text: r.quote, author: r.author, role: r.role, rating: 5 })),
  ];
  return (
    <>
      <JsonLd data={[websiteJsonLd(settings, locale), contractorJsonLd(settings, locale)]} />
      <BuiltInPage slug="home" />
      <HomeContacts reviews={reviews} />
    </>
  );
}
