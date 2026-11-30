import type { Metadata } from "next";
import { BuiltInPage } from "@/components/sections/builtin/BuiltInPage";
import { getT } from "@/i18n/server";
import { getPageSeo } from "@/lib/public-api";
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

// Built from its sections in the database; the admin edits them in place or in the admin panel.
export default function AboutPage() {
  return <BuiltInPage slug="about" />;
}
