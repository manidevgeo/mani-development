import { notFound } from "next/navigation";
import { EditablePage } from "@/components/live-edit/EditablePage";
import { PageBlocks } from "@/components/sections/PageBlocks";
import { PageIntro } from "@/components/sections/PageIntro";
import { renderLive } from "@/components/sections/builtin/live";
import { getLocale } from "@/i18n/server";
import { fetchPage } from "@/lib/public-api";
import { cleanPageStyle, pageColorStyle } from "@/lib/style";

/**
 * A built-in page (About, Services, …) drawn from its sections in the database, with in-place
 * editing for a signed-in admin. When the API can't be reached and no copy of the page is cached
 * yet, the site's error page offers a retry (no second, fixed copy of the layout in code).
 */
export async function BuiltInPage({ slug }: { slug: string }) {
  const locale = await getLocale();
  const page = await fetchPage(slug, locale);
  if (page === null) notFound();
  if (page === undefined) throw new Error("The content server can't be reached.");
  const colors = pageColorStyle(cleanPageStyle(page.style));
  return (
    <EditablePage pageId={page.id}>
      <div style={colors} className={colors ? "page-has-colors" : undefined}>
        <PageIntro eyebrow={page.eyebrow} title={page.headline} lead={page.intro || undefined} />
        <PageBlocks blocks={page.blocks} pageTitle={page.title} flush live={renderLive} />
      </div>
    </EditablePage>
  );
}
