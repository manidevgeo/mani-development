"use client";

import Image from "next/image";
import type { CSSProperties } from "react";
import { useSiteSettings } from "@/components/layout/SiteSettings";
import { useSiteImage } from "@/components/site-edit/SiteEdit";
import type { ApiImage } from "@/lib/api";
import { cx } from "@/lib/format";

/**
 * The MANI DEVELOPMENT logo, drawn only from the client's official PNG files (public/brand, copied
 * unchanged from "MANI DEVELOPMENT LOGO/"). Brand book p.16–17 and p.23: never redraw, recolor,
 * stretch or re-space it; the Latin version, with the symbol beside or above the name.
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
    <span data-no-zoom className={cx("relative block shrink-0 overflow-hidden", className)} style={{ width: k(w), height: "var(--h)" }}>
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

/**
 * Every language shows the Latin logo, so the brand looks the same whichever language a visitor
 * picks (the client's decision, 2026-12-03). The Georgian files stay in public/brand.
 */
const LOGO_LANG = "en";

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
 * Horizontal lockup (brand book p.16): the symbol on the left, the Latin name beside it, at the same
 * height. The same logo in every language. Set the height with `--h` in className.
 */
export function Logo({ className, tone = "auto", title, style, marks }: { className?: string; tone?: LogoTone; title?: string; style?: CSSProperties; /** The live editor's. */ marks?: Record<string, string> }) {
  return (
    <span
      {...marks}
      // The lockup is artwork: symbol first, then the name, in right-to-left languages too.
      dir="ltr"
      // Gap as in the design mockup: ~16px of clear space between symbol and name at 38px tall.
      className={cx("inline-flex items-center gap-[calc(var(--h)*0.43)] [--h:2.25rem]", className)}
      style={style}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <Toned part="symbol" tone={tone} maxHeight={48} />
      <Toned part={`wordmark-${LOGO_LANG}`} tone={tone} maxHeight={48} />
    </span>
  );
}

/** Stacked logo (symbol above the name), as on the brand book's closing page. */
export function LogoStacked({ className, tone = "auto", title }: { className?: string; tone?: LogoTone; title?: string }) {
  return (
    <span
      className={cx("inline-flex [--h:7rem]", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <Toned part={`logo-${LOGO_LANG}`} tone={tone} maxHeight={160} />
    </span>
  );
}

/** The client's own logo files (Admin › Settings › Logo): for light backgrounds and for dark ones. */
export type CustomLogo = { onLight: ApiImage | null; onDark: ApiImage | null };

/** One uploaded logo file, as tall as --h; its width follows the file (capped, so a very wide file stays in the header). */
function Upload({ image, className }: { image: ApiImage; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small uploaded file, served by the API/CDN at its own size
    <img
      data-no-zoom
      src={image.src}
      alt=""
      width={image.width}
      height={image.height}
      draggable={false}
      decoding="async"
      className={cx("block shrink-0 object-contain object-left select-none", className)}
      style={{ height: "var(--h)", width: "auto", maxWidth: "calc(var(--h) * 7)" }}
    />
  );
}

/**
 * The logo with the website's own choices applied: the files uploaded in Admin › Settings › Logo
 * (the official logo while there are none) at the size set there. `className` sets the standard
 * height as --logo-h (it may change per breakpoint); `scale` is the admin's size in percent.
 * `logos` overrides the saved files (the settings form's preview).
 */
export function BrandLogo({
  className,
  tone = "auto",
  title,
  scale = 100,
  logos,
}: {
  className?: string;
  tone?: LogoTone;
  title?: string;
  scale?: number;
  logos?: CustomLogo;
}) {
  const settings = useSiteSettings();
  // On the website's dark bars the admin changes the file where it is shown (the edit page).
  const site = useSiteImage("settings.logo");
  const own = !logos && tone === "gold" ? site : {};
  const files = logos ?? { onLight: settings.logoOnLight, onDark: own.image ?? settings.logoOnDark };
  // Inline, so it wins over the standard height the logo's own classes set.
  const style = { "--h": `calc(var(--logo-h, 2.25rem) * ${scale / 100})` } as CSSProperties;
  // With one file only, it serves both backgrounds.
  const light = files.onLight ?? files.onDark;
  const dark = files.onDark ?? files.onLight;
  if (!light || !dark) return <Logo className={className} tone={tone} title={title} style={style} marks={own.marks} />;
  return (
    <span {...own.marks} className={cx("inline-flex items-center", className)} style={style} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {tone === "auto" ? (
        <>
          <Upload image={light} className="dark:hidden" />
          <Upload image={dark} className="hidden dark:block" />
        </>
      ) : (
        <Upload image={tone === "black" ? light : dark} />
      )}
    </span>
  );
}
