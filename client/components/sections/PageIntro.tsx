import type { CSSProperties, ReactNode } from "react";
import { cx } from "@/lib/format";

const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

/**
 * Consistent editorial opening for inner pages: the section name, the title and a gold rule on the
 * left; on wide screens the lead sits opposite the title, on its baseline, and a hairline closes
 * the opening. With an `aside` (live figures, e.g. Projects) the lead stays under the title and the
 * aside takes the right-hand column instead.
 */
export function PageIntro({
  eyebrow,
  title,
  lead,
  aside,
}: {
  eyebrow: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  aside?: ReactNode;
}) {
  const leadText = lead && (
    <p className={cx("t-lead rise-in max-w-2xl text-ink-soft", aside ? "mt-8" : undefined)} style={delay(160)}>
      {lead}
    </p>
  );
  return (
    <section className="relative isolate pt-[calc(var(--header-h)+clamp(2.5rem,7vw,6rem))]">
      <div className="shell grid gap-8 border-b border-line pb-[clamp(2.5rem,6vw,4.5rem)] lg:grid-cols-12 lg:items-end lg:gap-x-12">
        <div className={aside ? "lg:col-span-8" : "lg:col-span-7"}>
          <p className="t-eyebrow rise-in text-muted">{eyebrow}</p>
          <h1 className="t-h1 rise-in mt-6 max-w-[18ch]" style={delay(80)}>
            {title}
          </h1>
          <hr className="rule-gold rise-in mt-8 w-20" style={delay(120)} />
          {aside && leadText}
        </div>
        {aside ? (
          <div className="rise-in lg:col-span-4" style={delay(240)}>
            {aside}
          </div>
        ) : (
          leadText && <div className="lg:col-span-5 lg:pb-1">{leadText}</div>
        )}
      </div>
    </section>
  );
}
