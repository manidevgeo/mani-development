"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Minus, Plus } from "lucide-react";
import { ContactLink } from "@/components/contact/ContactLink";
import { useSiteSettings } from "@/components/layout/SiteSettings";
import { SiteText, UiText } from "@/components/site-edit/SiteEdit";
import { LogoMarker, MarkerLabel } from "@/components/ui/MapMarker";
import { useTranslation } from "@/i18n/client";
import { cx } from "@/lib/format";
import { MAP_ZOOM, addressSrc, isPinned, mapPlaces, markerHref, placeHref, pointOnMap, viewOf, viewSrc, type MapPlace } from "@/lib/map-places";

const ALL = "all";

/** The office and the added locations, as the map shows them. */
export function useMapPlaces(): MapPlace[] {
  const { t } = useTranslation("contact");
  return mapPlaces(useSiteSettings(), t("map.office"));
}

/** A place's name and address, editable in the edit page. */
function PlaceText({ place, part }: { place: MapPlace; part: "name" | "address" }) {
  if (place.id === "main") return part === "name" ? <UiText id="contact:map.office" /> : <SiteText k="settings.address">{place.address}</SiteText>;
  return <SiteText k={`location.${place.id}.${part}`}>{place[part]}</SiteText>;
}

/** The label's room on the map: its widest half, and the height of three lines with the gap. */
const LABEL = { half: 112, height: 84 };

/** A place's marker, leading to Google Maps; on hover or keyboard focus its label says the full address. */
function PlaceMarker({ place, at, size }: { place: MapPlace; at: { left: number; top: number }; size: { width: number; height: number } }) {
  // Beside the map's edges the label moves inwards; at the bottom it stands over the marker.
  const shift = Math.min(size.width - LABEL.half, Math.max(LABEL.half, at.left)) - at.left;
  const above = at.top + LABEL.height > size.height;
  const { t } = useTranslation("common");
  return (
    <ContactLink
      channel="map"
      href={markerHref(place)}
      aria-label={`${[place.name, place.address].filter(Boolean).join(", ")} ${t("a11y.opensInNewTab")}`}
      className="group absolute -translate-x-1/2 -translate-y-full hover:z-10 focus-visible:z-10"
      style={at}
    >
      <LogoMarker className="origin-bottom transition-transform group-hover:scale-105 group-focus-visible:scale-105 motion-reduce:transition-none" />
      <MarkerLabel className={above ? "bottom-full mb-3" : "top-full mt-1.5"} shift={shift}>
        {place.address.trim() || place.name}
      </MarkerLabel>
    </ContactLink>
  );
}

/**
 * Google's map with the company's own black logo markers on it, one for each place. The embed takes no
 * markers of ours and doesn't say when it is moved, so it is a still picture here (the markers always
 * stand right) with zoom buttons; a marker and the link beside a place open the real map. `tall`: fills its parent.
 */
export function LocationsMap({ tall }: { tall?: boolean }) {
  const { t, i18n } = useTranslation("contact");
  const { t: tc } = useTranslation("common");
  const company = useSiteSettings().companyName;
  const places = useMapPlaces();
  const pinned = places.filter(isPinned);
  const [wanted, setWanted] = useState(ALL);
  const [zoomBy, setZoomBy] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // A window being resized: once it stands still, as every new view loads the map again.
    let wait: ReturnType<typeof setTimeout> | undefined;
    const watch = new ResizeObserver(() => {
      clearTimeout(wait);
      wait = setTimeout(() => setSize({ width: el.clientWidth, height: el.clientHeight }), 120);
    });
    watch.observe(el);
    return () => {
      clearTimeout(wait);
      watch.disconnect();
    };
  }, []);

  const chosen = places.find((p) => p.id === wanted) ?? (pinned.length ? null : places[0]!);
  const base = size && viewOf(chosen ? [chosen].filter(isPinned) : pinned, size);
  const clamp = (zoom: number) => Math.min(MAP_ZOOM.max, Math.max(MAP_ZOOM.min, zoom));
  const zoom = clamp((base?.zoom ?? MAP_ZOOM.place) + zoomBy);
  const view = base && { ...base, zoom };
  const src = !size ? undefined : view ? viewSrc(view, i18n.language) : addressSrc(chosen?.address ?? "", zoom, i18n.language);
  const choose = (id: string) => {
    setWanted(id);
    setZoomBy(0);
  };
  const step = (by: number) => setZoomBy(clamp(zoom + by) - (base?.zoom ?? MAP_ZOOM.place));
  const shown = chosen ? [chosen] : places;
  const control = "grid size-10 place-items-center bg-[#1b1a17] text-white transition-colors hover:bg-gold hover:text-[#1c1a16] disabled:opacity-40";
  const chip = (on: boolean) => cx("min-h-10 rounded-full border px-4 text-[0.84rem] font-medium transition-colors", on ? "border-gold bg-gold text-[#1c1a16]" : "border-gold/40 text-[#e6e2d8] hover:border-gold");

  return (
    <div className={cx("flex flex-col", tall && "h-full")}>
      <div ref={box} className={cx("relative isolate overflow-hidden bg-[#e7e4dc]", tall ? "min-h-0 flex-1" : "h-[17.5rem] sm:h-[22.5rem]")}>
        {src && (
          <iframe key={src} src={src} title={t("map.iframeTitle", { company })} loading="lazy" referrerPolicy="no-referrer-when-downgrade" tabIndex={-1} className="pointer-events-none absolute inset-0 block size-full border-0" />
        )}
        {size &&
          (view ? (
            pinned.map((p) => {
              const at = pointOnMap(p, view, size);
              if (at.left < -44 || at.left > size.width + 44 || at.top < 0 || at.top > size.height + 112) return null;
              return <PlaceMarker key={p.id} place={p} at={at} size={size} />;
            })
          ) : (
            // Google centers on the address; its own pin stands under this one.
            chosen && <PlaceMarker place={chosen} at={{ left: size.width / 2, top: size.height / 2 }} size={size} />
          ))}
        {/* At the start: the round call and chat buttons stand at the other side. */}
        <div className="absolute start-3 top-1/2 z-20 grid -translate-y-1/2 divide-y divide-white/15 overflow-hidden rounded-[6px] shadow-card">
          <button type="button" className={control} onClick={() => step(1)} disabled={zoom >= MAP_ZOOM.max} aria-label={t("map.zoomIn")}>
            <Plus aria-hidden className="size-4.5" />
          </button>
          <button type="button" className={control} onClick={() => step(-1)} disabled={zoom <= MAP_ZOOM.min} aria-label={t("map.zoomOut")}>
            <Minus aria-hidden className="size-4.5" />
          </button>
        </div>
      </div>

      {places.length > 1 && (
        <div role="group" aria-label={t("map.places")} className="flex flex-wrap gap-2 px-4 pt-3.5">
          {pinned.length > 1 && (
            <button type="button" aria-pressed={!chosen} onClick={() => choose(ALL)} className={chip(!chosen)}>
              <UiText id="contact:map.all" />
            </button>
          )}
          {places.map((p) => (
            <button key={p.id} type="button" aria-pressed={chosen?.id === p.id} onClick={() => choose(p.id)} className={chip(chosen?.id === p.id)}>
              <PlaceText place={p} part="name" />
            </button>
          ))}
        </div>
      )}
      <ul className="grid gap-x-6 gap-y-1 px-4 py-2.5 min-[701px]:grid-cols-2">
        {shown.map((p) => (
          <li key={p.id} className="flex min-w-0 items-center justify-between gap-3 text-[0.86rem] text-[#e6e2d8]">
            <span className="min-w-0 wrap-anywhere">
              {places.length > 1 && !chosen && <b className="font-semibold text-white">{p.name}{p.address && ": "}</b>}
              {p.address && <PlaceText place={p} part="address" />}
            </span>
            <ContactLink channel="map" href={placeHref(p)} className="inline-flex min-h-10 shrink-0 items-center gap-1 text-[var(--gold-light)] underline-offset-4 hover:underline">
              Google Maps <ArrowUpRight aria-hidden className="size-4 rtl:-scale-x-100" />
              <span className="sr-only"> {tc("a11y.opensInNewTab")}</span>
            </ContactLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
