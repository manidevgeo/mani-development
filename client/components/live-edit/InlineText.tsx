"use client";

import { useEffect, useRef, type CSSProperties, type ElementType, type KeyboardEvent } from "react";
import { dirOf } from "@/i18n/config";
import { cx } from "@/lib/format";
import { useAddedLanguage } from "./AddedLanguage";

/**
 * Plain text edited in place (contentEditable, text only). Uncontrolled while typing so the caret
 * never jumps; it re-reads `value` only when `resetKey` changes (e.g. switching language).
 * Single-line fields commit on Enter; multi-line fields allow line breaks. `scope` and `path` name
 * the text for the selection bar (SelectionBar.tsx), which shows its style options while it is chosen.
 */
export function InlineText({
  as: Tag,
  value,
  onChange,
  placeholder,
  label,
  multiline = false,
  maxLength,
  className,
  resetKey,
  lang,
  style,
  scope,
  path,
  solid,
}: {
  /** An element around the text that carries `className`, so sizes chosen for the text are relative to it. */
  as?: ElementType;
  value: string;
  /** `false`: the text can't be kept (nothing to translate yet), and the field shows its value again. */
  onChange: (text: string) => unknown;
  placeholder?: string;
  /** Accessible name, e.g. "Heading (Georgian)". */
  label: string;
  multiline?: boolean;
  maxLength?: number;
  className?: string;
  resetKey?: string;
  lang?: string;
  /** The look the admin gave this text. */
  style?: CSSProperties;
  scope?: string;
  path?: string;
  /** The placeholder is what visitors see while the text is empty, so it isn't dimmed. */
  solid?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const shownLang = useAddedLanguage()?.code ?? lang;

  // Write the value into the element only when (re)starting, not on every keystroke.
  useEffect(() => {
    if (ref.current && ref.current.textContent !== value) ref.current.textContent = value;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deliberately only on reset
  }, [resetKey]);

  const read = () => {
    const el = ref.current;
    if (!el) return;
    let text = (el.innerText ?? el.textContent ?? "").replace(/\u00a0/g, " ");
    if (!multiline) text = text.replace(/\s*\n\s*/g, " ");
    // The browser leaves a line break behind when everything is deleted, which would hide the placeholder.
    if (!text.trim() && el.firstChild) el.textContent = text = "";
    if (maxLength && text.length > maxLength) {
      text = text.slice(0, maxLength);
      el.textContent = text;
    }
    if (onChange(text) === false) el.textContent = value;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Enter" && !multiline) {
      e.preventDefault();
      ref.current?.blur();
    }
    if (e.key === "Escape") ref.current?.blur();
    // Inside a button or a question, Space would press it instead of writing one.
    if (e.key === " " && ref.current?.closest("button, summary")) {
      e.preventDefault();
      document.execCommand("insertText", false, " ");
    }
  };

  const field = (
    <span
      ref={ref}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      role="textbox"
      aria-label={label}
      aria-multiline={multiline || undefined}
      data-placeholder={placeholder}
      data-ed-solid={solid ? placeholder : undefined}
      data-ed-scope={scope}
      data-ed-text={path}
      lang={shownLang}
      dir={shownLang ? dirOf(shownLang) : undefined}
      tabIndex={0}
      spellCheck
      style={style}
      onInput={read}
      onBlur={read}
      onKeyDown={onKeyDown}
      onKeyUp={(e) => {
        if (e.key === " " && ref.current?.closest("button, summary")) e.preventDefault();
      }}
      onPaste={(e: React.ClipboardEvent<HTMLElement>) => {
        // Text only: strip any formatting from the clipboard.
        e.preventDefault();
        const text = e.clipboardData.getData("text/plain");
        document.execCommand("insertText", false, multiline ? text : text.replace(/\s*\n\s*/g, " "));
      }}
      className={cx(
        "cursor-text outline-none focus:ring-2 focus:ring-focus/60 focus:ring-offset-2",
        "empty:before:pointer-events-none empty:before:content-[attr(data-placeholder)]",
        !solid && "empty:before:opacity-45",
        multiline && "whitespace-pre-line",
        Tag ? "block" : className,
      )}
    />
  );
  return Tag ? <Tag className={className}>{field}</Tag> : field;
}
