import { cx } from "@/lib/format";

/**
 * Line icons for the services (redesign 2026-12): drawn in gold on the dark service cards. The
 * services have no icon of their own in the admin, so one is chosen from the service's address
 * (its slug, the same in every language); a service that matches none takes one by its position.
 */
const PATHS = {
  buildings: "M4 20V9l4-2v13M8 20V5l6 2v13M14 20V11l6 2v7M3 20h18",
  drafting: "M4 8h10v12H4zM8 4h8M14 14l6-8 2 2-6 8z",
  document: "M6 3h9l4 4v14H6zM9 12h7M9 16h7",
  helmet: "M4 17a8 8 0 0 1 16 0zM3 17h18v3H3zM12 5v5",
  drop: "M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z",
  pipes: "M4 20V8h6v3M10 11h5a3 3 0 0 1 3 3v6M8 8V4M4 4h8",
  gear: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1",
  digger: "M3 20h12M5 16l3-8h5l2 8M13 8l5-4 2 3M17 20a2 2 0 1 0 4 0",
  shield: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5",
  office: "M4 21V4h10v17M14 9h6v12M3 21h18M7 8h3M7 12h3M7 16h3M17 13h0M17 17h0",
} as const;
type IconName = keyof typeof PATHS;

const MATCH: [RegExp, IconName][] = [
  [/permit|licen|approv/, "document"],
  [/consult/, "buildings"],
  [/manage|supervis/, "document"],
  [/architect|design|plan|interior/, "drafting"],
  // "structural", not "struct": that would also catch "construction".
  [/structural|engineer|system|hvac|electr/, "gear"],
  [/waterproof|insulat/, "drop"],
  [/drain|sewer|plumb|water/, "pipes"],
  [/earth|excavat|machin|demoli|renovat|reconstruct/, "digger"],
  [/secur|cctv|alarm|smart/, "shield"],
  [/commerc|office|retail/, "office"],
  [/apartment|residential|develop/, "buildings"],
  [/house|home|villa|construct|build/, "helmet"],
];
const ORDER: IconName[] = ["helmet", "drafting", "gear", "document", "buildings", "drop", "pipes", "digger", "shield", "office"];

export function serviceIconName(slug: string, index: number): IconName {
  return MATCH.find(([re]) => re.test(slug))?.[1] ?? ORDER[index % ORDER.length];
}

export function ServiceIcon({ slug, index, className }: { slug: string; index: number; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx("size-[2.375rem] text-gold", className)}
    >
      <path d={PATHS[serviceIconName(slug, index)]} />
    </svg>
  );
}
