"use client";

import Image from "next/image";
import type { CSSProperties } from "react";
import { useLocale } from "@/i18n/client";
import { cx } from "@/lib/format";

/**
 * The MANI DEVELOPMENT logo, drawn only from the client's official PNG files (public/brand, copied
 * unchanged from "MANI DEVELOPMENT LOGO/"). Brand book p.16–17 and p.23: never redraw, recolor,
 * stretch or re-space it; use the approved Georgian or Latin version, with the symbol beside or
 * above the name.
 *
 * Each source file is a 1400×1400 canvas with the artwork in the middle. The artwork's box is
 * measured once (CROPS) and the rest of the canvas is clipped in CSS, so the image itself is never
 * altered. next/image serves a small resized copy.
 */
type Part = "symbol" | "wordmark-en" | "wordmark-ka" | "logo-en" | "logo-ka";
type Color = "black" | "white" | "gold";
/** "auto" follows the theme: black on the light theme, white on the dark one. */
export type LogoTone = Color | "auto";

// Artwork box inside the 1400×1400 canvas [x, y, w, h], the union over the black, white and gold
// files plus a 2px margin so no antialiased edge is cut.
const CROPS: Record<Part, [number, number, number, number]> = {
  symbol: [353, 394, 700, 568],
  "wordmark-en": [353, 541, 699, 279],
  "wordmark-ka": [354, 562, 728, 284],
  "logo-en": [354, 212, 696, 894],
  "logo-ka": [354, 239, 728, 926],
};
const CANVAS = 1400;

/** One clipped logo file. Its height is the CSS variable --h (set by the caller), width follows. */
function Art({ part, color, maxHeight, className }: { part: Part; color: Color; maxHeight: number; className?: string }) {
  const [x, y, w, h] = CROPS[part];
  // Every length is a multiple of --h, so the logo scales with one variable at any breakpoint.
  const k = (n: number) => `calc(var(--h) * ${(n / h).toFixed(5)})`;
  return (
    <span className={cx("relative block shrink-0 overflow-hidden", className)} style={{ width: k(w), height: "var(--h)" }}>
      <Image
        src={`/brand/${part}-${color}.png`}
        alt=""
        width={CANVAS}
        height={CANVAS}
        // Rendered width of the whole canvas at the largest height this logo is shown at.
        sizes={`${Math.ceil((CANVAS * maxHeight) / h)}px`}
        quality={80}
        draggable={false}
        className="absolute select-none"
        // Inline max-width: the unlayered `img { max-width: 100% }` in globals.css beats utilities.
        style={{ maxWidth: "none", width: k(CANVAS), height: k(CANVAS), left: `calc(${k(x)} * -1)`, top: `calc(${k(y)} * -1)` }}
      />
    </span>
  );
}

/** Renders a part in one color, or (tone "auto") black in the light theme and white in the dark one. */
function Toned({ part, tone, maxHeight }: { part: Part; tone: LogoTone; maxHeight: number }) {
  if (tone !== "auto") return <Art part={part} color={tone} maxHeight={maxHeight} />;
  return (
    <>
      <Art part={part} color="black" maxHeight={maxHeight} className="dark:hidden" />
      <Art part={part} color="white" maxHeight={maxHeight} className="hidden dark:block" />
    </>
  );
}

const lang = (locale: string) => (locale === "ka" ? "ka" : "en");

/** The symbol alone ("M – Monolith"). */
export function LogoMark({ className, tone = "auto", title, style }: { className?: string; tone?: LogoTone; title?: string; style?: CSSProperties }) {
  return (
    <span
      className={cx("inline-flex [--h:1.75rem]", className)}
      style={style}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <Toned part="symbol" tone={tone} maxHeight={64} />
    </span>
  );
}

/**
 * Horizontal lockup (brand book p.16): Latin version with the symbol on the left, Georgian version
 * with the symbol on the right, symbol and name at the same height. Georgian pages show the Georgian
 * logo; English and Russian pages show the Latin one. Set the height with `--h` in className.
 */
export function Logo({ className, tone = "auto", title }: { className?: string; tone?: LogoTone; title?: string }) {
  const l = lang(useLocale());
  return (
    <span
      className={cx("inline-flex items-center [--h:2.25rem]", l === "en" ? "gap-[calc(var(--h)*0.12)]" : "gap-[calc(var(--h)*0.2)]", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {l === "en" && <Toned part="symbol" tone={tone} maxHeight={48} />}
      <Toned part={`wordmark-${l}`} tone={tone} maxHeight={48} />
      {l === "ka" && <Toned part="symbol" tone={tone} maxHeight={48} />}
    </span>
  );
}

/** Stacked logo (symbol above the name), as on the brand book's closing page. */
export function LogoStacked({ className, tone = "auto", title }: { className?: string; tone?: LogoTone; title?: string }) {
  const l = lang(useLocale());
  return (
    <span
      className={cx("inline-flex [--h:7rem]", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <Toned part={`logo-${l}`} tone={tone} maxHeight={160} />
    </span>
  );
}
