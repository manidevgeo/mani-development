"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { X } from "lucide-react";
import { useRequest } from "@/components/request/RequestDialog";
import { ServiceIcon } from "@/components/sections/ServiceIcon";
import { buttonClass } from "@/components/ui/Button";
import { useTranslation } from "@/i18n/client";
import { cx } from "@/lib/format";

export type GridService = { id: string; slug: string; title: string; summary: string; features: string[] };

/**
 * The service cards (the design's grid): a gold line icon, the name, one line and an arrow. A card
 * opens the service's details (its points) with the button that asks for a call about it.
 * `rows`: how many cards each row holds on wide screens (the design's 4 + 5 for nine services).
 */
export function ServiceGrid({ services, rows }: { services: GridService[]; rows: number[] }) {
  const [shown, setShown] = useState<number | null>(null);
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
    <>
      <ul
        style={{ "--cols": String(cols) } as CSSProperties}
        className="grid gap-[1.125rem] min-[521px]:grid-cols-2 min-[1001px]:grid-cols-[repeat(var(--cols),minmax(0,1fr))] min-[1600px]:gap-6 min-[2200px]:gap-8"
      >
        {services.map((s, i) => (
          <li key={s.id} style={{ "--span": String(cols / rows[rowOf(i)]) } as CSSProperties} className="min-[1001px]:[grid-column:span_var(--span)/span_var(--span)]">
            <button
              type="button"
              onClick={() => setShown(i)}
              aria-haspopup="dialog"
              className={cx(
                "glass glass-hover group relative flex h-full w-full cursor-pointer flex-col pb-5 text-start min-[521px]:min-h-[12.5rem]",
                "min-[1600px]:min-h-[16rem] min-[1600px]:pb-8 min-[2200px]:min-h-[20rem]",
                small(i) ? "px-3.5 pt-6 min-[1600px]:px-6 min-[1600px]:pt-8" : "px-[1.375rem] pt-[1.625rem] min-[1600px]:px-8 min-[1600px]:pt-9",
              )}
            >
              <ServiceIcon slug={s.slug} index={i} className="min-[1600px]:size-12 min-[2200px]:size-14" />
              <h3
                className={cx(
                  "mt-4 mb-2 leading-[1.15] font-bold text-white min-[1600px]:mt-6 min-[1600px]:mb-3",
                  small(i) ? "text-[0.875rem] min-[1600px]:text-[1.125rem] min-[2200px]:text-[1.375rem]" : "text-[1rem] wrap-anywhere min-[1600px]:text-[1.3125rem] min-[2200px]:text-[1.625rem]",
                )}
              >
                {s.title}
              </h3>
              <p className="max-w-[85%] text-[0.78rem] leading-[1.55] text-[#cfcac0] min-[1600px]:text-[0.9375rem] min-[2200px]:text-[1.125rem]">{s.summary}</p>
              <span aria-hidden className="absolute end-[1.125rem] bottom-3.5 text-gold transition-transform duration-300 group-hover:translate-x-1 rtl:-scale-x-100 rtl:group-hover:-translate-x-1 min-[1600px]:end-6 min-[1600px]:bottom-5 min-[1600px]:text-[1.25rem]">
                →
              </span>
            </button>
          </li>
        ))}
      </ul>
      <ServiceDetails service={shown === null ? null : services[shown]} onClose={() => setShown(null)} />
    </>
  );
}

/** The design's details dialog: the name, its line, its points and the request button. */
function ServiceDetails({ service, onClose }: { service: GridService | null; onClose: () => void }) {
  const { t } = useTranslation("common");
  const request = useRequest();
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  const titleId = useId();
  // Kept while the dialog closes, so its text doesn't vanish mid-transition.
  const [last, setLast] = useState(service);
  if (service && service !== last) setLast(service);
  const s = service ?? last;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (service && !d.open) {
      opener.current = document.activeElement;
      d.showModal();
    } else if (!service && d.open) {
      d.close();
      if (opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus();
    }
  }, [service]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="modal m-auto w-[min(27.5rem,92vw)] overflow-visible bg-transparent p-0"
    >
      <div className="relative max-h-[90dvh] overflow-y-auto rounded-[12px] border border-[rgb(181_151_91/0.4)] bg-[#1b1a17] px-[1.625rem] py-[1.875rem] text-white">
        <button
          type="button"
          onClick={onClose}
          aria-label={t("a11y.closeDialog")}
          className="absolute top-2 end-2 grid size-11 place-items-center text-white/80 transition-colors hover:text-white"
        >
          <X aria-hidden className="size-6" strokeWidth={1.5} />
        </button>
        {s && (
          <>
            <h2 id={titleId} className="pe-10 text-[1.5rem] leading-tight font-bold">
              {s.title}
            </h2>
            {s.summary && <p className="mt-2 text-[#bdb8ad]">{s.summary}</p>}
            {s.features.length > 0 && (
              <ul className="mt-3.5 mb-[1.375rem] list-disc ps-[1.125rem] text-[#e6e2d8] marker:text-gold">
                {s.features.map((f, i) => (
                  <li key={i} className="my-2">
                    {f}
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              className={buttonClass("accent", "lg", cx("w-full", !s.features.length && "mt-6"))}
              onClick={() => {
                const slug = s.slug;
                onClose();
                // Once this dialog has closed and handed focus back to its card, so the request form
                // returns focus there too.
                requestAnimationFrame(() => request.open(slug));
              }}
            >
              {t("request.open")}
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;
