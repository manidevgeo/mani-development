import type { CSSProperties, ReactNode } from "react";
import type { BoxProps } from "@/lib/style";

const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

/**
 * The opening of an inner page (the design's About page): the title on the concrete, then the lead in
 * a dark glass panel across the page. With an `aside` (live figures, e.g. Projects) the aside sits
 * opposite the title on wide screens.
 */
export function PageIntro({
  eyebrow,
  title,
  lead,
  aside,
  panel,
  fill = (x) => x,
}: {
  eyebrow: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  aside?: ReactNode;
  /** The lead panel's own background (and, in the live editor, its marks). */
  panel?: BoxProps;
  /** Puts the lead beside the photos added to its panel. */
  fill?: (lead: ReactNode) => ReactNode;
}) {
  return (
    <section className="relative isolate pt-[calc(var(--header-h)+env(safe-area-inset-top)+3.875rem)] pb-[1.125rem]">
      <div className="mx-auto max-w-[77.5rem] px-[5vw]">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-x-12">
          <div className={aside ? "lg:col-span-8" : "lg:col-span-12"}>
            {eyebrow && <p className="t-eyebrow rise-in text-ink-soft">{eyebrow}</p>}
            <h1 className={eyebrow ? "t-h1 rise-in mt-3" : "t-h1 rise-in"} style={delay(80)}>
              {title}
            </h1>
          </div>
          {aside && (
            <div className="rise-in lg:col-span-4" style={delay(240)}>
              {aside}
            </div>
          )}
        </div>
        {lead && (
          <div className="glass rise-in mt-[1.625rem] p-8 max-[520px]:p-6" {...panel} style={{ ...delay(160), ...panel?.style }}>
            {fill(<p className="max-w-[47.5rem] text-[1rem] leading-[1.55] text-[#e6e2d8]">{lead}</p>)}
          </div>
        )}
      </div>
    </section>
  );
}
