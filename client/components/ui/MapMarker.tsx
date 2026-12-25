import type { CSSProperties } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { cx } from "@/lib/format";

/** The company's marker on every map: Google's pin shape in black, with the logo's "M" on it. Its point is the bottom center.
 * The logo's lines are hairlines at this size: the glow makes them readable without redrawing them. */
export function MapMarker({ className, style, ...marks }: { className?: string; style?: CSSProperties } & Record<`data-${string}`, string>) {
  return (
    <span aria-hidden {...marks} className={cx("relative block h-[4.2rem] w-[3.3rem] [filter:drop-shadow(0_2px_4px_rgb(0_0_0/0.4))]", className)} style={style}>
      <svg viewBox="0 0 44 56" className="absolute inset-0 size-full">
        <path d="M22 55C20.5 46 3 36 3 21.500a19 19 0 0 1 38 0C41 36 23.500 46 22 55Z" fill="#0f0e0c" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <LogoMark tone="gold" className="absolute top-[21%] left-1/2 -translate-x-1/2 [--h:1.5rem]! [filter:drop-shadow(0_0_0.4px_#d4ba84)_drop-shadow(0_0_0.4px_#d4ba84)_drop-shadow(0_0_0.3px_#d4ba84)]" />
    </span>
  );
}
