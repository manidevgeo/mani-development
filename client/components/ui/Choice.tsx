import { useId, type ReactNode } from "react";
import { Check } from "lucide-react";
import { cx } from "@/lib/format";

/**
 * Choice controls in the form style of Field.tsx: native radios and checkboxes (keyboard, screen
 * readers and autofill work as usual) drawn as square-cornered tiles at least 44px tall, so they are
 * easy to tap. A radio's dot is a true circle (DESIGN.md: circles only where they mean one).
 */

type GroupProps = {
  legend: string;
  required?: boolean;
  error?: string;
  hint?: ReactNode;
  className?: string;
  /** Two columns from the small breakpoint (long lists in a full-width field). */
  columns?: 1 | 2;
  children: (props: { "aria-describedby"?: string; invalid: boolean }) => ReactNode;
};

/** A labelled group of choices (fieldset + legend), with the hint or error under it. */
export function ChoiceGroup({ legend, required, error, hint, className, columns = 1, children }: GroupProps) {
  const id = useId();
  const msgId = `${id}-msg`;
  return (
    <fieldset className={cx("m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0", className)} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? msgId : undefined}>
      <legend className="mb-1.5 p-0 text-[0.82rem] font-medium text-ink-soft">
        {legend}
        {required && (
          <span aria-hidden className="ml-0.5 text-muted">
            *
          </span>
        )}
      </legend>
      <div className={cx("grid gap-2", columns === 2 && "sm:grid-cols-2")}>{children({ "aria-describedby": error || hint ? msgId : undefined, invalid: !!error })}</div>
      {error ? (
        <p id={msgId} role="alert" className="text-[0.8rem] text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={msgId} className="text-[0.8rem] text-muted">
          {hint}
        </p>
      ) : null}
    </fieldset>
  );
}

type OptionProps = {
  type: "radio" | "checkbox";
  name: string;
  value: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  onBlur?: () => void;
  disabled?: boolean;
  invalid?: boolean;
};

/** One choice in a ChoiceGroup: a bordered tile that turns ink-bordered when chosen. */
export function ChoiceOption({ type, name, value, label, checked, onChange, onBlur, disabled, invalid }: OptionProps) {
  return (
    <label
      className={cx(
        "group flex min-h-11 cursor-pointer items-center gap-3 border bg-card px-3.5 py-2.5 text-[0.95rem] leading-snug text-ink transition-[border-color,box-shadow] duration-200",
        "hover:border-ink/40 has-[:checked]:border-ink has-[:checked]:ring-1 has-[:checked]:ring-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
        invalid ? "border-danger" : "border-line-strong",
        disabled && "cursor-not-allowed opacity-60",
      )}
    >
      <input
        type={type}
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        onBlur={onBlur}
        className="peer sr-only"
      />
      <Indicator type={type} />
      <span className="min-w-0">{label}</span>
    </label>
  );
}

/** The drawn box or dot. It follows the native input before it (peer). */
function Indicator({ type }: { type: "radio" | "checkbox" }) {
  return type === "radio" ? (
    <span
      aria-hidden
      className="grid size-[1.125rem] shrink-0 place-items-center rounded-full border border-line-strong bg-card transition-colors peer-checked:border-ink peer-checked:[&>span]:scale-100"
    >
      <span className="size-2 scale-0 rounded-full bg-ink transition-transform duration-150" />
    </span>
  ) : (
    <span
      aria-hidden
      className="grid size-[1.125rem] shrink-0 place-items-center border border-line-strong bg-card text-paper transition-colors peer-checked:border-ink peer-checked:bg-ink peer-checked:[&>svg]:opacity-100"
    >
      <Check className="size-3 opacity-0 transition-opacity duration-150" strokeWidth={3} />
    </span>
  );
}

type CheckboxProps = {
  name: string;
  label: string;
  required?: boolean;
  checked: boolean;
  onChange: (checked: boolean) => void;
  onBlur?: () => void;
  disabled?: boolean;
  error?: string;
  hint?: ReactNode;
  className?: string;
};

/** A single tick box whose label is the question itself (e.g. consent). */
export function SingleCheckbox({ name, label, required, checked, onChange, onBlur, disabled, error, hint, className }: CheckboxProps) {
  const id = useId();
  const msgId = `${id}-msg`;
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label className={cx("flex min-h-11 cursor-pointer items-start gap-3 py-1 text-[0.95rem] leading-snug text-ink", disabled && "cursor-not-allowed opacity-60")}>
        <span className="relative mt-px flex">
          <input
            type="checkbox"
            name={name}
            checked={checked}
            disabled={disabled}
            onChange={(e) => onChange(e.target.checked)}
            onBlur={onBlur}
            aria-invalid={error ? true : undefined}
            aria-describedby={error || hint ? msgId : undefined}
            className="peer sr-only"
          />
          <span
            aria-hidden
            className={cx(
              "grid size-[1.125rem] shrink-0 place-items-center border bg-card text-paper transition-colors peer-checked:border-ink peer-checked:bg-ink peer-checked:[&>svg]:opacity-100 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus",
              error ? "border-danger" : "border-line-strong",
            )}
          >
            <Check className="size-3 opacity-0 transition-opacity duration-150" strokeWidth={3} />
          </span>
        </span>
        <span className="min-w-0">
          {label}
          {required && (
            <span aria-hidden className="ml-0.5 text-muted">
              *
            </span>
          )}
        </span>
      </label>
      {error ? (
        <p id={msgId} role="alert" className="pl-[1.875rem] text-[0.8rem] text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={msgId} className="pl-[1.875rem] text-[0.8rem] text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
