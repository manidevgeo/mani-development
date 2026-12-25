import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { EditablePage } from "@/components/live-edit/EditablePage";
import { PageBlocks } from "@/components/sections/PageBlocks";
import { PageIntro } from "@/components/sections/PageIntro";
import { sectionTexts } from "@/components/sections/texts";
import { renderLive } from "@/components/sections/builtin/live";
import { getLocale } from "@/i18n/server";
import { fetchPage } from "@/lib/public-api";
import { cleanPageStyle, pageColorStyle } from "@/lib/style";

/**
 * A built-in page (Home, About, Services, …) drawn from its sections in the database, with in-place
 * editing for a signed-in admin. When the API can't be reached and no copy of the page is cached
 * yet, the site's error page offers a retry (no second, fixed copy of the layout in code).
 *
 * The content is drawn when a visitor asks, not at build time (`connection()`), like admin-built
 * pages: a website build never depends on the API being up, and never bakes in an answer from an
 * older API mid-deploy. The page data itself stays cached (lib/public-api.ts), so this stays fast.
 */
export function BuiltInPage({ slug }: { slug: string }) {
  return (
    <Suspense fallback={<div className="min-h-[60dvh]" aria-busy="true" />}>
      <BuiltInContent slug={slug} />
    </Suspense>
  );
}

async function BuiltInContent({ slug }: { slug: string }) {
  await connection();
  const locale = await getLocale();
  const page = await fetchPage(slug, locale);
  if (page === null) notFound();
  if (page === undefined) throw new Error("The content server can't be reached.");
  const style = cleanPageStyle(page.style);
  const colors = pageColorStyle(style);
  const x = sectionTexts(style.elements);
  return (
    <EditablePage pageId={page.id}>
      <div style={colors} className={colors ? "page-has-colors" : undefined}>
        {/* Home opens with its hero, which holds the page's h1. `||`/`??`: an older API (mid-deploy) has no headline or eyebrow yet. */}
        {page.blocks[0]?.type !== "hero" && (
          <PageIntro eyebrow={page.eyebrow && x.text("eyebrow", page.eyebrow, { label: "" })} title={x.text("headline", page.headline || page.title, { label: "" })} lead={page.intro && x.text("intro", page.intro, { label: "" })} panel={x.box("panel", { label: "" })} fill={(lead) => x.fill("panel", lead)} />
        )}
        <PageBlocks blocks={page.blocks} pageTitle={page.title} flush live={renderLive} />
      </div>
    </EditablePage>
  );
}
