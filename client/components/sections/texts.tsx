import type { CSSProperties, ReactNode } from "react";
import { RichText } from "@/components/RichText";
import type { TextEditing, TextOpts } from "@/components/live-edit/TextEditing";
import type { RichTextDoc } from "@/lib/api";
import { IconPhoto } from "@/components/ui/IconPhoto";
import { LibraryIcon, type DrawnIcon } from "@/components/ui/LibraryIcon";
import { boxStyle, iconStyle, docStyle, textStyle, type ElementStyles } from "@/lib/style";

/**
 * The texts and containers of a section, for its renderer: with the look the admin gave each one, and
 * in the live editor (`ed`) as fields and selectable containers. Without either they are exactly the
 * text and nothing. A path names the element: "title", "items.2.body", "items.2".
 */
export type SectionTexts = {
  ed?: TextEditing;
  text: (path: string, text: ReactNode, opts: TextOpts) => ReactNode;
  /** A formatted text; null when there is none (the live editor always shows its field). */
  doc: (path: string, doc: RichTextDoc | null | undefined, opts: { label: string; className?: string }) => ReactNode;
  /** Props for a container: `<li {...x.box("items.0", { label: "Card" })}>`. */
  box: (path: string, opts: { label: string }, style?: CSSProperties) => { style?: CSSProperties };
  /** An icon, in the look the admin gave it. `name`: the design's, or the one saved in the section itself. */
  icon: (path: string, name: string, opts: { fallback: DrawnIcon; className?: string; strokeWidth?: number }) => ReactNode;
  /** The live editor's marks for a photo: `<Img marks={x.photo("image")}>`; nothing on the website. */
  photo: (path: string) => Record<string, string> | undefined;
};

export function sectionTexts(elements: ElementStyles | undefined, ed?: TextEditing): SectionTexts {
  return {
    ed,
    text: (path, text, opts) => {
      if (ed) return ed.text(path, opts);
      const style = textStyle(elements?.[path]);
      return style ? <span style={style}>{text}</span> : text;
    },
    doc: (path, doc, opts) => {
      if (ed) return ed.doc(path, opts);
      if (!doc?.content?.length) return null;
      const style = docStyle(elements?.[path]);
      const body = <RichText doc={doc} className={opts.className} />;
      return style ? (
        <div className="doc-style" style={style}>
          {body}
        </div>
      ) : (
        body
      );
    },
    box: (path, { label }, style) => {
      if (ed) return ed.box(path, label, style);
      const own = boxStyle(elements?.[path]);
      return own || style ? { style: { ...style, ...own } } : {};
    },
    icon: (path, name, opts) => {
      const look = ed ? ed.look(path) : elements?.[path];
      const marks = ed?.iconMarks(path, look?.icon ?? name);
      if (look?.photo) return <IconPhoto src={look.photo.src} className={opts.className} style={iconStyle(look)} {...marks} />;
      return <LibraryIcon {...opts} name={look?.icon ?? name} style={iconStyle(look)} {...marks} />;
    },
    photo: (path) => ed?.photoMarks(path),
  };
}
