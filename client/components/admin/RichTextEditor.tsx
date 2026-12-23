"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Italic, Link2, List, ListOrdered, Quote, Redo2, RemoveFormatting, Underline, Undo2 } from "lucide-react";
import { TextCaseButtons } from "@/components/admin/TextCase";
import { useTranslationRows } from "@/components/admin/Translations";
import { dirOf } from "@/i18n/config";
import { EN_FALLBACK_HINT, RU_FALLBACK_HINT } from "@/components/admin/BiField";
import type { RichTextDoc } from "@/lib/api";
import { cx } from "@/lib/format";
import { isEmptyDoc, isSafeHref } from "@/lib/richtext";
import { CHROME_STYLE } from "@/lib/style";
import { isAllCaps, toCase, type TextCase } from "@/lib/text-case";
import { useT } from "@/components/admin/i18n";

/**
 * Only what the API accepts (API_CONTRACTS §8.1): paragraphs, bulleted and numbered lists, quotes,
 * line breaks; bold, italic, underline and links. Everything else is switched off, so text pasted
 * from Word or Google Docs is reduced to these (headings and tables become plain paragraphs).
 */
const EXTENSIONS = [
  StarterKit.configure({
    heading: false,
    codeBlock: false,
    code: false,
    horizontalRule: false,
    strike: false,
    link: {
      openOnClick: false,
      autolink: true,
      defaultProtocol: "https",
      protocols: ["http", "https", "mailto", "tel"],
      isAllowedUri: (url) => isSafeHref(url),
      shouldAutoLink: (url) => isSafeHref(url),
    },
  }),
];

/**
 * The writing area. The site's base styles remove list bullets, so lists, quotes and links are
 * styled here (Tailwind classes, so they always ship with this component).
 */
const EDITOR_CLASS = [
  "min-h-40 px-3.5 py-3 text-[0.95rem] leading-relaxed text-ink focus:outline-none",
  "[&>*+*]:mt-3 [&_li>*+*]:mt-1",
  "[&_ul]:list-disc [&_ul]:ps-6 [&_ol]:list-decimal [&_ol]:ps-6 [&_li]:ps-1",
  "[&_ul_ul]:list-[circle] [&_ol_ol]:list-[lower-alpha]",
  "[&_blockquote]:border-s-2 [&_blockquote]:border-accent [&_blockquote]:ps-4 [&_blockquote]:text-ink-soft [&_blockquote]:italic",
  "[&_a]:text-accent-fg [&_a]:underline [&_a]:underline-offset-2",
].join(" ");

type Props = {
  value: RichTextDoc | null;
  onChange: (doc: RichTextDoc | null) => void;
  /** Visible label text; also names the editing area for screen readers. */
  label: ReactNode;
  required?: boolean;
  lang?: string;
  error?: string;
  hint?: string;
};

/**
 * Rich text edited in place on the live page: the text keeps the page's own look (`className`),
 * and the formatting toolbar floats above it while it has focus.
 */
export function InlineRichText({
  value,
  onChange,
  label,
  lang,
  className,
}: {
  value: RichTextDoc | null;
  onChange: (doc: RichTextDoc | null) => void;
  label: string;
  lang?: string;
  className?: string;
}) {
  const [linkOpen, setLinkOpen] = useState(false);
  const editor = useEditor({
    extensions: EXTENSIONS,
    content: value ?? "",
    immediatelyRender: false,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": label,
        ...(lang ? { lang, dir: dirOf(lang) } : {}),
        class: cx(
          "min-h-12 cursor-text outline-none focus:ring-2 focus:ring-focus/60 focus:ring-offset-4",
          "[&>*+*]:mt-4 [&_ul]:list-disc [&_ul]:ps-6 [&_ol]:list-decimal [&_ol]:ps-6 [&_ul_ul]:list-[circle] [&_li>*+*]:mt-1",
          "[&_blockquote]:border-s-2 [&_blockquote]:border-accent [&_blockquote]:ps-6 [&_blockquote]:font-display [&_blockquote]:text-[1.25rem] [&_blockquote]:leading-snug [&_blockquote]:text-ink",
          "[&_a]:underline [&_a]:underline-offset-2",
          className,
        ),
      },
      handleKeyDown: (_view, event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
          event.preventDefault();
          event.stopPropagation();
          setLinkOpen(true);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      const doc = ed.getJSON() as RichTextDoc;
      onChange(isEmptyDoc(doc) ? null : doc);
    },
  });

  return (
    <div className="group/rt relative">
      {editor && (
        <div
          style={CHROME_STYLE}
          className="absolute bottom-full left-0 z-30 mb-2 hidden w-max max-w-[min(36rem,90vw)] overflow-hidden rounded-md border border-line bg-card text-left text-[0.9rem] font-normal shadow-card group-focus-within/rt:block"
        >
          <Toolbar editor={editor} linkOpen={linkOpen} setLinkOpen={setLinkOpen} />
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}

export function RichTextEditor({ value, onChange, label, required, lang, error, hint }: Props) {
  const labelId = useId();
  const msgId = useId();
  const [linkOpen, setLinkOpen] = useState(false);

  const editor = useEditor({
    extensions: EXTENSIONS,
    content: value ?? "",
    // The admin renders on the client; this avoids a server/client mismatch warning in Next.js.
    immediatelyRender: false,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": labelId,
        ...(error || hint ? { "aria-describedby": msgId } : {}),
        ...(error ? { "aria-invalid": "true" } : {}),
        ...(lang ? { lang, dir: dirOf(lang) } : {}),
        class: EDITOR_CLASS,
      },
      handleKeyDown: (_view, event) => {
        // Ctrl/⌘ + K opens the link field (and must not reach the admin panel's search shortcut).
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
          event.preventDefault();
          event.stopPropagation();
          setLinkOpen(true);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      const doc = ed.getJSON() as RichTextDoc;
      onChange(isEmptyDoc(doc) ? null : doc);
    },
  });

  return (
    <div className="flex flex-col gap-1.5">
      <span id={labelId} className="text-[0.82rem] font-medium text-ink-soft">
        {label}
        {required && (
          <span aria-hidden className="ml-0.5 text-accent-fg">
            *
          </span>
        )}
      </span>
      <div
        className={cx(
          "overflow-hidden border bg-card transition-[border-color,box-shadow] focus-within:border-ink focus-within:ring-2 focus-within:ring-focus/25",
          error ? "border-danger" : "border-line-strong",
        )}
      >
        {editor ? <Toolbar editor={editor} linkOpen={linkOpen} setLinkOpen={setLinkOpen} /> : <div className="h-10 border-b border-line bg-paper/60" />}
        <EditorContent editor={editor} />
      </div>
      {error ? (
        <p id={msgId} role="alert" className="text-[0.8rem] text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={msgId} className="text-[0.8rem] text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Rewrites the selected text (nothing selected: all of it) in `style`, keeping bold, links and the selection. */
function applyCase(editor: Editor, style: TextCase) {
  editor
    .chain()
    .focus()
    .command(({ tr, state }) => {
      const { from, to, empty } = state.selection;
      const [start, end] = empty ? [0, state.doc.content.size] : [from, to];
      const allCaps = isAllCaps(state.doc.textBetween(start, end, " "));
      const lang = editor.view.dom.lang || undefined;
      const parts: { at: number; old: string; text: string; marks: typeof state.doc.marks }[] = [];
      state.doc.nodesBetween(start, end, (node, pos, parent) => {
        if (!node.isText || !node.text) return;
        const a = Math.max(start, pos);
        const b = Math.min(end, pos + node.nodeSize);
        const old = node.text.slice(a - pos, b - pos);
        const line = state.doc.resolve(a);
        const before = parent && line.parentOffset > 0 ? parent.textBetween(line.parentOffset - 1, line.parentOffset, "", " ") : "";
        parts.push({ at: a, old, text: toCase(old, style, lang, { before, allCaps }), marks: node.marks });
      });
      // From the end, so the earlier positions stay right.
      for (const p of parts.reverse()) if (p.text !== p.old) tr.replaceWith(p.at, p.at + p.old.length, state.schema.text(p.text, p.marks));
      return true;
    })
    .setTextSelection({ from: editor.state.selection.from, to: editor.state.selection.to })
    .run();
}

function Toolbar({ editor, linkOpen, setLinkOpen }: { editor: Editor; linkOpen: boolean; setLinkOpen: (open: boolean) => void }) {
  const t = useT();
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      link: e.isActive("link"),
      href: (e.getAttributes("link").href as string | undefined) ?? "",
      bulletList: e.isActive("bulletList"),
      orderedList: e.isActive("orderedList"),
      blockquote: e.isActive("blockquote"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const run = (fn: (chain: ReturnType<Editor["chain"]>) => ReturnType<Editor["chain"]>) => fn(editor.chain().focus()).run();

  return (
    <div className="border-b border-line bg-paper/60">
      <div role="toolbar" aria-label={t("Text formatting")} className="flex flex-wrap items-center gap-0.5 p-1">
        <Tool label={t("Bold")} shortcut="Ctrl+B" icon={Bold} active={state.bold} onClick={() => run((c) => c.toggleBold())} />
        <Tool label={t("Italic")} shortcut="Ctrl+I" icon={Italic} active={state.italic} onClick={() => run((c) => c.toggleItalic())} />
        <Tool label={t("Underline")} shortcut="Ctrl+U" icon={Underline} active={state.underline} onClick={() => run((c) => c.toggleUnderline())} />
        <Tool label={state.link ? t("Edit link") : t("Add link")} shortcut="Ctrl+K" icon={Link2} active={state.link || linkOpen} onClick={() => setLinkOpen(!linkOpen)} />
        <Divider />
        <Tool label={t("Bulleted list")} shortcut="Ctrl+Shift+8" icon={List} active={state.bulletList} onClick={() => run((c) => c.toggleBulletList())} />
        <Tool label={t("Numbered list")} shortcut="Ctrl+Shift+7" icon={ListOrdered} active={state.orderedList} onClick={() => run((c) => c.toggleOrderedList())} />
        <Tool label={t("Quote")} shortcut="Ctrl+Shift+B" icon={Quote} active={state.blockquote} onClick={() => run((c) => c.toggleBlockquote())} />
        <Divider />
        <TextCaseButtons onPick={(style) => applyCase(editor, style)} />
        <Divider />
        <Tool label={t("Undo")} shortcut="Ctrl+Z" icon={Undo2} disabled={!state.canUndo} onClick={() => run((c) => c.undo())} />
        <Tool label={t("Redo")} shortcut="Ctrl+Shift+Z" icon={Redo2} disabled={!state.canRedo} onClick={() => run((c) => c.redo())} />
        <Tool label={t("Clear formatting")} icon={RemoveFormatting} onClick={() => run((c) => c.unsetAllMarks().clearNodes())} />
      </div>
      {linkOpen && <LinkField key={state.href} editor={editor} initial={state.href} hasLink={state.link} onClose={() => setLinkOpen(false)} />}
    </div>
  );
}

function LinkField({ editor, initial, hasLink, onClose }: { editor: Editor; initial: string; hasLink: boolean; onClose: () => void }) {
  const t = useT();
  const [href, setHref] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);

  const close = () => {
    onClose();
    editor.commands.focus();
  };

  const apply = () => {
    const value = href.trim();
    if (!value) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      onClose();
      return;
    }
    // A bare address like "example.com" becomes https://example.com.
    const normalized = /^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith("/") ? value : `https://${value}`;
    if (!isSafeHref(normalized)) {
      setError(t("Use https://…, http://…, mailto:…, tel:… or a site path like /contact."));
      input.current?.focus();
      return;
    }
    if (editor.state.selection.empty && !editor.isActive("link")) {
      // Nothing selected: insert the address itself as the link text.
      editor.chain().focus().insertContent({ type: "text", text: normalized, marks: [{ type: "link", attrs: { href: normalized } }] }).run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href: normalized }).run();
    }
    onClose();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      apply();
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-line px-2 py-2">
      <label htmlFor={inputId} className="text-[0.78rem] text-muted">{t("Link")}</label>
      <input
        ref={input}
        id={inputId}
        autoFocus
        type="text"
        inputMode="url"
        value={href}
        placeholder={t("https://… or /contact")}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${inputId}-err` : undefined}
        onChange={(e) => {
          setHref(e.target.value);
          setError(null);
        }}
        onKeyDown={onKeyDown}
        className="h-8 min-w-0 flex-1 border border-line-strong bg-card px-2.5 text-[0.85rem] focus:border-ink focus:outline-none"
      />
      <button type="button" onClick={apply} className="h-8 bg-ink px-3 text-[0.8rem] text-paper hover:bg-accent">
        {hasLink ? t("Update") : t("Add link")}
      </button>
      {hasLink && (
        <button
          type="button"
          onClick={() => {
            editor.chain().focus().extendMarkRange("link").unsetLink().run();
            onClose();
          }}
          className="h-8 px-3 text-[0.8rem] text-danger hover:bg-danger-soft"
        >{t("Remove link")}</button>
      )}
      <button type="button" onClick={close} className="h-8 px-3 text-[0.8rem] text-muted hover:bg-paper-2">{t("Cancel")}</button>
      {error && (
        <p id={`${inputId}-err`} role="alert" className="w-full text-[0.78rem] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function Tool({
  label,
  shortcut,
  icon: Icon,
  active,
  disabled,
  onClick,
}: {
  label: string;
  shortcut?: string;
  icon: typeof Bold;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  const title = shortcut ? `${label} (${shortcut})` : label;
  return (
    <button
      type="button"
      title={title}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      aria-keyshortcuts={shortcut?.replace("Ctrl", "Control")}
      disabled={disabled}
      // Keep the text selection while clicking a toolbar button.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cx(
        "grid size-8 place-items-center transition-colors disabled:opacity-30",
        active ? "bg-ink text-paper" : "text-ink-soft hover:bg-paper-2 hover:text-ink",
      )}
    >
      <Icon aria-hidden className="size-4" />
    </button>
  );
}

function Divider() {
  return <span aria-hidden className="mx-1 h-5 w-px bg-line" />;
}

/**
 * Georgian (main), English and Russian (optional) editors, like BiField. Rich text needs room,
 * so the three stack and only sit side by side on very wide screens.
 */
export function BiRichField({
  label,
  ka,
  en,
  ru,
  onKa,
  onEn,
  onRu,
  required,
  errorKa,
  errorEn,
  errorRu,
  hint,
}: {
  label: string;
  ka: RichTextDoc | null;
  en: RichTextDoc | null;
  ru: RichTextDoc | null;
  onKa: (doc: RichTextDoc | null) => void;
  onEn: (doc: RichTextDoc | null) => void;
  onRu: (doc: RichTextDoc | null) => void;
  required?: boolean;
  errorKa?: string;
  errorEn?: string;
  errorRu?: string;
  hint?: string;
}) {
  const t = useT();
  const { rows, changing } = useTranslationRows<RichTextDoc>({ ka, en, ru });
  const setter = (locale: "ka" | "en" | "ru", set: (doc: RichTextDoc | null) => void) => (doc: RichTextDoc | null) => {
    changing(locale, doc);
    set(doc);
  };
  return (
    <div className={cx("grid gap-4 sm:col-span-2 [&>*]:min-w-0", rows.length ? "2xl:grid-cols-2" : "2xl:grid-cols-3")}>
      <RichTextEditor label={t("{label} · Georgian", { label })} required={required} lang="ka" value={ka} onChange={setter("ka", onKa)} error={errorKa} hint={hint} />
      <RichTextEditor label={t("{label} · English", { label })} lang="en" value={en} onChange={setter("en", onEn)} error={errorEn} hint={t(EN_FALLBACK_HINT)} />
      <RichTextEditor label={t("{label} · Russian", { label })} lang="ru" value={ru} onChange={setter("ru", onRu)} error={errorRu} hint={t(RU_FALLBACK_HINT)} />
      {rows.map((r) =>
        r.locked ? (
          <div key={r.language.code} className="flex flex-col gap-1.5">
            <p className="text-[0.82rem] font-medium text-ink-soft">{`${label} · ${r.name}`}</p>
            <p className="border border-dashed border-line-strong px-3.5 py-3 text-[0.88rem] text-muted">{r.locked}</p>
          </div>
        ) : (
          <TranslatedRichText key={r.language.code} label={`${label} · ${r.name}`} lang={r.language.code} value={r.value} onChange={r.onChange} hint={r.placeholder} />
        ),
      )}
    </div>
  );
}

/** The editor reads its value once: it starts over when the shown translation changes from outside (it was loaded). */
function TranslatedRichText({ value, onChange, ...props }: { label: string; lang: string; value: RichTextDoc | null; onChange: (doc: RichTextDoc | null) => void; hint: string }) {
  const [own, setOwn] = useState({ value, version: 0 });
  if (JSON.stringify(own.value) !== JSON.stringify(value)) setOwn({ value, version: own.version + 1 });
  return (
    <RichTextEditor
      {...props}
      key={own.version}
      value={value}
      onChange={(doc) => {
        setOwn((o) => ({ ...o, value: doc }));
        onChange(doc);
      }}
    />
  );
}
