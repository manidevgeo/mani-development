"use client";

import type { CSSProperties } from "react";
import { ServiceIcon } from "@/components/sections/ServiceIcon";
import { SiteBoxLink, SiteIcon, SiteText, useSiteOrder } from "@/components/site-edit/SiteEdit";
import { cx } from "@/lib/format";

export type GridService = { id: string; slug: string; title: string; summary: string };

/**
 * The service cards (the design's grid): a gold line icon, the name, one line and an arrow. A card
 * leads to the service's own page (/services/<slug>).
 * `rows`: how many cards each row holds on wide screens (the design's 4 + 5 for nine services).
 */
export function ServiceGrid({ services: drawn, rows }: { services: GridService[]; rows: number[] }) {
  const services = useSiteOrder("service", drawn);
  // The fewest grid columns every row divides evenly (rows of 4 and 5 → 20). The least common
  // multiple, not the product: three rows of 4/4/5 would otherwise need 80 columns, whose gaps alone
  // are wider than the grid.
  const cols = rows.reduce((a, b) => lcm(a, b), 1);
  const rowOf = (i: number) => {
    let start = 0;
    for (let r = 0; r < rows.length; r++) {
      if (i < start + rows[r]) return r;
      start += rows[r];
    }
    return rows.length - 1;
  };
  const small = (i: number) => rows.length > 1 && rowOf(i) > 0 && rows[rowOf(i)] > rows[0];

  return (
    <ul
      style={{ "--cols": String(cols) } as CSSProperties}
      data-spans=""
      className="grid gap-[1.125rem] min-[521px]:grid-cols-2 min-[1001px]:grid-cols-[repeat(var(--cols),minmax(0,1fr))] min-[1600px]:gap-6 min-[2200px]:gap-8"
    >
      {services.map((s, i) => (
        <li key={s.id} style={{ "--span": String(cols / rows[rowOf(i)]) } as CSSProperties} className="min-[1001px]:[grid-column:span_var(--span)/span_var(--span)]">
          <SiteBoxLink
            k={`service.${s.id}.card`}
            href={`/services/${s.slug}`}
            layout="flex flex-col"
            className={cx(
              "glass glass-hover group relative flex h-full w-full flex-col pb-5 min-[521px]:min-h-[12.5rem]",
              "min-[1600px]:min-h-[16rem] min-[1600px]:pb-8 min-[2200px]:min-h-[20rem]",
              small(i) ? "px-3.5 pt-6 min-[1600px]:px-6 min-[1600px]:pt-8" : "px-[1.375rem] pt-[1.625rem] min-[1600px]:px-8 min-[1600px]:pt-9",
            )}
          >
            <ServiceIcon id={s.id} slug={s.slug} index={i} className="min-[1600px]:size-12 min-[2200px]:size-14" />
            <h3
              className={cx(
                "mt-4 mb-2 leading-[1.15] font-bold text-white min-[1600px]:mt-6 min-[1600px]:mb-3",
                small(i) ? "text-[0.875rem] min-[1600px]:text-[1.125rem] min-[2200px]:text-[1.375rem]" : "text-[1rem] wrap-anywhere min-[1600px]:text-[1.3125rem] min-[2200px]:text-[1.625rem]",
              )}
            >
              <SiteText k={`service.${s.id}.title`}>{s.title}</SiteText>
            </h3>
            <p className="max-w-[85%] text-[0.78rem] leading-[1.55] text-[#cfcac0] min-[1600px]:text-[0.9375rem] min-[2200px]:text-[1.125rem]"><SiteText k={`service.${s.id}.summary`} multiline>{s.summary}</SiteText></p>
            <SiteIcon k="icon.card-arrow" glyph="→" className="absolute end-[1.125rem] bottom-3.5 text-gold transition-transform duration-300 group-hover:translate-x-1 rtl:-scale-x-100 rtl:group-hover:-translate-x-1 min-[1600px]:end-6 min-[1600px]:bottom-5 min-[1600px]:text-[1.25rem]" />
          </SiteBoxLink>
        </li>
      ))}
    </ul>
  );
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;
