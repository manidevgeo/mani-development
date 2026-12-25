"use client";

// While editing, "Add photo" on every container, card and section that can hold one, and a dashed
// frame where a container has empty room. They lie over the page, so they never move anything on it.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ImagePlus } from "lucide-react";
import { useT } from "@/components/admin/i18n";
import { cx } from "@/lib/format";
import { FREE_ROOM } from "@/lib/box-images";
import { CHROME_STYLE } from "@/lib/style";
import type { Looks } from "./looks";
import { roomOf } from "./measure-room";

export const HOLDERS = '[data-ed-kind="container"],[data-ed-kind="band"],[data-ed-kind="opening"]';
const EVERY_MS = 400;
/** The round call and chat buttons at the side of the screen. */
const SIDE_BUTTONS = 72;
const CHIP = { width: 104, height: 30 };

type Spot = { scope: string; path: string; label: string; left: number; top: number; small: boolean; empty: { left: number; top: number; width: number; height: number } | null };

/** Which containers are near the screen, and where their button goes (in the page's own coordinates). */
function findSpots(looks: Looks): Spot[] {
  const spots: Spot[] = [];
  const screen = document.documentElement.clientWidth;
  for (const el of document.querySelectorAll<HTMLElement>(HOLDERS)) {
    const scope = el.dataset.edScope ?? "";
    const r = el.getBoundingClientRect();
    if (r.width < 60 || r.height < 40 || r.bottom < -300 || r.top > window.innerHeight + 300 || !looks.can(scope) || el.closest("[inert]")) continue;
    const path = el.dataset.edBox ?? "";
    const [x, y] = [window.scrollX, window.scrollY];
    const room = roomOf(el, !!looks.get(scope, path)?.height);
    const stretch = room.free >= FREE_ROOM ? { top: r.height - (room.pad ?? 0) - room.free + 12, height: room.free - 12 + Math.max(0, (room.pad ?? 0) - 12) } : room.gap && room.gap.height >= FREE_ROOM ? { top: room.gap.top + 8, height: room.gap.height - 16 } : null;
    const empty = stretch && { left: Math.round(r.left + x + 12), top: Math.round(r.top + y + stretch.top), width: Math.round(r.width - 24), height: Math.round(stretch.height) };
    const small = r.width < 220;
    const width = small ? CHIP.height : CHIP.width;
    const spot = {
      scope,
      path,
      label: el.dataset.edLabel ?? "",
      left: empty ? empty.left + (empty.width - width) / 2 : Math.round(Math.min(r.right, screen - (screen >= 701 ? SIDE_BUTTONS : 0)) + x - width - 8),
      top: empty ? empty.top + (empty.height - CHIP.height) / 2 : Math.round(r.top + y + 8),
      small,
      empty,
    };
    // Two in the same corner stand under each other.
    while (spots.some((s) => Math.abs(s.top - spot.top) < CHIP.height && Math.abs(s.left - spot.left) < width)) spot.top += CHIP.height + 4;
    spots.push(spot);
  }
  return spots;
}

export function PhotoSpots({ looks, onChoose }: { looks: Looks; onChoose: (scope: string, path: string) => void }) {
  const t = useT();
  const [spots, setSpots] = useState<Spot[]>([]);
  useEffect(() => {
    const look = () => {
      const next = findSpots(looks);
      setSpots((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    };
    look();
    const id = window.setInterval(look, EVERY_MS);
    return () => window.clearInterval(id);
  }, [looks]);

  return createPortal(
    <div data-ed-chrome="" role="group" aria-label={t("Places for photos")} style={CHROME_STYLE} className="absolute top-0 left-0 z-40">
      {spots.map((s, i) => {
        const label = t("Add photo: {name}", { name: looks.name(s.scope, s.path, s.label) });
        return (
          <span key={`${s.scope} ${s.path} ${i}`}>
            {s.empty && <span aria-hidden className="pointer-events-none absolute rounded-[8px] border-2 border-dashed border-gold bg-gold/10" style={s.empty} />}
            <button
              type="button"
              aria-label={label}
              title={label}
              onClick={() => onChoose(s.scope, s.path)}
              style={{ left: s.left, top: s.top, height: CHIP.height, width: s.small ? CHIP.height : CHIP.width }}
              className={cx(
                "absolute inline-flex items-center justify-center gap-1.5 rounded-full border border-line-strong bg-card text-[0.75rem] font-medium whitespace-nowrap text-ink shadow-card transition-opacity hover:border-gold hover:opacity-100 focus-visible:opacity-100",
                s.empty ? "border-gold" : "opacity-75",
              )}
            >
              <ImagePlus aria-hidden className="size-3.5 shrink-0" />
              {!s.small && t("Add photo")}
            </button>
          </span>
        );
      })}
    </div>,
    document.body,
  );
}
