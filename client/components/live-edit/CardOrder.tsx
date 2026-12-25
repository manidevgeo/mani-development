"use client";

// Changes the place of a card among its siblings: one step with the arrows, or anywhere by dragging
// the handle onto another card.
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, GripVertical } from "lucide-react";
import { useT } from "@/components/admin/i18n";
import { BarTool } from "./BarTool";
import type { Looks } from "./looks";

type Card = { scope: string; path: string };
type Place = { path: string; el: HTMLElement };

/** The cards of the same list as the page draws them now, in their order. */
function siblings(card: Card, looks: Looks): Place[] {
  const list = looks.move?.(card.scope, card.path)?.list;
  if (!list) return [];
  const found: Place[] = [];
  for (const el of document.querySelectorAll<HTMLElement>(`[data-ed-scope="${CSS.escape(card.scope)}"][data-ed-box]`)) {
    const path = el.dataset.edBox ?? "";
    if (el.getClientRects().length && looks.move?.(card.scope, path)?.list === list && !found.some((x) => x.path === path)) found.push({ path, el });
  }
  return found;
}

/** Near the top or bottom of the screen the page scrolls along. */
const EDGE = 110;
const SCROLL = 14;

/** `looks`: always as they are at the time of the call. */
export function CardOrder({ card, looks, bar }: { card: Card; looks: Looks; bar: RefObject<HTMLElement | null> }) {
  const t = useT();
  const [at, setAt] = useState({ index: 0, count: 0 });
  const [dragging, setDragging] = useState(false);
  const mark = useRef<HTMLDivElement>(null);
  const stop = useRef<(() => void) | null>(null);
  const { scope, path } = card;

  // Follows the page: a card may also be moved, added or removed in the side panel.
  useEffect(() => {
    const look = () => {
      const all = siblings({ scope, path }, looks);
      const index = all.findIndex((x) => x.path === path);
      setAt((now) => (now.index === index && now.count === all.length ? now : { index, count: all.length }));
    };
    const first = requestAnimationFrame(look);
    const id = window.setInterval(look, 200);
    return () => {
      cancelAnimationFrame(first);
      window.clearInterval(id);
    };
  }, [scope, path, looks]);
  useEffect(() => () => stop.current?.(), []);

  const moveTo = (other: string | undefined) => {
    if (!other || other === path) return;
    // The caret would stay where the card was.
    if (document.activeElement instanceof HTMLElement && document.activeElement.isContentEditable) document.activeElement.blur();
    looks.move?.(scope, path)?.to(other);
  };
  const step = (by: number) => {
    const all = siblings(card, looks);
    moveTo(all[all.findIndex((x) => x.path === path) + by]?.path);
  };

  const drag = (start: ReactPointerEvent) => {
    if (start.button !== 0) return;
    start.preventDefault();
    let [x, y] = [start.clientX, start.clientY];
    let over: Place | null = null;
    let moved = false;
    let frame = 0;
    setDragging(true);
    // The bar would lie over the cards it is dragged to.
    if (bar.current) Object.assign(bar.current.style, { opacity: "0.35", pointerEvents: "none" });
    const follow = () => {
      frame = requestAnimationFrame(follow);
      if (!moved) return;
      if (y < EDGE) window.scrollBy({ top: -SCROLL, behavior: "instant" });
      else if (y > window.innerHeight - EDGE) window.scrollBy({ top: SCROLL, behavior: "instant" });
      over = siblings(card, looks).find(({ path: other, el }) => {
        const r = el.getBoundingClientRect();
        return other !== path && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
      }) ?? null;
      const m = mark.current;
      if (!m) return;
      m.style.display = over ? "block" : "none";
      if (!over) return;
      const r = over.el.getBoundingClientRect();
      Object.assign(m.style, { transform: `translate(${r.left}px, ${r.top}px)`, width: `${r.width}px`, height: `${r.height}px` });
    };
    const onMove = (e: PointerEvent) => {
      [x, y] = [e.clientX, e.clientY];
      moved ||= Math.hypot(x - start.clientX, y - start.clientY) > 4;
    };
    const end = () => {
      stop.current = null;
      cancelAnimationFrame(frame);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", drop);
      document.removeEventListener("pointercancel", end);
      document.removeEventListener("keydown", onKey, true);
      if (bar.current) Object.assign(bar.current.style, { opacity: "", pointerEvents: "" });
      setDragging(false);
    };
    const drop = () => {
      end();
      moveTo(over?.path);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      end();
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", drop);
    document.addEventListener("pointercancel", end);
    document.addEventListener("keydown", onKey, true);
    stop.current = end;
    follow();
  };

  if (at.count < 2) return null;
  return (
    <span role="group" aria-label={t("Order of the cards")} className="inline-flex items-center">
      {/* The arrows do the same from the keyboard. */}
      <span onPointerDown={drag} title={t("Drag onto another card to change the order")} data-ed-card-grip="" className="grid h-8 w-7 cursor-grab touch-none place-items-center text-ink-soft hover:bg-paper-2 hover:text-ink">
        <GripVertical aria-hidden className="size-4" />
      </span>
      <BarTool label={t("Move the card earlier")} disabled={at.index <= 0} onClick={() => step(-1)}>
        <ArrowLeft aria-hidden className="size-4 rtl:-scale-x-100" />
      </BarTool>
      <span aria-live="polite" className="min-w-9 text-center text-[0.75rem] whitespace-nowrap tabular-nums">
        {at.index + 1} / {at.count}
      </span>
      <BarTool label={t("Move the card later")} disabled={at.index >= at.count - 1} onClick={() => step(1)}>
        <ArrowRight aria-hidden className="size-4 rtl:-scale-x-100" />
      </BarTool>
      {dragging && createPortal(<div ref={mark} data-ed-chrome="" aria-hidden className="pointer-events-none fixed top-0 left-0 z-[65] hidden rounded-[12px] border-4 border-gold bg-gold/25" />, document.body)}
    </span>
  );
}
