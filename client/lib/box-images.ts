// Where a photo can stand in a container of the page, and what the editor recommends for one of its
// size. Pure, with `.ts` siblings only, so `npm test` can load it.
import type { BoxImage, ImagePlace } from "./style.ts";

/**
 * A container as measured on the page, in px. `free`: the empty height under its content. `gap`: a
 * larger empty stretch between its texts (a card whose button stands at the bottom), from its top.
 * `pad`: the container's own space under that empty height.
 */
export type Room = { width: number; height: number; free: number; pad?: number; gap?: { top: number; height: number } };

/** Less empty height than this is the design's own spacing, not room for a photo. */
export const FREE_ROOM = 90;
const GAP = 16;
/** Room is measured from the letters; a line of text reaches a little below them. */
const LINE = 8;

/** The place that suits the container best: its empty part first, then beside the text where it is wide, else above it. */
export function recommendedPlace(room: Room): ImagePlace {
  if (room.free >= FREE_ROOM) return "bottom";
  if (room.gap && room.gap.height >= FREE_ROOM) return "free";
  return room.width >= 620 && room.width > room.height * 1.4 ? "end" : "top";
}

/** How a photo put there starts out. In the empty part it fills exactly that, so the container doesn't grow. */
export function startingLook(place: ImagePlace, room: Room): Partial<BoxImage> {
  switch (place) {
    case "bottom":
      return room.free >= FREE_ROOM ? { size: 100, height: Math.max(40, Math.min(1600, Math.round(room.free - GAP - LINE))) } : { size: 100 };
    case "top":
      return { size: 100 };
    case "start":
    case "end":
      return { size: 40 };
    case "background":
      return { x: 50, y: 50 };
    case "free": {
      // In the empty part if there is one, else in the corner most texts leave free.
      const gap = room.gap;
      if (!gap || gap.height < FREE_ROOM) return { size: 35, x: 100, y: 100 };
      const height = Math.max(40, Math.min(1600, Math.round(gap.height - 2 * GAP)));
      return { size: 85, height, x: 50, y: freePosition(room, { width: 0, height }, 0, gap.top + GAP).y };
    }
  }
}

const round = (px: number) => Math.max(200, Math.ceil(px / 50) * 50);

/** The smallest photo that stays sharp there, in px (twice the space it takes, for sharp screens). */
export function photoSize(place: ImagePlace, room: Room): { width: number; height: number | null } {
  const look = startingLook(place, room);
  const width = round(room.width * ((look.size ?? 100) / 100) * 2);
  if (place === "background") return { width, height: round(room.height * 2) };
  return { width, height: look.height ? round(look.height * 2) : null };
}

/** Where a photo dragged to `left`, `top` inside its container stands, in percent (0 = one edge, 100 = the other). */
export function freePosition(container: { width: number; height: number }, photo: { width: number; height: number }, left: number, top: number): { x: number; y: number } {
  const share = (at: number, room: number) => (room <= 0 ? 0 : Math.round(Math.min(1, Math.max(0, at / room)) * 100));
  return { x: share(left, container.width - photo.width), y: share(top, container.height - photo.height) };
}

/** An added photo's place in its container's list, as the page marks it: "items.card-1#0". */
export const addedPath = (box: string, index: number) => `${box}#${index}`;
export function readAddedPath(path: string): { box: string; index: number } {
  const cut = path.lastIndexOf("#");
  return { box: path.slice(0, cut), index: Number(path.slice(cut + 1)) };
}
