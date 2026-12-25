import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageIntro } from "@/components/sections/PageIntro";
import { sectionTexts } from "@/components/sections/texts";
import { EditablePage } from "@/components/live-edit/EditablePage";
import { PageBlocks } from "@/components/sections/PageBlocks";
import { renderLive } from "@/components/sections/builtin/live";
import { JsonLd } from "@/components/seo/JsonLd";
import { getLocale, getT } from "@/i18n/server";
import { fetchPage, getSettings } from "@/lib/public-api";
import { breadcrumbJsonLd } from "@/lib/seo/jsonld";
import { routeMetadata } from "@/lib/seo/route";
import { cleanPageStyle, pageColorStyle } from "@/lib/style";

/**
 * Pages created in the admin panel, at /<slug> (English) and /ka/<slug> (Georgian).
 * Fixed routes (/about, /projects, …) take precedence; proxy.ts answers unknown or renamed slugs
 * with a real 404 or a 308 before this page runs. The page data is cached and expired the moment an
 * admin saves (lib/public-api.ts getPage), so changes show within seconds.
 */
// Cache Components needs one sample param to prerender the route's shell (header, footer).
// The placeholder is not a valid slug, so it renders the not-found page; real slugs render on request.
export function generateStaticParams() {
  return [{ slug: "__placeholder__" }];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const page = await fetchPage(slug, await getLocale());
  if (!page) {
    const { t } = await getT("meta");
    return { title: t("notFound.title"), robots: { index: false } };
  }
  return routeMetadata({ path: `/${page.slug}`, title: page.title, description: page.intro, seo: page.seo });
}

export default function CustomPage({ params }: PageProps<"/[lang]/[slug]">) {
  return (
    <Suspense fallback={<div className="min-h-[60dvh]" aria-busy="true" />}>
      {params.then(({ slug }) => (
        <PageContent slug={slug} />
      ))}
    </Suspense>
  );
}

async function PageContent({ slug }: { slug: string }) {
  const locale = await getLocale();
  const page = await fetchPage(slug, locale);
  if (page === null) notFound();
  // The content server can't be reached: the site's error boundary offers a retry.
  if (page === undefined) throw new Error("The content server can't be reached.");
  const [settings, { t }] = await Promise.all([getSettings(locale), getT("common")]);
  const style = cleanPageStyle(page.style);
  const colors = pageColorStyle(style);
  const x = sectionTexts(style.elements);
  return (
    <>
      <JsonLd
        data={[
          breadcrumbJsonLd(
            [
              { name: t("nav.home"), path: "/" },
              { name: page.title, path: `/${page.slug}` },
            ],
            locale,
          ),
        ]}
      />
      {/* For a signed-in admin this adds in-place editing; for everyone else it renders the page as is. */}
      <EditablePage pageId={page.id}>
        {/* Page colors (validated hex values only) apply to the page body; header and footer keep the site's. */}
        <div style={colors} className={colors ? "page-has-colors" : undefined}>
          {/* The admin may write the line above the heading and the heading itself; else the company name and the title. */}
          <PageIntro eyebrow={x.text("eyebrow", page.eyebrow || settings.companyName, { label: "" })} title={x.text("headline", page.headline || page.title, { label: "" })} lead={page.intro && x.text("intro", page.intro, { label: "" })} panel={x.box("panel", { label: "" })} fill={(lead) => x.fill("panel", lead)} />
          <article>
            <PageBlocks blocks={page.blocks} pageTitle={page.title} live={renderLive} />
          </article>
        </div>
      </EditablePage>
    </>
  );
}
