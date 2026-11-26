// Live sections: their items come from the admin's own lists (team members, services). Server
// components that read the API, so only the website renders them (never the live editor, which
// shows a placeholder card instead). Passed to <PageBlocks live={renderLive}>.
import type { ReactNode } from "react";
import { ServicesList } from "@/components/sections/ServicesList";
import { TeamGrid } from "@/components/sections/TeamGrid";
import { getLocale } from "@/i18n/server";
import type { PublicBlock } from "@/lib/api";
import { getTeam } from "@/lib/public-api";

/** The website's rendering of a live section; null for any other type. */
export function renderLive(block: PublicBlock): ReactNode {
  switch (block.type) {
    case "team":
      return <TeamSection eyebrow={block.eyebrow} title={block.title} />;
    case "servicesList":
      return <ServicesList />;
    default:
      return null;
  }
}

/** The people (About › Team). Left out entirely when nobody is listed. */
async function TeamSection({ eyebrow, title }: { eyebrow: string; title: string }) {
  const locale = await getLocale();
  if ((await getTeam(locale)).length === 0) return null;
  return (
    <div className="shell py-[clamp(4rem,9vw,7rem)]">
      <div className="mb-12 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          {eyebrow && <p className="t-eyebrow text-muted">{eyebrow}</p>}
          <h2 className={eyebrow ? "t-h2 mt-4" : "t-h2"}>{title}</h2>
        </div>
      </div>
      <TeamGrid />
    </div>
  );
}
