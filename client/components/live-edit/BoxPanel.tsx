"use client";

// The options of a container chosen on the page: its color, its size, and the photos in it.
import { useId, useState, type ReactNode } from "react";
import { AlignCenter, AlignLeft, AlignRight, ImagePlus, Trash2 } from "lucide-react";
import { ImagePicker } from "@/components/admin/ImagePicker";
import { ColorField } from "@/components/admin/StyleControls";
import { useT } from "@/components/admin/i18n";
import { Button } from "@/components/ui/Button";
import { msg } from "@/i18n/admin";
import type { ApiImage } from "@/lib/api";
import { photoSize, recommendedPlace, startingLook, type Room } from "@/lib/box-images";
import { cx } from "@/lib/format";
import { BOX_HEIGHT, BOX_WIDTH, IMAGE_HEIGHT, IMAGE_PLACES, IMAGE_SIZE, MAX_BOX_IMAGES, TEXT_PAD, type Align, type BoxImage, type BoxKind, type ElementStyle, type ElementStylePatch, type ImagePlace } from "@/lib/style";
import { BarTool } from "./BarTool";

export type BoxTab = "color" | "size" | "photos";
export type HolderKind = BoxKind | "container" | "";

/** Which options a container has. */
export function tabsOf(kind: HolderKind): BoxTab[] {
  if (!kind) return ["color"];
  if (kind === "frame") return ["size"];
  return kind === "button" ? ["color", "size"] : ["color", "size", "photos"];
}

const TAB: Record<BoxTab, string> = { color: msg("Color"), size: msg("Size"), photos: msg("Photos") };

type PanelProps = {
  name: string;
  kind: HolderKind;
  look: ElementStyle | undefined;
  onChange: (patch: ElementStylePatch) => void;
  tab: BoxTab;
  onTab: (tab: BoxTab) => void;
  /** Measures the container as it stands now. */
  room: () => Room;
  /** It stands in a grid, so it can take more than one column. */
  inGrid: boolean;
  /** Chooses one of its photos on the page. */
  onPhoto: (index: number) => void;
  onRemove: (() => void) | null;
  /** More options for its color tab. */
  children?: ReactNode;
};

export function BoxPanel({ name, kind, look, onChange, tab, onTab, room, inGrid, onPhoto, onRemove, children }: PanelProps) {
  const t = useT();
  const tabs = tabsOf(kind);
  const shown = tabs.includes(tab) ? tab : tabs[0]!;
  return (
    <div className="w-[25rem]! p-3">
      {(tabs.length > 1 || onRemove) && (
        <div className="mb-3 flex items-center gap-1">
          <div role="tablist" aria-label={name} className="inline-flex rounded-full bg-paper-2 p-0.5">
            {tabs.map((x) => (
              <button
                key={x}
                type="button"
                role="tab"
                aria-selected={shown === x}
                onClick={() => onTab(x)}
                className={cx("h-7 rounded-full px-3 text-[0.78rem]", shown === x ? "bg-ink text-paper" : "text-ink-soft hover:text-ink")}
              >
                {t(TAB[x])}
              </button>
            ))}
          </div>
          <span className="flex-1" />
          {onRemove && (
            <BarTool label={t("Delete this container")} onClick={onRemove}>
              <Trash2 aria-hidden className="size-4" />
            </BarTool>
          )}
        </div>
      )}
      {shown === "color" && (
        <>
          <ColorField label={t("Background: {name}", { name })} value={look?.background ?? null} onChange={(background) => onChange({ background })} />
          {children}
        </>
      )}
      {shown === "size" && <SizeFields kind={kind} look={look} onChange={onChange} inGrid={inGrid} room={room} />}
      {shown === "photos" && <PhotoFields kind={kind} look={look} onChange={onChange} room={room} onPhoto={onPhoto} />}
    </div>
  );
}

const ALIGN: { value: Align; label: string; icon: typeof AlignLeft }[] = [
  { value: "left", label: msg("To the left"), icon: AlignLeft },
  { value: "center", label: msg("In the middle"), icon: AlignCenter },
  { value: "right", label: msg("To the right"), icon: AlignRight },
];
const SPANS = [
  { value: null, label: msg("One column") },
  { value: "two", label: msg("Two columns") },
  { value: "full", label: msg("Whole row") },
] as const;

function SizeFields({ kind, look, onChange, inGrid, room }: { kind: HolderKind; look: ElementStyle | undefined; onChange: (patch: ElementStylePatch) => void; inGrid: boolean; room: () => Room }) {
  const t = useT();
  const band = kind === "band" || kind === "opening";
  // Read when the tab opens; from then on the slider starts there.
  const [now] = useState(room);
  const changed = look?.width || look?.height || look?.span;
  return (
    <div className="grid gap-3">
      {inGrid && (
        <Choice label={t("Columns it takes")}>
          {SPANS.map((s) => (
            <Pill key={s.label} pressed={(look?.span ?? null) === s.value} onClick={() => onChange({ span: s.value })}>
              {t(s.label)}
            </Pill>
          ))}
        </Choice>
      )}
      {!band && <Slider label={t("Width")} unit="%" range={BOX_WIDTH} value={look?.width ?? null} start={100} none={t("Full width")} onChange={(width) => onChange({ width: width === 100 ? null : width })} />}
      {!band && look?.width && <AlignChoice value={look.align} onChange={(align) => onChange({ align })} />}
      <Slider
        label={kind === "frame" ? t("Height") : t("Least height")}
        unit="px"
        range={BOX_HEIGHT}
        sliderMax={band ? 1600 : 1000}
        value={look?.height ?? null}
        start={Math.min(BOX_HEIGHT.max, now.height)}
        none={kind === "frame" ? t("As in the design") : t("As tall as its content")}
        onChange={(height) => onChange({ height })}
      />
      <p className="text-[0.75rem] text-muted">
        {t("You can also drag the corner on the page. On phones it is as wide as the screen and as tall as its content.")}
      </p>
      {changed && (
        <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => onChange({ width: null, height: null, span: null, align: null })}>
          {t("Back to the design's own size")}
        </Button>
      )}
    </div>
  );
}

export const PLACE: Record<ImagePlace, string> = {
  top: msg("Above the content"),
  bottom: msg("Below the content"),
  start: msg("Left of the content"),
  end: msg("Right of the content"),
  background: msg("Behind the content"),
  free: msg("Anywhere: drag it"),
};
const placesFor = (kind: HolderKind) => IMAGE_PLACES.filter((p) => kind !== "opening" || p !== "background");

function PhotoFields({ kind, look, onChange, room: measure, onPhoto }: { kind: HolderKind; look: ElementStyle | undefined; onChange: (patch: ElementStylePatch) => void; room: () => Room; onPhoto: (index: number) => void }) {
  const t = useT();
  const images = look?.images ?? [];
  // Measured again after each photo: it takes some of the room.
  const [measured, setMeasured] = useState(() => ({ count: images.length, room: measure() }));
  if (measured.count !== images.length) setMeasured({ count: images.length, room: measure() });
  const { room } = measured;
  const best = recommendedPlace(room);
  const [wanted, setPlace] = useState<ImagePlace | null>(null);
  const place = wanted ?? best;
  const [picking, setPicking] = useState(false);
  const size = photoSize(place, room);

  const add = (image: ApiImage) => {
    onChange({ images: [...images, boxImage(image, { place, ...startingLook(place, room) })] });
    setPlace(null);
    onPhoto(images.length);
  };

  return (
    <div className="grid gap-3">
      {images.length > 0 && (
        <Choice label={t("Photos in it")}>
          {images.map((image, i) => (
            <button key={`${image.id}-${i}`} type="button" onClick={() => onPhoto(i)} aria-label={t("Photo {value}: {place}", { value: i + 1, place: t(PLACE[image.place]) })} title={t(PLACE[image.place])} className="size-11 overflow-hidden rounded border border-line-strong hover:border-ink">
              {/* eslint-disable-next-line @next/next/no-img-element -- a small thumbnail in the editor */}
              <img src={image.src} alt="" className="size-full object-cover" />
            </button>
          ))}
        </Choice>
      )}
      {images.length >= MAX_BOX_IMAGES ? (
        <p className="text-[0.8rem] text-muted">{t("At most {max} photos in one container.", { max: MAX_BOX_IMAGES })}</p>
      ) : (
        <>
          <PlaceChoice label={t("Where the photo goes")} places={placesFor(kind)} value={place} best={best} onChange={setPlace} />
          <p className="text-[0.75rem] text-muted">
            {size.height ? t("Best photo size here: {width} × {height} px or larger.", { width: size.width, height: size.height }) : t("Best photo size here: {width} px wide or more.", { width: size.width })}
          </p>
          <Button type="button" size="sm" onClick={() => setPicking(true)}>
            <ImagePlus aria-hidden className="size-4" /> {t("Choose the photo")}
          </Button>
        </>
      )}
      <ImagePicker open={picking} onClose={() => setPicking(false)} onSelect={([image]) => image && add(image)} title={t("Choose a photo")} />
    </div>
  );
}

const boxImage = (image: ApiImage, look: Partial<BoxImage> & { place: ImagePlace }): BoxImage => ({ ...look, id: image.id, src: image.src, w: image.width, h: image.height, alt: image.alt });

/** The options of a photo added to a container. */
export function AddedPhotoPanel({ image, kind, room, onChange, onRemove }: { image: BoxImage; kind: HolderKind; room: () => Room; onChange: (patch: Partial<BoxImage>) => void; onRemove: () => void }) {
  const t = useT();
  const [picking, setPicking] = useState(false);
  const { place } = image;
  const set = (patch: { [K in keyof BoxImage]?: BoxImage[K] | null }) => onChange(Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v ?? undefined])));
  return (
    <div className="grid w-[25rem]! gap-3 p-3">
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setPicking(true)}>
          <ImagePlus aria-hidden className="size-4" /> {t("Change photo")}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onRemove}>
          <Trash2 aria-hidden className="size-4" /> {t("Take this photo away")}
        </Button>
      </div>
      <PlaceChoice
        label={t("Where the photo goes")}
        places={placesFor(kind)}
        value={place}
        onChange={(next) => {
          // The new place starts from its own size, as a new photo there would.
          if (next !== place) set({ size: null, height: null, align: null, x: null, y: null, ...startingLook(next, room()), place: next });
        }}
      />
      {place !== "background" && (
        <>
          <Slider label={t("Photo width")} unit="%" range={IMAGE_SIZE} value={image.size ?? null} start={place === "top" || place === "bottom" ? 100 : 40} onChange={(size) => set({ size })} />
          <Slider label={t("Photo height")} unit="px" range={IMAGE_HEIGHT} sliderMax={1000} value={image.height ?? null} start={240} none={t("The whole photo")} onChange={(height) => set({ height })} />
        </>
      )}
      {(place === "top" || place === "bottom") && (image.size ?? 100) < 100 && <AlignChoice value={image.align ?? "center"} onChange={(align) => set({ align })} />}
      {(place === "free" || place === "background") && (
        <>
          <Slider label={place === "free" ? t("From left to right") : t("Part shown: from left to right")} unit="%" range={PERCENT} value={image.x ?? null} start={50} onChange={(x) => set({ x })} />
          <Slider label={place === "free" ? t("From top to bottom") : t("Part shown: from top to bottom")} unit="%" range={PERCENT} value={image.y ?? null} start={50} onChange={(y) => set({ y })} />
        </>
      )}
      {place === "free" && <p className="text-[0.75rem] text-muted">{t("Drag the photo on the page to move it. On phones it stands under the content.")}</p>}
      <ImagePicker open={picking} onClose={() => setPicking(false)} onSelect={([next]) => next && onChange(boxImage(next, { place }))} title={t("Choose a photo")} />
    </div>
  );
}

/** The options of a text that is a container itself. */
export function TextBoxPanel({ look, onChange }: { look: ElementStyle | undefined; onChange: (patch: ElementStylePatch) => void }) {
  const t = useT();
  return (
    <div className="grid w-[25rem]! gap-3 p-3">
      <ColorField label={t("Container color")} value={look?.background ?? null} onChange={(background) => onChange({ background })} />
      <Slider label={t("Width")} unit="%" range={BOX_WIDTH} value={look?.width ?? null} start={100} none={t("As wide as the text")} onChange={(width) => onChange({ width })} />
      <Slider label={t("Least height")} unit="px" range={BOX_HEIGHT} sliderMax={800} value={look?.height ?? null} start={60} none={t("As tall as its content")} onChange={(height) => onChange({ height })} />
      <Slider label={t("Space around the text")} unit="px" range={TEXT_PAD} value={look?.pad ?? null} start={16} onChange={(pad) => onChange({ pad: pad ?? 0 })} />
      <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => onChange(NO_TEXT_BOX)}>
        <Trash2 aria-hidden className="size-4" /> {t("Take the container away")}
      </Button>
    </div>
  );
}
export const NO_TEXT_BOX: ElementStylePatch = { background: null, width: null, height: null, pad: null };

// ─── Fields ───

const PERCENT = { min: 0, max: 100, step: 1 };

/** A number set by a slider or typed; `none` is the label of the button that takes it away. */
function Slider({ label, unit, range, sliderMax, value, start, none, onChange }: { label: string; unit: string; range: { min: number; max: number; step: number }; sliderMax?: number; value: number | null; /** Where the slider stands while there is no value. */ start: number; none?: string; onChange: (value: number | null) => void }) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(range.max, Math.max(range.min, Math.round(n)));
  const commit = () => {
    if (typed !== null && typed.trim() && Number.isFinite(Number(typed))) onChange(clamp(Number(typed)));
    setTyped(null);
  };
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-[0.8rem]">
        <label htmlFor={id} className="font-medium text-ink-soft">{label}</label>
        <span className="flex items-center gap-1 text-muted">
          <input
            type="text"
            inputMode="numeric"
            aria-label={`${label} (${unit})`}
            value={typed ?? value ?? start}
            onChange={(e) => setTyped(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
            }}
            className="h-7 w-14 border border-line-strong bg-card px-1.5 text-end text-ink tabular-nums"
          />
          {unit}
        </span>
      </div>
      <input id={id} type="range" min={range.min} max={sliderMax ?? range.max} step={range.step === 1 ? 1 : 5} value={Math.min(value ?? start, sliderMax ?? range.max)} onChange={(e) => onChange(clamp(Number(e.target.value)))} className="mt-1 w-full accent-[var(--ink)]" />
      {none && value !== null && (
        <button type="button" onClick={() => onChange(null)} className="text-[0.75rem] text-muted underline underline-offset-2 hover:text-ink">
          {none}
        </button>
      )}
    </div>
  );
}

function Choice({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 text-[0.8rem] font-medium text-ink-soft">{label}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Pill({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={pressed} onClick={onClick} className={cx("h-8 rounded border px-2.5 text-[0.78rem]", pressed ? "border-ink bg-ink text-paper" : "border-line-strong text-ink-soft hover:border-ink")}>
      {children}
    </button>
  );
}

function AlignChoice({ value, onChange }: { value: Align | undefined; onChange: (align: Align) => void }) {
  const t = useT();
  return (
    <Choice label={t("Where it stands")}>
      {ALIGN.map((a) => (
        <Pill key={a.value} pressed={(value ?? "left") === a.value} onClick={() => onChange(a.value)}>
          <span className="inline-flex items-center gap-1.5">
            <a.icon aria-hidden className="size-3.5" /> {t(a.label)}
          </span>
        </Pill>
      ))}
    </Choice>
  );
}

/** The six places, each drawn small: the photo in gold, the content as lines. */
function PlaceChoice({ label, places, value, best, onChange }: { label: string; places: ImagePlace[]; value: ImagePlace; best?: ImagePlace; onChange: (place: ImagePlace) => void }) {
  const t = useT();
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 text-[0.8rem] font-medium text-ink-soft">{label}</p>
      <div className="grid grid-cols-3 gap-1.5">
        {places.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={value === p}
            onClick={() => onChange(p)}
            className={cx("grid justify-items-center gap-1 rounded border p-1.5 text-center text-[0.72rem] leading-tight", value === p ? "border-ink ring-1 ring-ink" : "border-line-strong text-ink-soft hover:border-ink")}
          >
            <PlaceDrawing place={p} />
            {t(PLACE[p])}
            {best === p && <span className="rounded-full bg-gold px-1.5 py-px text-[0.65rem] font-semibold text-[var(--brand-black)]">{t("Recommended")}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function PlaceDrawing({ place }: { place: ImagePlace }) {
  const photo = { top: "M4 4h40v11H4z", bottom: "M4 17h40v11H4z", start: "M4 4h16v24H4z", end: "M28 4h16v24H28z", background: "M2 2h44v28H2z", free: "M26 14h16v12H26z" }[place];
  const lines = { top: "M6 20h36M6 26h24", bottom: "M6 7h36M6 13h24", start: "M25 10h18M25 16h18M25 22h12", end: "M6 10h18M6 16h18M6 22h12", background: "M8 11h32M8 17h32M8 23h20", free: "M6 7h34M6 13h16M6 19h14" }[place];
  return (
    <svg aria-hidden viewBox="0 0 48 32" className="h-8 w-12">
      <rect x="0.5" y="0.5" width="47" height="31" rx="3" fill="none" stroke="currentColor" strokeOpacity="0.45" />
      <path d={photo} fill="var(--brand-gold)" fillOpacity={place === "background" ? 0.55 : 1} />
      <path d={lines} stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  );
}
