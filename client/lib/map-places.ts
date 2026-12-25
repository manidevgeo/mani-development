// The company's places on Google's map. The map itself is Google's keyless embed; the markers are the
// website's own, so their place on it is worked out here (the map's Web Mercator projection). Pure,
// so `npm test` can load it.

export type MapPlace = { id: string; name: string; address: string; mapUrl: string; latitude: number | null; longitude: number | null };
export type Pinned = MapPlace & { latitude: number; longitude: number };
export type MapView = { latitude: number; longitude: number; zoom: number };
type Size = { width: number; height: number };

const TILE = 256;
export const MAP_ZOOM = { min: 2, max: 19, place: 16 } as const;
/** Room kept around the markers, so none stands at the edge: the marker's own height above it. */
const MARGIN = { x: 56, top: 124, bottom: 40 };

export const isPinned = (p: MapPlace): p is Pinned => p.latitude !== null && p.longitude !== null;

/** Where a point is on the whole world's map, 0–1 from the left and top. */
function project(latitude: number, longitude: number) {
  const sin = Math.min(0.9999, Math.max(-0.9999, Math.sin((latitude * Math.PI) / 180)));
  return { x: longitude / 360 + 0.5, y: 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI) };
}
function unproject(x: number, y: number) {
  return { latitude: (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI, longitude: (x - 0.5) * 360 };
}

/** A place's point in the map's box, in px from its top left corner. */
export function pointOnMap(place: { latitude: number; longitude: number }, view: MapView, size: Size): { left: number; top: number } {
  const world = TILE * 2 ** view.zoom;
  const at = project(place.latitude, place.longitude);
  const center = project(view.latitude, view.longitude);
  return { left: size.width / 2 + (at.x - center.x) * world, top: size.height / 2 + (at.y - center.y) * world };
}

/** The closest view with every place in it; one place alone is shown at street level. */
export function viewOf(places: Pinned[], size: Size): MapView | null {
  if (!places.length) return null;
  const points = places.map((p) => project(p.latitude, p.longitude));
  const [left, right] = [Math.min(...points.map((p) => p.x)), Math.max(...points.map((p) => p.x))];
  const [top, bottom] = [Math.min(...points.map((p) => p.y)), Math.max(...points.map((p) => p.y))];
  const fits = (span: number, room: number) => (span <= 0 ? Infinity : Math.log2(Math.max(room, 80) / (span * TILE)));
  const zoom = Math.max(MAP_ZOOM.min, Math.floor(Math.min(fits(right - left, size.width - 2 * MARGIN.x), fits(bottom - top, size.height - MARGIN.top - MARGIN.bottom), MAP_ZOOM.place)));
  // Markers stand above their points: several are moved down, so the top one is whole. One alone has the room.
  const down = places.length > 1 ? (MARGIN.top - MARGIN.bottom) / 2 / (TILE * 2 ** zoom) : 0;
  return { ...unproject((left + right) / 2, (top + bottom) / 2 - down), zoom };
}

const round = (n: number) => Number(n.toFixed(6));

/** Google's map without a marker of its own, at a view. No API key; `lang` sets the labels' language. */
export const viewSrc = (v: MapView, lang: string) => `https://maps.google.com/maps?ll=${round(v.latitude)},${round(v.longitude)}&z=${v.zoom}&hl=${encodeURIComponent(lang)}&output=embed`;
/** The same for a place known only by its address: Google finds it and centers on it. */
export const addressSrc = (address: string, zoom: number, lang: string) => `https://maps.google.com/maps?q=${encodeURIComponent(address)}&z=${zoom}&hl=${encodeURIComponent(lang)}&output=embed`;

/** Google Maps for a place: its own link, else a search for its point or address. */
export function placeHref(p: MapPlace): string {
  if (/^https?:\/\//i.test(p.mapUrl)) return p.mapUrl;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(isPinned(p) ? `${p.latitude},${p.longitude}` : p.address)}`;
}

/** Where a click on a place's marker leads: Google Maps at the marker's very point (a place's own link may show
 * another part of the map), else its link or address. */
export function markerHref(p: Omit<MapPlace, "id" | "name">): string {
  return placeHref({ ...p, id: "", name: "", mapUrl: p.latitude !== null && p.longitude !== null ? "" : p.mapUrl });
}

/** The company's main office (Admin › Settings), then the locations added to it. */
export function mapPlaces(
  s: { address: string; mapUrl: string; latitude: number | null; longitude: number | null; locations?: MapPlace[] },
  mainName: string,
): MapPlace[] {
  const main: MapPlace = { id: "main", name: mainName, address: s.address, mapUrl: s.mapUrl, latitude: s.latitude, longitude: s.longitude };
  return [main, ...(s.locations ?? [])].filter((p) => isPinned(p) || p.address.trim());
}

/**
 * The point in what an admin pastes: "41.7151, 44.7471" (a right click in Google Maps copies that) or
 * a long Google Maps link. Short links (maps.app.goo.gl) don't say where they lead: null.
 */
export function readPoint(text: string): { latitude: number; longitude: number } | null {
  const N = "(-?\\d{1,3}(?:\\.\\d+)?)";
  const patterns = [`!3d${N}!4d${N}`, `[?&](?:q|query|ll|destination)=${N}(?:,|%2C)\\s*${N}`, `@${N},${N}`, `^\\s*${N}\\s*[,;\\s]\\s*${N}\\s*$`];
  for (const pattern of patterns) {
    const found = new RegExp(pattern, "i").exec(text);
    if (!found) continue;
    const [latitude, longitude] = [Number(found[1]), Number(found[2])];
    if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) return { latitude, longitude };
  }
  return null;
}
