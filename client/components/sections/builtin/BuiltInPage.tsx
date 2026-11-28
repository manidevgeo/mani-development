import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { EditablePage } from "@/components/live-edit/EditablePage";
import { PageBlocks } from "@/components/sections/PageBlocks";
import { PageIntro } from "@/components/sections/PageIntro";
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
 *
 * `aside`: live data beside the page's heading (Projects' summary figures), drawn by the route.
 */
export function BuiltInPage({ slug, aside }: { slug: string; aside?: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-[60dvh]" aria-busy="true" />}>
      <BuiltInContent slug={slug} aside={aside} />
    </Suspense>
  );
}

async function BuiltInContent({ slug, aside }: { slug: string; aside?: ReactNode }) {
  await connection();
  const locale = await getLocale();
  const page = await fetchPage(slug, locale);
  if (page === null) notFound();
  if (page === undefined) throw new Error("The content server can't be reached.");
  const colors = pageColorStyle(cleanPageStyle(page.style));
  return (
    <EditablePage pageId={page.id}>
      <div style={colors} className={colors ? "page-has-colors" : undefined}>
        {/* Home opens with its hero, which holds the page's h1. `||`/`??`: an older API (mid-deploy) has no headline or eyebrow yet. */}
        {page.blocks[0]?.type !== "hero" && (
          <PageIntro eyebrow={page.eyebrow ?? ""} title={page.headline || page.title} lead={page.intro || undefined} aside={aside} />
        )}
        <PageBlocks blocks={page.blocks} pageTitle={page.title} flush live={renderLive} />
      </div>
    </EditablePage>
  );
}
