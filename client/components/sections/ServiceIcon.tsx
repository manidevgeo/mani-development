import { SiteIcon } from "@/components/site-edit/SiteEdit";
import type { DrawnIcon } from "@/components/ui/LibraryIcon";
import { cx } from "@/lib/format";

/**
 * A service's icon: the one chosen on the edit page ("service.<id>.icon"), else one that fits the
 * service's address (its slug, the same in every language); a service that matches none takes one
 * by its position.
 */
const MATCH: [RegExp, DrawnIcon][] = [
  [/(^|-)(land|plot)(-|$)/, "plot"],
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
const ORDER: DrawnIcon[] = ["helmet", "drafting", "gear", "document", "buildings", "drop", "pipes", "digger", "shield", "office"];

export function serviceIconName(slug: string, index: number): DrawnIcon {
  return MATCH.find(([re]) => re.test(slug))?.[1] ?? ORDER[index % ORDER.length]!;
}

/** `id`: the service's; without it (a new one in the admin's form) the icon its address gives. */
export function ServiceIcon({ id, slug, index, className }: { id?: string; slug: string; index: number; className?: string }) {
  return <SiteIcon k={`service.${id ?? "new"}.icon`} name={serviceIconName(slug, index)} className={cx("size-[2.375rem] text-gold", className)} />;
}
