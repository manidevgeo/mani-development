"use client";

// The options of whatever the admin chose on the page: a text's color, size, weight and place, an
// icon's drawing (or own photo), color and size, a photo's change, and the background of the card, section or page it stands in. One bar for the whole editor. It finds
// its target by the marks the editable texts and containers carry (data-ed-scope with data-ed-text,
// data-ed-doc, data-ed-icon, data-ed-image or data-ed-box), so the website's own components only have to be marked.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlignCenter, AlignLeft, AlignRight, Baseline, Bold, ImagePlus, Italic, Minus, PaintBucket, Plus, RotateCcw, Shapes, Underline, X } from "lucide-react";
import { ImagePicker } from "@/components/admin/ImagePicker";
import { ColorField } from "@/components/admin/StyleControls";
import { TextCaseButtons } from "@/components/admin/TextCase";
import { useT } from "@/components/admin/i18n";
import { Button } from "@/components/ui/Button";
import { msg } from "@/i18n/admin";
import { cx } from "@/lib/format";
import { CHROME_STYLE, TEXT_SIZE, type ElementStyle, type ElementStylePatch } from "@/lib/style";
import { IconGrid } from "./IconGrid";
import { hasCase, toCase, type TextCase } from "@/lib/text-case";

/** Where the looks are kept: by scope (a section's key, "page" or "site") and path ("" = the whole section or page). */
export type Looks = {
  get: (scope: string, path: string) => ElementStyle | undefined;
  set: (scope: string, path: string, patch: ElementStylePatch) => void;
  /** Whether this admin may change looks there. */
  can: (scope: string) => boolean;
  /** A container's name in the admin's language. */
  name: (scope: string, path: string, label: string) => string;
  /** The icon at a place that keeps its own (a contact card's), instead of in its look. */
  icon?: (scope: string, path: string) => string | undefined;
  /** Opens the choice of another photo; null where this admin can't change it. */
  photo: (scope: string, path: string) => (() => void) | null;
};

type Kind = "text" | "doc" | "icon" | "image" | "box";
type Target = { kind: Kind; scope: string; path: string; /** The icon it shows. */ shown?: string };
type Box = { scope: string; path: string; label: string; /** A button that can be made smaller and larger. */ sizable: boolean };

const ATTRIBUTE: Record<Kind, string> = { text: "data-ed-text", doc: "data-ed-doc", icon: "data-ed-icon", image: "data-ed-image", box: "data-ed-box" };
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
    found.push({ scope: at.dataset.edScope ?? "", path: at.dataset.edBox ?? "", label: at.dataset.edLabel ?? "", sizable: "edSizable" in at.dataset });
  }
  return found;
}

/** The chosen element, or the visible one drawn in its place after the page was drawn again. */
function find(target: Target, el: Marked): Marked | null {
  if (el.isConnected) return el;
  const all = document.querySelectorAll<Marked>(`[data-ed-scope="${CSS.escape(target.scope)}"][${ATTRIBUTE[target.kind]}="${CSS.escape(target.path)}"]`);
  return [...all].find((x) => x.getClientRects().length > 0) ?? null;
}

export function SelectionBar({ looks }: { looks: Looks }) {
  const [target, setTarget] = useState<Target | null>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const element = useRef<Marked | null>(null);

  const choose = useCallback((el: Marked | null) => {
    element.current = el;
    const next = el ? targetOf(el) : null;
    setTarget((now) => (same(now, next) ? now : next));
    setBoxes(el ? boxesAround(el) : []);
  }, []);

  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      const el = e.target as Element | null;
      if (!el || el.closest(CHROME) || el.closest("dialog[open]")) return;
      choose(markedAt(e));
    };
    // Beside an editable text the browser would put the caret in it, which would then be chosen instead.
    const onMouseDown = (e: MouseEvent) => {
      const el = e.target as Element | null;
      if (!el || el.closest(CHROME) || el.closest("dialog[open]")) return;
      const marked = markedAt(e);
      if (!marked?.hasAttribute(ATTRIBUTE.icon) && !marked?.hasAttribute(ATTRIBUTE.image)) return;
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
  }, [choose]);

  if (!target) return null;
  return <Bar key={`${target.kind} ${target.scope} ${target.path}`} target={target} boxes={boxes} element={element} looks={looks} onClose={() => choose(null)} />;
}

const GAP = 8;

function Bar({ target, boxes, element, looks, onClose }: { target: Target; boxes: Box[]; element: React.RefObject<Marked | null>; looks: Looks; onClose: () => void }) {
  const t = useT();
  const bar = useRef<HTMLDivElement>(null);
  const outline = useRef<HTMLDivElement>(null);
  /** Which list is open: the icons, the text's or icon's colors, or a container's background (by its number in `boxes`). */
  const [open, setOpen] = useState<"icon" | "color" | number | null>(target.kind === "box" ? 0 : null);
  const [picking, setPicking] = useState(false);
  const { kind, scope, path } = target;
  const isText = kind === "text" || kind === "doc";
  const isIcon = kind === "icon";
  const look = looks.get(scope, path);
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
      // The open list of icons has room neither above nor below: beside the icon, so it stays in view.
      if (kind === "icon" && top < r.bottom && top + b.offsetHeight > r.top) {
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
    const text = (el?.innerText ?? "").replace(/\n$/, "");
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
  const colorLabel = isIcon ? t("Icon color") : t("Text color");
  if (!canLook && !changePhoto && !backgrounds.length && kind !== "text") return null;

  return createPortal(
    <>
      <div ref={outline} aria-hidden className="pointer-events-none fixed top-0 left-0 z-[54] rounded-[4px] border-2 border-focus" />
      <div
        ref={bar}
        role="toolbar"
        data-ed-chrome=""
        data-ed-bar=""
        aria-label={isText ? t("Text style and colors") : isIcon ? t("Icon and its colors") : kind === "image" ? t("Photo") : t("Background color")}
        style={CHROME_STYLE}
        className="fixed top-0 left-0 z-[70] max-w-[calc(100vw-1rem)] rounded-md border border-line bg-card text-start text-ink shadow-card"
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
              {look && (
                <BarTool label={t("Back to the design's own look")} onClick={() => change(PLAIN)}>
                  <RotateCcw aria-hidden className="size-4" />
                </BarTool>
              )}
            </>
          )}
          {backgrounds.length > 0 && (
            <>
              {(canLook || changePhoto || kind === "text") && <Divider />}
              <PaintBucket aria-hidden className="mx-1.5 size-4 text-muted" />
              {backgrounds.map((b) => {
                const name = looks.name(b.scope, b.path, b.label);
                return (
                  <BarTool key={b.i} label={t("Background: {name}", { name })} pressed={open === b.i} onClick={() => setOpen(open === b.i ? null : b.i)} wide>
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
          <div className="border-t border-line p-3">
            <Button type="button" variant="outline" size="sm" className="mb-2 w-[25rem] max-w-full" onClick={() => setPicking(true)}>
              <ImagePlus aria-hidden className="size-4" /> {look?.photo ? t("Another photo") : t("Upload your own photo")}
            </Button>
            <IconGrid value={look?.photo ? undefined : (looks.icon?.(scope, path) ?? look?.icon ?? target.shown)} onChange={(icon) => change({ icon, photo: null })} />
          </div>
        )}
        {open === "color" && canLook && !(isIcon && look?.photo) && (
          <div className="border-t border-line p-3">
            <ColorField label={colorLabel} value={look?.color ?? null} onChange={(color) => change({ color })} />
          </div>
        )}
        {colored && looks.can(colored.scope) && (
          <div className="border-t border-line p-3">
            <ColorField
              key={`${colored.scope} ${colored.path}`}
              label={t("Background: {name}", { name: looks.name(colored.scope, colored.path, colored.label) })}
              value={looks.get(colored.scope, colored.path)?.background ?? null}
              onChange={(background) => looks.set(colored.scope, colored.path, { background })}
            />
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
          </div>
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

const PLAIN: ElementStylePatch = { color: null, size: null, weight: null, italic: null, underline: null, align: null, icon: null, photo: null };
const ALIGN = [
  { value: "left", label: msg("Align left"), icon: AlignLeft },
  { value: "center", label: msg("Align center"), icon: AlignCenter },
  { value: "right", label: msg("Align right"), icon: AlignRight },
] as const;

const Divider = () => <span aria-hidden className="mx-0.5 h-5 w-px bg-line" />;

function BarTool({ label, onClick, pressed, disabled, wide, children }: { label: string; onClick: () => void; pressed?: boolean; disabled?: boolean; wide?: boolean; children: ReactNode }) {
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
