import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/JsonLd";
import { BuiltInPage } from "@/components/sections/builtin/BuiltInPage";
import { getLocale, getT } from "@/i18n/server";
import { getPageSeo, getSettings } from "@/lib/public-api";
import { contractorJsonLd } from "@/lib/seo/jsonld";
import { routeMetadata } from "@/lib/seo/route";

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getT("meta");
  return routeMetadata({
    path: "/contact",
    title: t("contact.title"),
    description: t("contact.description"),
    seo: await getPageSeo("contact", locale),
  });
}

// Built from its sections in the database (the contact details, map and form, by default); the
// admin edits them in place or in the admin panel.
export default async function ContactPage() {
  const locale = await getLocale();
  const settings = await getSettings(locale);
  return (
    <>
      <JsonLd data={[contractorJsonLd(settings, locale)]} />
      <BuiltInPage slug="contact" />
    </>
  );
}
