import type { CSSProperties } from "react";
import { LogoStacked } from "@/components/brand/Logo";
import { cx } from "@/lib/format";

const PIN = "M22 55C20.5 46 3 36 3 21.500a19 19 0 0 1 38 0C41 36 23.500 46 22 55Z";

/** The company's marker on every map: the black pin with the whole logo, symbol and name, on it.
 * Large enough for the name to be read; lib/map-places.ts keeps room for it (MARGIN). */
export function LogoMarker({ className, style, ...marks }: { className?: string; style?: CSSProperties } & Record<`data-${string}`, string>) {
  return (
    <span aria-hidden {...marks} style={style} className={cx("relative block h-[7rem] w-[5.5rem] [filter:drop-shadow(0_3px_6px_rgb(0_0_0/0.4))]", className)}>
      <svg viewBox="0 0 44 56" className="absolute inset-0 size-full">
        <path d={PIN} fill="#0f0e0c" stroke="#fff" strokeWidth="1" strokeLinejoin="round" />
      </svg>
      <LogoStacked tone="gold" className="absolute top-[38.4%] left-1/2 -translate-x-1/2 -translate-y-1/2 [--h:3.4rem]! [filter:drop-shadow(0_0_0.3px_#d4ba84)_drop-shadow(0_0_0.3px_#d4ba84)]" />
    </span>
  );
}

/** The label a marker shows on hover or keyboard focus: the place's full address. Inside a "group". `shift`: px sideways. */
export function MarkerLabel({ children, className, shift = 0 }: { children: string; className?: string; shift?: number }) {
  return (
    <span
      aria-hidden
      data-marker-label
      className={cx(
        "pointer-events-none invisible absolute left-1/2 w-max max-w-56 rounded-[8px] border border-gold/50 bg-[#0f0e0c] px-3.5 py-2 text-center text-[0.9rem] leading-snug font-semibold wrap-anywhere text-[#e3cfa0] opacity-0 shadow-card transition-opacity group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100",
        className,
      )}
      style={{ transform: `translateX(calc(-50% + ${shift}px))` }}
    >
      {children}
    </span>
  );
}
