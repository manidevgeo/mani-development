// Live sections: their items come from the admin's own lists (team members, services). Server
// components that read the API, so only the website renders them (never the live editor, which
// shows a placeholder card instead). Passed to <PageBlocks live={renderLive}>.
import type { ReactNode } from "react";
import { ServicesList } from "@/components/sections/ServicesList";
import { TeamGrid } from "@/components/sections/TeamGrid";
import { getLocale } from "@/i18n/server";
import type { SectionBand } from "@/components/sections/PageBlocks";
import type { PublicBlock } from "@/lib/api";
import { getTeam } from "@/lib/public-api";

/** The website's rendering of a live section, inside its band; null for any other type. */
export function renderLive(block: PublicBlock, band: SectionBand): ReactNode {
  switch (block.type) {
    case "team":
      return (
        <TeamSection eyebrow={block.eyebrow} title={block.title} band={band} />
      );
    case "servicesList":
      // The list says so itself when there are no services yet.
      return (
        <section className={band.className} style={band.style}>
          <ServicesList />
        </section>
      );
    default:
      return null;
  }
}

/** The people (About › Team). Left out entirely, band and all, when nobody is listed. */
async function TeamSection({
  eyebrow,
  title,
  band,
}: {
  eyebrow: string;
  title: string;
  band: SectionBand;
}) {
  const locale = await getLocale();
  if ((await getTeam(locale)).length === 0) return null;
  return (
    <section className={band.className} style={band.style}>
      <div className="shell py-[clamp(4rem,9vw,7rem)]">
        <div className="mb-12 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            {eyebrow && <p className="t-eyebrow text-muted">{eyebrow}</p>}
            <h2 className={eyebrow ? "t-h2 mt-4" : "t-h2"}>{title}</h2>
          </div>
        </div>
        <TeamGrid />
      </div>
    </section>
  );
}
