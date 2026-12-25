import type { ReactNode } from "react";
import { cx } from "@/lib/format";

/** A button of the selection bar. */
export function BarTool({ label, onClick, pressed, disabled, wide, children }: { label: string; onClick: () => void; pressed?: boolean; disabled?: boolean; wide?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      // The caret stays in the text.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cx(
        "inline-flex h-8 items-center justify-center gap-1.5 text-[0.78rem] whitespace-nowrap transition-colors disabled:opacity-30",
        wide ? "px-2" : "w-8",
        pressed ? "bg-ink text-paper" : "text-ink-soft hover:bg-paper-2 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}
