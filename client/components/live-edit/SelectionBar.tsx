"use client";

// The options of whatever the admin chose on the page: a text's color, size, weight and place, an
// icon's drawing (or own photo), color and size, a photo's change, and the background of the card, section or page it stands in. One bar for the whole editor. It finds
// its target by the marks the editable texts and containers carry (data-ed-scope with data-ed-text,
// data-ed-doc, data-ed-icon, data-ed-image, data-ed-added or data-ed-box), so the website's own components only have to be marked.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { AlignCenter, AlignLeft, AlignRight, Baseline, Bold, ImagePlus, Italic, Minus, PaintBucket, Plus, RotateCcw, Shapes, SquareDashed, Underline, X } from "lucide-react";
import { ImagePicker } from "@/components/admin/ImagePicker";
import { ColorField } from "@/components/admin/StyleControls";
import { TextCaseButtons } from "@/components/admin/TextCase";
import { useT } from "@/components/admin/i18n";
import { Button } from "@/components/ui/Button";
import { msg } from "@/i18n/admin";
import { cx } from "@/lib/format";
import { addedPath, freePosition, readAddedPath } from "@/lib/box-images";
import { BOX_HEIGHT, BOX_WIDTH, CHROME_STYLE, IMAGE_SIZE, TEXT_SIZE, isTextBox, type BoxImage, type ElementStylePatch } from "@/lib/style";
import { BarTool } from "./BarTool";
import { CardOrder } from "./CardOrder";
import { AddedPhotoPanel, BoxPanel, NO_TEXT_BOX, TextBoxPanel, tabsOf, type BoxTab, type HolderKind } from "./BoxPanel";
import { IconGrid } from "./IconGrid";
import { hasCase, toCase, type TextCase } from "@/lib/text-case";
import type { Looks } from "./looks";
import { roomOf } from "./measure-room";
import { HOLDERS, PhotoSpots } from "./PhotoSpots";

type Kind = "text" | "doc" | "icon" | "image" | "added" | "box";
type Target = { kind: Kind; scope: string; path: string; /** The icon it shows. */ shown?: string };
type Box = { scope: string; path: string; label: string; kind: HolderKind; /** A button that can be made smaller and larger. */ sizable: boolean };

const ATTRIBUTE: Record<Kind, string> = { text: "data-ed-text", doc: "data-ed-doc", icon: "data-ed-icon", image: "data-ed-image", added: "data-ed-added", box: "data-ed-box" };
const KINDS = Object.keys(ATTRIBUTE) as Kind[];
const THINGS = KINDS.filter((k) => k !== "box").map((k) => `[${ATTRIBUTE[k]}]`).join(",");
const TARGETS = `${THINGS},[data-ed-box]`;
/** The editor's own controls: choosing something there never changes what is chosen on the page. */
export const CHROME = "[data-ed-chrome]";

type Marked = HTMLElement | SVGElement;

/**
 * What a point of the page belongs to: the text, icon or photo there, else the container. One that
 * lies under something else (a card's link, the shade over a photo) counts too, within its container.
 */
export function markedAt(e: { target: EventTarget | null; clientX: number; clientY: number }): Marked | null {
  const hit = (e.target as Element | null)?.closest?.<Marked>(TARGETS) ?? null;
  if (!hit?.hasAttribute("data-ed-box")) return hit;
  for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
    const thing = el.closest<Marked>(THINGS);
    if (thing && hit.contains(thing)) return thing;
  }
  // Between two lines of a text.
  const texts = [...hit.querySelectorAll<HTMLElement>("[data-ed-text]")].filter((el) => {
    const r = el.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom && !el.closest("[inert]");
  });
  return texts[0] ?? hit;
}

function targetOf(el: Marked): Target {
  const kind = KINDS.find((k) => el.hasAttribute(ATTRIBUTE[k])) ?? "box";
  return { kind, scope: el.dataset.edScope ?? "", path: el.getAttribute(ATTRIBUTE[kind]) ?? "", shown: el.dataset.edShown };
}

const same = (a: Target | null, b: Target | null) => a?.kind === b?.kind && a?.scope === b?.scope && a?.path === b?.path;

/** The containers around an element, the nearest first. */
function boxesAround(el: Marked): Box[] {
  const found: Box[] = [];
  for (let at = el.closest<HTMLElement>("[data-ed-box]"); at; at = at.parentElement?.closest<HTMLElement>("[data-ed-box]") ?? null) {
    found.push({ scope: at.dataset.edScope ?? "", path: at.dataset.edBox ?? "", label: at.dataset.edLabel ?? "", kind: (at.dataset.edKind ?? "") as HolderKind, sizable: "edSizable" in at.dataset });
  }
  return found;
}

/** The chosen element, or the visible one drawn in its place after the page was drawn again. */
function find(target: Target, el: Marked): Marked | null {
  // A moved card's texts may be drawn in the elements of the one that stood there.
  if (el.isConnected && el.dataset.edScope === target.scope && el.getAttribute(ATTRIBUTE[target.kind]) === target.path) return el;
  const all = document.querySelectorAll<Marked>(`[data-ed-scope="${CSS.escape(target.scope)}"][${ATTRIBUTE[target.kind]}="${CSS.escape(target.path)}"]`);
  return [...all].find((x) => x.getClientRects().length > 0) ?? null;
}

const at = (scope: string, attribute: string, path: string) => `[data-ed-scope="${CSS.escape(scope)}"][${attribute}="${CSS.escape(path)}"]`;
const drawn = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].find((x) => x.getClientRects().length > 0) ?? null;

/** Calls `move` as the pointer moves, at most once a frame, until it is let go. */
function followPointer(move: (e: PointerEvent) => void) {
  let frame = 0;
  const onMove = (e: PointerEvent) => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => move(e));
  };
  const stop = () => {
    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointerup", stop);
    document.removeEventListener("pointercancel", stop);
  };
  document.addEventListener("pointermove", onMove);
  document.addEventListener("pointerup", stop);
  document.addEventListener("pointercancel", stop);
}

/** `spots`: "Add photo" shows on every container that can hold one. */
export function SelectionBar({ looks, spots }: { looks: Looks; spots: boolean }) {
  const [target, setTarget] = useState<Target | null>(null);
  /** Which options a container opens with. */
  const [tab, setTab] = useState<BoxTab>("color");
  // The page is drawn again on every change; the listeners and the timer read the latest.
  const latest = useRef(looks);
  useEffect(() => {
    latest.current = looks;
  });
  const [stable] = useState<Looks>(() => ({
    get: (...a) => latest.current.get(...a),
    set: (...a) => latest.current.set(...a),
    can: (...a) => latest.current.can(...a),
    name: (...a) => latest.current.name(...a),
    photo: (...a) => latest.current.photo(...a),
    move: (...a) => latest.current.move?.(...a) ?? null,
  }));
  const [boxes, setBoxes] = useState<Box[]>([]);
  const element = useRef<Marked | null>(null);

  const choose = useCallback((el: Marked | null) => {
    element.current = el;
    const next = el ? targetOf(el) : null;
    setTarget((now) => (same(now, next) ? now : next));
    setBoxes(el ? boxesAround(el) : []);
  }, []);

  const chooseForPhoto = useCallback((scope: string, path: string) => {
    const el = drawn(`${at(scope, ATTRIBUTE.box, path)}:is(${HOLDERS})`);
    if (!el) return;
    setTab("photos");
    choose(el);
  }, [choose]);
  /** Chooses a photo just added, once it is on the page. */
  const chooseAdded = useCallback((scope: string, box: string, index: number) => {
    let tries = 20;
    const look = () => {
      const el = drawn(at(scope, ATTRIBUTE.added, addedPath(box || "section", index)));
      if (el) choose(el);
      else if (tries-- > 0) requestAnimationFrame(look);
    };
    look();
  }, [choose]);

  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      const el = e.target as Element | null;
      if (!el || el.closest(CHROME) || el.closest("dialog[open]")) return;
      const marked = markedAt(e);
      // A working button of the page (the opening's photo numbers) does its own thing: choosing what
      // it stands in would open the options over it, under the pointer.
      const button = el.closest("button");
      if (button && button !== marked && marked?.contains(button)) return;
      choose(marked);
      if (marked?.hasAttribute(ATTRIBUTE.added)) dragPhoto(marked, e, stable);
    };
    // Beside an editable text the browser would put the caret in it, which would then be chosen instead.
    const onMouseDown = (e: MouseEvent) => {
      const el = e.target as Element | null;
      if (!el || el.closest(CHROME) || el.closest("dialog[open]")) return;
      const marked = markedAt(e);
      if (!marked?.hasAttribute(ATTRIBUTE.icon) && !marked?.hasAttribute(ATTRIBUTE.image) && !marked?.hasAttribute(ATTRIBUTE.added)) return;
      e.preventDefault();
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    };
    const onFocus = (e: FocusEvent) => {
      const text = (e.target as Element | null)?.closest?.<HTMLElement>("[data-ed-text],[data-ed-doc]");
      if (text) choose(text);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("dialog[open]")) choose(null);
      // The usual key for "to the toolbar", as the bar stands at the end of the page.
      if (e.key === "F10" && e.altKey) {
        const first = document.querySelector<HTMLElement>("[data-ed-bar] button:not(:disabled)");
        if (first) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("mousedown", onMouseDown, true);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("mousedown", onMouseDown, true);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("keydown", onKey);
    };
  }, [choose, stable]);

  return (
    <>
      {spots && <PhotoSpots looks={stable} onChoose={chooseForPhoto} />}
      {target && (
        <Bar
          key={`${target.kind} ${target.scope} ${target.path}`}
          target={target}
          boxes={boxes}
          element={element}
          looks={looks}
          latest={stable}
          tab={tab}
          onTab={setTab}
          onPhoto={chooseAdded}
          onClose={() => choose(null)}
        />
      )}
    </>
  );
}

/** A photo set freely is moved by dragging it. */
function dragPhoto(photo: Marked, start: PointerEvent, looks: Looks) {
  const scope = photo.dataset.edScope ?? "";
  const { box, index } = readAddedPath(photo.dataset.edAdded ?? "");
  const holder = photo.closest('[data-box~="img"]')?.getBoundingClientRect();
  // On phones it stands under the content instead.
  if (start.button !== 0 || !holder || !looks.can(scope) || getComputedStyle(photo).position !== "absolute") return;
  if (looks.get(scope, box)?.images?.[index]?.place !== "free") return;
  const own = photo.getBoundingClientRect();
  followPointer((e) => {
    // A click with a small slip of the hand isn't a move.
    if (Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) < 4) return;
    const position = freePosition(holder, own, own.left - holder.left + e.clientX - start.clientX, own.top - holder.top + e.clientY - start.clientY);
    patchImage(looks, scope, box, index, position);
  });
}

function patchImage(looks: Looks, scope: string, box: string, index: number, patch: Partial<BoxImage>) {
  const images = looks.get(scope, box)?.images ?? [];
  looks.set(scope, box, { images: images.map((x, i) => (i === index ? { ...x, ...patch } : x)) });
}

const GAP = 8;

type BarProps = {
  target: Target;
  boxes: Box[];
  element: React.RefObject<Marked | null>;
  looks: Looks;
  /** The same, as they are at the time of the call. */
  latest: Looks;
  tab: BoxTab;
  onTab: (tab: BoxTab) => void;
  onPhoto: (scope: string, box: string, index: number) => void;
  onClose: () => void;
};

function Bar({ target, boxes, element, looks, latest, tab, onTab, onPhoto, onClose }: BarProps) {
  const t = useT();
  const bar = useRef<HTMLDivElement>(null);
  const outline = useRef<HTMLDivElement>(null);
  /** Which list is open: the icons, the text's or icon's colors, or a container's background (by its number in `boxes`). */
  const [open, setOpen] = useState<"icon" | "color" | "container" | number | null>(target.kind === "box" ? 0 : null);
  const [picking, setPicking] = useState(false);
  const { kind, scope, path } = target;
  const isText = kind === "text" || kind === "doc";
  const isIcon = kind === "icon";
  const look = looks.get(scope, path);
  /** A photo added to a container: which one, and its options. */
  const place = kind === "added" ? readAddedPath(path) : null;
  const added = place && looks.can(scope) ? looks.get(scope, place.box)?.images?.[place.index] : undefined;
  const canLook = (isText || isIcon) && looks.can(scope);
  const changePhoto = kind === "image" ? looks.photo(scope, path) : null;
  const backgrounds = boxes.map((b, i) => ({ ...b, i })).filter((b) => looks.can(b.scope));

  // Follows the element as the page scrolls, grows or is drawn again.
  useLayoutEffect(() => {
    let frame = 0;
    const place = () => {
      frame = requestAnimationFrame(place);
      const b = bar.current;
      const o = outline.current;
      if (!b || !o || !element.current) return;
      const el = find(target, element.current);
      const visible = !!el && el.getClientRects().length > 0;
      b.style.visibility = o.style.visibility = visible ? "visible" : "hidden";
      if (!el || !visible) return;
      element.current = el;
      const r = el.getBoundingClientRect();
      const width = document.documentElement.clientWidth;
      const bottomBar = document.querySelector("[data-ed-toolbar]")?.getBoundingClientRect().top ?? window.innerHeight;
      // A formatted text has its own bar above it.
      const above = kind !== "doc" && r.top - b.offsetHeight - GAP >= GAP;
      const top = Math.max(GAP, Math.min(above ? r.top - b.offsetHeight - GAP : r.bottom + GAP, bottomBar - b.offsetHeight - GAP));
      let left = Math.max(GAP, Math.min(r.left, width - b.offsetWidth - GAP));
      // Open options with room neither above nor below stand beside it, so what is changed (and dragged) stays in view.
      if (top < r.bottom && top + b.offsetHeight > r.top) {
        const before = r.left - b.offsetWidth - GAP;
        const after = r.right + GAP;
        if (after + b.offsetWidth + GAP <= width) left = after;
        else if (before >= GAP) left = before;
      }
      b.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
      o.style.transform = `translate(${Math.round(r.left - 3)}px, ${Math.round(r.top - 3)}px)`;
      o.style.width = `${Math.round(r.width + 6)}px`;
      o.style.height = `${Math.round(r.height + 6)}px`;
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [target, element, kind]);

  const recase = (style: TextCase) => {
    const el = element.current as HTMLElement | null;
    // A text left empty shows the website's own wording (a contact card's usual title): that is recased.
    const text = (el?.innerText ?? "").replace(/\n$/, "") || (el?.dataset.edSolid ?? "");
    if (!el || !hasCase(text)) return;
    // Typed in like the admin's own keys, so Ctrl+Z brings the text back.
    el.focus();
    window.getSelection()?.selectAllChildren(el);
    document.execCommand("insertText", false, toCase(text, style, el.lang || undefined));
  };

  const change = (patch: ElementStylePatch) => looks.set(scope, path, patch);
  const size = look?.size ?? 100;
  const clamp = (value: number) => Math.min(TEXT_SIZE.max, Math.max(TEXT_SIZE.min, value));
  const resize = (by: number) => change({ size: clamp(size + by) });
  const bold = look?.weight === "bold";
  const colored = typeof open === "number" ? boxes[open] : null;
  const boxSize = (colored && looks.get(colored.scope, colored.path)?.size) || 100;
  const resizeBox = (by: number) => colored && looks.set(colored.scope, colored.path, { size: clamp(boxSize + by) });
  const removeBox = (colored && looks.remove?.(colored.scope, colored.path)) || null;
  const colorLabel = isIcon ? t("Icon color") : t("Text color");
  // The card it is, or stands in, when that has an order.
  const card = boxes.find((b) => looks.move?.(b.scope, b.path));
  if (!canLook && !changePhoto && !added && !backgrounds.length && !card && kind !== "text") return null;

  const boxElement = (b: { scope: string; path: string }) => drawn(at(b.scope, ATTRIBUTE.box, b.path));
  const roomIn = (b: { scope: string; path: string }) => {
    const el = boxElement(b);
    return el ? roomOf(el, !!latest.get(b.scope, b.path)?.height) : { width: 600, height: 300, free: 0 };
  };
  const inGrid = (b: Box) => {
    const el = b.kind === "container" ? boxElement(b) : null;
    const grid = el && [el.parentElement, el.parentElement?.parentElement].find((x) => x && getComputedStyle(x).display === "grid" && getComputedStyle(x).gridTemplateColumns.split(" ").length > 1);
    return !!grid && (el.parentElement === grid || el.parentElement?.children.length === 1);
  };
  const holder = place && boxes.find((b) => b.path === place.box || (b.path === "" && place.box === "section"));
  const openBox = (i: number) => {
    setOpen(open === i ? null : i);
    if (!tabsOf(boxes[i]!.kind).includes(tab)) onTab("color");
  };
  /** The text as a container: it starts with a color its letters read well on. */
  const contain = () => {
    if (!isTextBox(look)) {
      const letters = element.current && getComputedStyle(element.current).color.match(/[\d.]+/g)?.map(Number);
      const light = !!letters && (letters[0]! * 299 + letters[1]! * 587 + letters[2]! * 114) / 1000 > 140;
      change({ background: light ? "#1b1a17" : "#f4f2ec", pad: 16 });
    }
    setOpen(open === "container" ? null : "container");
  };

  // The corner that is dragged to size the container (or the photo) the bar is for.
  const sized = colored ?? null;
  const grip = added ? added.place !== "background" : !!sized && kind === "box" && sized.scope === scope && sized.path === path && tabsOf(sized.kind).includes("size");
  const startSize = (start: ReactPointerEvent) => {
    const el = element.current;
    if (!el) return;
    start.preventDefault();
    const r = el.getBoundingClientRect();
    const [x, y] = [start.clientX, start.clientY];
    const step = (n: number, by: number) => Math.round(n / by) * by;
    if (added && place) {
      const full = r.width / ((added.size ?? 100) / 100);
      const tall = added.height;
      followPointer((e) => {
        const size = Math.min(IMAGE_SIZE.max, Math.max(IMAGE_SIZE.min, Math.round(((r.width + e.clientX - x) / full) * 100)));
        const height = tall && Math.min(1600, Math.max(20, step(r.height + e.clientY - y, 5)));
        patchImage(latest, scope, place.box, place.index, { size, ...(height ? { height } : {}) });
      });
      return;
    }
    if (!sized) return;
    const band = sized.kind === "band" || sized.kind === "opening";
    const full = r.width / ((look?.width ?? 100) / 100);
    followPointer((e) => {
      const [dx, dy] = [e.clientX - x, e.clientY - y];
      const width = Math.min(BOX_WIDTH.max, Math.max(BOX_WIDTH.min, Math.round(((r.width + dx) / full) * 100)));
      const height = Math.min(BOX_HEIGHT.max, Math.max(BOX_HEIGHT.min, step(r.height + dy, 5)));
      latest.set(scope, path, { ...(band || Math.abs(dx) < 6 ? {} : { width: width === 100 ? null : width }), ...(Math.abs(dy) < 6 ? {} : { height }) });
    });
  };

  return createPortal(
    <>
      <div ref={outline} aria-hidden data-ed-chrome="" className="pointer-events-none fixed top-0 left-0 z-[54] rounded-[4px] border-2 border-focus">
        {/* Sliders in the bar do the same from the keyboard. */}
        {grip && <span data-ed-grip="" onPointerDown={startSize} className="pointer-events-auto absolute -right-2 -bottom-2 size-4 cursor-nwse-resize touch-none rounded-full border-2 border-white bg-focus shadow-card" />}
      </div>
      <div
        ref={bar}
        role="toolbar"
        data-ed-chrome=""
        data-ed-bar=""
        aria-label={isText ? t("Text style and colors") : isIcon ? t("Icon and its colors") : kind === "image" || kind === "added" ? t("Photo") : t("Container")}
        style={CHROME_STYLE}
        className="fixed top-0 left-0 z-[70] max-w-[calc(100vw-1rem)] text-start text-ink [&>*]:border [&>*]:border-line [&>*]:bg-card [&>*]:shadow-card [&>*+*]:mt-1 [&>*+*]:w-fit [&>*+*]:max-w-full [&>*]:rounded-md"
      >
        <div className="flex flex-wrap items-center gap-0.5 p-0.5">
          {kind === "text" && <TextCaseButtons onPick={recase} />}
          {changePhoto && (
            <BarTool label={t("Change photo")} onClick={changePhoto} wide>
              <ImagePlus aria-hidden className="size-4" />
              {t("Change photo")}
            </BarTool>
          )}
          {isIcon && canLook && (
            <BarTool label={t("Change icon")} pressed={open === "icon"} onClick={() => setOpen(open === "icon" ? null : "icon")} wide>
              <Shapes aria-hidden className="size-4" />
              {t("Change icon")}
            </BarTool>
          )}
          {canLook && (
            <>
              {kind !== "doc" && <Divider />}
              {/* A photo has its own colors. */}
              {!(isIcon && look?.photo) && (
              <BarTool label={colorLabel} pressed={open === "color"} onClick={() => setOpen(open === "color" ? null : "color")}>
                <span className="grid justify-items-center">
                  <Baseline aria-hidden className="size-4" />
                  <span aria-hidden className="mt-px h-[3px] w-4 rounded-full border border-black/15" style={{ background: look?.color ?? "transparent" }} />
                </span>
              </BarTool>
              )}
              <BarTool label={isIcon ? t("Smaller icon") : t("Smaller text")} disabled={size <= TEXT_SIZE.min} onClick={() => resize(-TEXT_SIZE.step)}>
                <Minus aria-hidden className="size-4" />
              </BarTool>
              <span className="min-w-10 text-center text-[0.75rem] tabular-nums" aria-live="polite" aria-label={isIcon ? t("Icon size: {size}%", { size }) : t("Text size: {size}%", { size })}>
                {size}%
              </span>
              <BarTool label={isIcon ? t("Larger icon") : t("Larger text")} disabled={size >= TEXT_SIZE.max} onClick={() => resize(TEXT_SIZE.step)}>
                <Plus aria-hidden className="size-4" />
              </BarTool>
              {isText && (
                <>
                  <Divider />
                  {/* Headings are bold by design, so the button also takes boldness away. */}
                  <BarTool label={t("Bold")} pressed={bold} onClick={() => change({ weight: bold ? "normal" : look?.weight === "normal" ? null : "bold" })}>
                    <Bold aria-hidden className={cx("size-4", look?.weight === "normal" && "opacity-40")} />
                  </BarTool>
                  <BarTool label={t("Italic")} pressed={!!look?.italic} onClick={() => change({ italic: look?.italic ? null : true })}>
                    <Italic aria-hidden className="size-4" />
                  </BarTool>
                  <BarTool label={t("Underline")} pressed={!!look?.underline} onClick={() => change({ underline: look?.underline ? null : true })}>
                    <Underline aria-hidden className="size-4" />
                  </BarTool>
                  <Divider />
                  {ALIGN.map((a) => (
                    <BarTool key={a.value} label={t(a.label)} pressed={look?.align === a.value} onClick={() => change({ align: look?.align === a.value ? null : a.value })}>
                      <a.icon aria-hidden className="size-4" />
                    </BarTool>
                  ))}
                </>
              )}
              {isText && (
                <BarTool label={t("Text container")} pressed={open === "container"} onClick={contain}>
                  <SquareDashed aria-hidden className="size-4" />
                </BarTool>
              )}
              {look && (
                <BarTool label={t("Back to the design's own look")} onClick={() => change(PLAIN)}>
                  <RotateCcw aria-hidden className="size-4" />
                </BarTool>
              )}
            </>
          )}
          {card && (
            <>
              {(canLook || changePhoto || kind === "text") && <Divider />}
              <CardOrder key={`${card.scope} ${card.path}`} card={card} looks={latest} bar={bar} />
            </>
          )}
          {backgrounds.length > 0 && (
            <>
              {(canLook || changePhoto || card || kind === "text") && <Divider />}
              <PaintBucket aria-hidden className="mx-1.5 size-4 text-muted" />
              {backgrounds.map((b) => {
                const name = looks.name(b.scope, b.path, b.label);
                return (
                  <BarTool key={b.i} label={t("Background: {name}", { name })} pressed={open === b.i} onClick={() => openBox(b.i)} wide>
                    <span aria-hidden className="size-3.5 rounded-full border border-line-strong" style={{ background: looks.get(b.scope, b.path)?.background ?? "transparent" }} />
                    {name}
                  </BarTool>
                );
              })}
            </>
          )}
          <BarTool label={t("Close")} onClick={onClose}>
            <X aria-hidden className="size-4" />
          </BarTool>
        </div>
        {open === "icon" && canLook && (
          <div className="p-3">
            <Button type="button" variant="outline" size="sm" className="mb-2 w-[25rem] max-w-full" onClick={() => setPicking(true)}>
              <ImagePlus aria-hidden className="size-4" /> {look?.photo ? t("Another photo") : t("Upload your own photo")}
            </Button>
            <IconGrid value={look?.photo ? undefined : (looks.icon?.(scope, path) ?? look?.icon ?? target.shown)} onChange={(icon) => change({ icon, photo: null })} />
          </div>
        )}
        {open === "color" && canLook && !(isIcon && look?.photo) && (
          <div className="p-3">
            <ColorField label={colorLabel} value={look?.color ?? null} onChange={(color) => change({ color })} />
          </div>
        )}
        {open === "container" && canLook && isText && <TextBoxPanel look={look} onChange={change} />}
        {added && place && open === null && (
          <AddedPhotoPanel
            image={added}
            kind={holder?.kind ?? "container"}
            room={() => roomIn(holder ?? { scope, path: place.box })}
            onChange={(patch) => patchImage(latest, scope, place.box, place.index, patch)}
            onRemove={() => {
              latest.set(scope, place.box, { images: (latest.get(scope, place.box)?.images ?? []).filter((_, i) => i !== place.index) });
              onClose();
            }}
          />
        )}
        {colored && looks.can(colored.scope) && (
          <BoxPanel
            key={`${colored.scope} ${colored.path}`}
            name={looks.name(colored.scope, colored.path, colored.label)}
            kind={colored.kind}
            look={looks.get(colored.scope, colored.path)}
            onChange={(patch) => latest.set(colored.scope, colored.path, patch)}
            tab={tab}
            onTab={onTab}
            room={() => roomIn(colored)}
            inGrid={inGrid(colored)}
            onPhoto={(index) => onPhoto(colored.scope, colored.path, index)}
            onRemove={removeBox && (() => { removeBox(); onClose(); })}
          >
            {colored.sizable && (
              <div className="mt-3 flex items-center gap-0.5 text-[0.8rem]">
                <span className="me-2 text-ink-soft">{t("Button size")}</span>
                <BarTool label={t("Smaller button")} disabled={boxSize <= TEXT_SIZE.min} onClick={() => resizeBox(-TEXT_SIZE.step)}>
                  <Minus aria-hidden className="size-4" />
                </BarTool>
                <span className="min-w-10 text-center tabular-nums" aria-live="polite">{boxSize}%</span>
                <BarTool label={t("Larger button")} disabled={boxSize >= TEXT_SIZE.max} onClick={() => resizeBox(TEXT_SIZE.step)}>
                  <Plus aria-hidden className="size-4" />
                </BarTool>
              </div>
            )}
          </BoxPanel>
        )}
      </div>
      {isIcon && canLook && (
        <ImagePicker
          open={picking}
          onClose={() => setPicking(false)}
          onSelect={([image]) => image && change({ photo: { id: image.id, src: image.src }, icon: null })}
          title={t("Choose a photo for the icon")}
        />
      )}
    </>,
    document.body,
  );
}

const PLAIN: ElementStylePatch = { color: null, size: null, weight: null, italic: null, underline: null, align: null, icon: null, photo: null, ...NO_TEXT_BOX };
const ALIGN = [
  { value: "left", label: msg("Align left"), icon: AlignLeft },
  { value: "center", label: msg("Align center"), icon: AlignCenter },
  { value: "right", label: msg("Align right"), icon: AlignRight },
] as const;

const Divider = () => <span aria-hidden className="mx-0.5 h-5 w-px bg-line" />;
