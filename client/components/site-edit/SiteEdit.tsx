"use client";

// The website's texts and containers outside the pages' own sections (header, footer, service and
// team cards, fixed labels). Visitors get plain text with the admin's look, if any. When an admin
// starts editing, the in-page editor (a separate bundle, components/live-edit) hands its fields to
// this provider, and every <SiteText> on the page becomes an editable field in its own place.
import { Fragment, createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type CSSProperties, type ElementType, type HTMLAttributes, type ReactNode, type RefObject } from "react";
import type { TextEditing, TextOpts } from "@/components/live-edit/TextEditing";
import { Img, type ImgProps } from "@/components/ui/Img";
import { IconPhoto } from "@/components/ui/IconPhoto";
import { LibraryIcon, type DrawnIcon } from "@/components/ui/LibraryIcon";
import { LocaleLink } from "@/i18n/LocaleLink";
import { useTranslation } from "@/i18n/client";
import type { ApiImage } from "@/lib/api";
import { BoxFill, type FillLayout } from "@/components/ui/BoxFill";
import { siteBoxKind } from "@/lib/box-kinds";
import { boxProps, iconStyle, textStyle, type BoxProps, type ElementStyle, type ElementStyles } from "@/lib/style";

export type SiteTextProps = {
  /** Whose text it is: "service.<id>.title", "settings.phone", "ui.common:request.open". */
  k: string;
  /** Values filled into the text's {{placeholders}}. */
  vars?: Record<string, string>;
  multiline?: boolean;
  /** Drawn as a block (for texts of several paragraphs). */
  block?: boolean;
  children: ReactNode;
};

/** What the editor gives the page while it is open. */
export type SiteEditing = {
  subscribe: (listener: () => void) => () => void;
  getVersion: () => number;
  styleOf: (key: string) => ElementStyle | undefined;
  /** Marks a container so it can be selected. */
  boxAttributes: (key: string) => Record<string, string>;
  /** The same for a photo the admin added to a container. */
  addedAttributes: (key: string, index: number) => Record<string, string>;
  /** The same for an icon; `name` is the one shown now. */
  iconAttributes: (key: string, name: string) => Record<string, string>;
  /** The same for a photo; nothing when this admin can't change it. */
  imageAttributes: (key: string) => Record<string, string>;
  /** The photo as edited; undefined = as the page shows it. */
  imageOf: (key: string) => ApiImage | null | undefined;
  /** The ids of a list's cards ("service", "team") in the order as edited; undefined = as the page shows them. */
  orderOf: (kind: string) => string[] | undefined;
  Text: ComponentType<SiteTextProps>;
};

type Value = { styles: ElementStyles; editing: SiteEditing | null; setEditing: (editing: SiteEditing | null) => void };
const SiteEditContext = createContext<Value>({ styles: {}, editing: null, setEditing: () => {} });

export function SiteEditProvider({ styles, children }: { styles: ElementStyles; children: ReactNode }) {
  const [editing, setEditing] = useState<SiteEditing | null>(null);
  const value = useMemo(() => ({ styles, editing, setEditing }), [styles, editing]);
  return <SiteEditContext.Provider value={value}>{children}</SiteEditContext.Provider>;
}

/** For the editor: turns the page's own texts into its fields for as long as it is open. */
export function useSiteEditing(editing: SiteEditing) {
  const { setEditing } = useContext(SiteEditContext);
  useEffect(() => {
    setEditing(editing);
    return () => setEditing(null);
  }, [editing, setEditing]);
}

/** A text with its own look; untouched (no extra element) when it has none. */
export function styledText(style: ElementStyle | undefined, text: ReactNode, block = false): ReactNode {
  const css = textStyle(style);
  if (!css) return text;
  return block ? <div style={css}>{text}</div> : <span style={css}>{text}</span>;
}

export function SiteText(props: SiteTextProps) {
  const { styles, editing } = useContext(SiteEditContext);
  if (editing) {
    const Field = editing.Text;
    return <Field {...props} />;
  }
  return styledText(styles[props.k], props.children, props.block);
}

/** One of the website's fixed texts (i18n/locales), e.g. id="common:request.open". */
export function UiText({ id, vars }: { id: string; vars?: Record<string, string> }) {
  const { t } = useTranslation();
  return (
    <SiteText k={`ui.${id}`} vars={vars}>
      {(t as unknown as (key: string, vars?: Record<string, string>) => string)(id, vars)}
    </SiteText>
  );
}

const never = () => () => {};
const zero = () => 0;

/**
 * The background, the size and, while editing, the marks of a container ("box.header",
 * "service.<id>.card"). What it holds goes in a <SiteFill>, for the photos added to it.
 */
export function useSiteBox(): (key: string, style?: CSSProperties) => BoxProps {
  const { styles, editing } = useEditing();
  return (key, style) => ({ ...boxProps(editing ? editing.styleOf(key) : styles[key], style), ...editing?.boxAttributes(key) });
}

/** The look itself, for a component that measures its containers. */
export function useSiteLook(key: string): ElementStyle | undefined {
  const { styles, editing } = useEditing();
  return editing ? editing.styleOf(key) : styles[key];
}

/** What a container holds, with the photos the admin added to it. */
export function SiteFill({ k, children, ...layout }: FillLayout & { k: string; children: ReactNode }) {
  const { styles, editing } = useEditing();
  const look = editing ? editing.styleOf(k) : styles[k];
  return (
    <BoxFill {...layout} images={look?.images} marks={editing ? (i) => editing.addedAttributes(k, i) : undefined}>
      {children}
    </BoxFill>
  );
}

/** The same for a button whose size the admin may change too. */
export function useSiteButton(): (key: string) => BoxProps {
  const { styles, editing } = useEditing();
  return (key) => {
    const look = editing ? editing.styleOf(key) : styles[key];
    return { ...boxProps(look, look?.size ? { zoom: look.size / 100 } : undefined), ...(editing ? { ...editing.boxAttributes(key), "data-ed-sizable": "" } : {}) };
  };
}

/** An admin's list in the order as edited (dragged in the edit page). */
export function useSiteOrder<T extends { id: string }>(kind: "service" | "team", items: T[]): T[] {
  const { editing } = useEditing();
  const order = editing?.orderOf(kind);
  if (!order) return items;
  const at = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
  return [...items].sort((a, b) => at(a.id) - at(b.id));
}

/** The same for cards drawn on the server. */
export function SiteOrdered({ kind, items }: { kind: "service" | "team"; items: { id: string; card: ReactNode }[] }) {
  return useSiteOrder(kind, items).map((item) => <Fragment key={item.id}>{item.card}</Fragment>);
}

/** Whether the page is being edited, for what visitors only see on hover. */
export const useIsEditing = () => useContext(SiteEditContext).editing !== null;

type SiteBoxProps = { k: string; as?: "div" | "li" | "aside" | "figure" | "ul"; children: ReactNode } & FillLayout & HTMLAttributes<HTMLElement>;

/** A container whose look the admin may change, for server components. `layout`, `row`: see BoxFill. */
export function SiteBox({ k, as = "div", style, layout, row, children, ...rest }: SiteBoxProps) {
  const box = useSiteBox();
  const Tag = as as ElementType;
  return (
    <Tag {...rest} {...box(k, style)}>
      <SiteFill k={k} layout={layout} row={row}>{children}</SiteFill>
    </Tag>
  );
}

/** The same for a card or button that is a link. */
export function SiteBoxLink({ k, href, children, style, layout, row, ...rest }: FillLayout & { k: string; href: string; children: ReactNode; className?: string; style?: CSSProperties; "data-service"?: string }) {
  const box = useSiteBox();
  return (
    <LocaleLink href={href} {...rest} {...box(k, style)}>
      {siteBoxKind(k) === "button" ? children : <SiteFill k={k} layout={layout} row={row}>{children}</SiteFill>}
    </LocaleLink>
  );
}

/** The editor when it is open, followed as it changes. */
function useEditing() {
  const { styles, editing } = useContext(SiteEditContext);
  useSyncExternalStore(editing?.subscribe ?? never, editing?.getVersion ?? zero, zero);
  return { styles, editing };
}

type SiteIconProps = { /** Whose icon it is: "service.<id>.icon", "icon.phone". */ k: string; className?: string; strokeWidth?: number } & (
  | { /** The design's icon. */ name: DrawnIcon; glyph?: undefined }
  /** The design writes a sign here ("→") instead of drawing an icon. */
  | { glyph: string; name?: undefined }
);

/** An icon the admin may change: another drawing or their own photo, its color and its size. */
export function SiteIcon({ k, name, glyph, className, strokeWidth, own }: SiteIconProps & { /** The design's own drawing, until the admin chooses another icon. */ own?: (props: { style?: CSSProperties } & Record<`data-${string}`, string>) => ReactNode }) {
  const { styles, editing } = useEditing();
  const look = editing ? editing.styleOf(k) : styles[k];
  const marks = editing?.iconAttributes(k, look?.icon ?? name ?? "arrow");
  // In place of a written sign it is as large as the text.
  const box = glyph === undefined ? className : `${className ?? ""} size-[1.1em] shrink-0`;
  if (look?.photo) return <IconPhoto src={look.photo.src} className={box} style={iconStyle(look)} {...marks} />;
  if (own && !look?.icon) return own({ style: iconStyle(look), ...marks });
  if (glyph !== undefined && !look?.icon) {
    return (
      <span aria-hidden className={className} style={iconStyle(look)} {...marks}>
        {glyph}
      </span>
    );
  }
  return <LibraryIcon name={look?.icon ?? name!} fallback={name ?? "arrow"} className={box} strokeWidth={strokeWidth} style={iconStyle(look)} {...marks} />;
}

/** The arrow after a button's or link's label. */
export const ButtonArrow = () => <SiteIcon k="icon.button-arrow" glyph="→" className="inline-block rtl:-scale-x-100" />;

/** A photo from one of the admin's lists ("team.<id>.photo", "slide.<id>.image"), changeable where it is shown. */
export function SiteImg({ k, ...img }: ImgProps & { k: string }) {
  const { editing } = useEditing();
  return <Img {...img} src={editing?.imageOf(k)?.src ?? img.src} marks={editing?.imageAttributes(k)} />;
}

/** For the logo, which isn't an <Img>: the file chosen while editing, and the marks. */
export function useSiteImage(k: string): { image?: ApiImage | null; marks?: Record<string, string> } {
  const { editing } = useEditing();
  return { image: editing?.imageOf(k), marks: editing?.imageAttributes(k) };
}

// ─── Live sections: the items (services, people, slides) come from the server ───

export type LiveSlots = Map<string, { type: string; node: ReactNode }>;
const SlotsContext = createContext<RefObject<LiveSlots> | null>(null);

/** Keeps what the server drew for the page's live sections, so the editor shows the same. */
export function LiveSlotsProvider({ slots, children }: { slots: RefObject<LiveSlots>; children: ReactNode }) {
  return <SlotsContext.Provider value={slots}>{children}</SlotsContext.Provider>;
}
export const useLiveSlots = () => useRef<LiveSlots>(new Map());

/** Part of a live section the editor draws again in its own copy of the page. */
export function LiveSlot({ id, type, children }: { id: string; type: string; children: ReactNode }) {
  const slots = useContext(SlotsContext);
  useEffect(() => {
    const kept = slots?.current;
    kept?.set(id, { type, node: children });
    // The editor takes its copy before the page goes (EditablePage).
    return () => void kept?.delete(id);
  }, [slots, id, type, children]);
  return children;
}

/** The section being edited around a slot: its own texts inside the slot are then editable. */
const SectionEditContext = createContext<TextEditing | null>(null);
export const SectionEditProvider = SectionEditContext.Provider;

/** A text of the section itself drawn by a live component (a list's title). */
export function SectionText({ path, elements, opts, children }: { path: string; elements?: ElementStyles; opts: TextOpts; children: ReactNode }) {
  const ed = useContext(SectionEditContext);
  return ed ? ed.text(path, opts) : styledText(elements?.[path], children);
}
