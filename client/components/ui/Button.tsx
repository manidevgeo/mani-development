import { LocaleLink as Link } from "@/i18n/LocaleLink";
import type { ComponentProps, ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { cx } from "@/lib/format";

type Variant = "primary" | "accent" | "outline" | "ghost" | "light" | "onPhoto" | "danger";
type Size = "sm" | "md" | "lg";

const base =
  "relative inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium tracking-[0.01em] transition-[background-color,color,border-color,box-shadow,transform] duration-300 ease-(--ease-arch) disabled:cursor-not-allowed disabled:opacity-55 active:translate-y-px select-none";

// Brand palette only (brand book p.14–15): black, off-white, gold. Gold always carries black text.
const variants: Record<Variant, string> = {
  primary: "bg-ink text-paper hover:bg-gold hover:text-[var(--brand-black)]",
  accent: "bg-gold text-[var(--brand-black)] hover:bg-ink hover:text-paper",
  outline: "border border-line-strong text-ink hover:border-ink hover:bg-ink hover:text-paper",
  ghost: "text-ink hover:bg-paper-2",
  // For black bands (surface-night): off-white button, gold on hover.
  light: "bg-night-ink text-night hover:bg-gold hover:text-[var(--brand-black)]",
  // A secondary action over a photograph: a white hairline that fills white on hover.
  onPhoto: "border border-white/60 text-white hover:border-white hover:bg-white hover:text-[var(--brand-black)]",
  danger: "bg-danger text-white hover:brightness-110",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-[0.82rem]",
  md: "h-11 px-5 text-[0.9rem]",
  lg: "h-13 px-7 text-[0.95rem]",
};

/**
 * `btn btn-<variant>` are hooks for the website skin (globals.css › Website skin), which gives the
 * public pages gold, slightly rounded buttons; the admin keeps the utility colors below.
 */
export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cx("btn", `btn-${variant}`, base, variants[variant], sizes[size], className);
}

type CommonProps = { variant?: Variant; size?: Size; children: ReactNode };

export function Button({
  variant,
  size,
  loading,
  className,
  children,
  ...rest
}: CommonProps & ComponentProps<"button"> & { loading?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      // Defaults to type="button" so buttons inside dialogs never submit an enclosing form by accident.
      className={buttonClass(variant, size, className)}
      disabled={loading || rest.disabled}
      aria-busy={loading || undefined}
    >
      {loading && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant,
  size,
  className,
  children,
  ...rest
}: CommonProps & ComponentProps<typeof Link>) {
  return (
    <Link className={buttonClass(variant, size, className)} {...rest}>
      {children}
    </Link>
  );
}

/** The look of a TextLink (also used by the live editor for a link's label edited in place). */
export const textLinkClass = (className?: string) =>
  cx("inline-flex items-center border-b border-gold pb-1 text-[0.95rem] font-medium text-accent-fg transition-colors hover:border-current", className);

/** Understated underlined text link, used in editorial sections. */
export function TextLink({ className, children, ...rest }: ComponentProps<typeof Link>) {
  return (
    <Link
      className={textLinkClass(className)}
      {...rest}
    >
      {children}
    </Link>
  );
}
