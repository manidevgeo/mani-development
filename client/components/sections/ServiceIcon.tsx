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
  digger: "M3 20h12M5 16l3-8h5l2 8M13 8l5-4 2 3M17 20a2 2 0 1 0 4 0",
  shield: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5",
  office: "M4 21V4h10v17M14 9h6v12M3 21h18M7 8h3M7 12h3M7 16h3M17 13h0M17 17h0",
} as const;

/**
 * The company's own icons (MANI_icons_final, 2026-12-23), each on its own grid. The crane and gear
 * lines are a little heavier than in the files, to match the other icons at card size.
 */
const BRAND = {
  crane: { box: 64, stroke: 3, d: "M7 57H30 M14 57V17H23V57 M14 20L23 30L14 40L23 50 M5 17H58L18 5L5 17 M18 5V17 M23 17L43 12 M50 17V36 Q50 43 45 40 M10 57H27" },
  pipes: { box: 48, stroke: 2.6, d: "M8 9 V28 Q8 38 18 38 H37 V28 H18 V9 Z M5 9 H21 M34 26 V40 M5 15 H21" },
  gear: {
    box: 64,
    stroke: 3.4,
    square: true,
    // The square-toothed wheel, then its hub (a circle of radius 9).
    d: "M26 13 L26 7 L38 7 L38 13 L41.192 14.322 L45.435 10.080 L53.920 18.565 L49.678 22.808 L51 26 L57 26 L57 38 L51 38 L49.678 41.192 L53.920 45.435 L45.435 53.920 L41.192 49.678 L38 51 L38 57 L26 57 L26 51 L22.808 49.678 L18.565 53.920 L10.080 45.435 L14.322 41.192 L13 38 L7 38 L7 26 L13 26 L14.322 22.808 L10.080 18.565 L18.565 10.080 L22.808 14.322 Z M41 32a9 9 0 1 1-18 0a9 9 0 1 1 18 0z",
  },
} as const;
type IconName = keyof typeof PATHS | keyof typeof BRAND;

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
  [/construct|build/, "crane"],
  [/house|home|villa/, "helmet"],
];
const ORDER: IconName[] = ["helmet", "drafting", "gear", "document", "buildings", "drop", "pipes", "digger", "shield", "office"];

export function serviceIconName(slug: string, index: number): IconName {
  return MATCH.find(([re]) => re.test(slug))?.[1] ?? ORDER[index % ORDER.length];
}

export function ServiceIcon({ slug, index, className }: { slug: string; index: number; className?: string }) {
  const name = serviceIconName(slug, index);
  const icon: { box: number; stroke: number; square?: boolean; d: string } = name in BRAND ? BRAND[name as keyof typeof BRAND] : { box: 24, stroke: 1.5, d: PATHS[name as keyof typeof PATHS] };
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${icon.box} ${icon.box}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={icon.stroke}
      strokeLinecap={icon.square ? "square" : "round"}
      strokeLinejoin={icon.square ? "miter" : "round"}
      className={cx("size-[2.375rem] text-gold", className)}
    >
      <path d={icon.d} />
    </svg>
  );
}
