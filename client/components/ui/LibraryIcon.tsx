import type { ComponentType, ReactNode, SVGProps } from "react";
import {
  ArrowRight, Award, Banknote, BrickWall, Building2, CalendarDays, Camera, ChartColumn, Check, Clock, DoorOpen, Fence, Flame, Globe, Hammer, Handshake, Heart, House, Info,
  KeyRound, Layers, Leaf, Lightbulb, Lock, Mail, MapPin, MessageCircle, PaintRoller, PenLine, Phone, Plug, Plus, Ruler, Share2, Sofa, Star, Sun, TreePine, Truck, User, Users, Wrench,
} from "lucide-react";
import type { IconName } from "@/lib/icons";
import { LazyIcon } from "./LazyIcon";
import type { MoreIconName } from "./more-icons";

/**
 * Every icon the website draws beside its texts, by name: the ones the admin can choose
 * (lib/icons.ts; the ones the design itself doesn't use are in more-icons.tsx), and a few that belong
 * to one place of the design (PLACES).
 */
type LineProps = SVGProps<SVGSVGElement>;
type Drawing = { box?: number; /** Its own line width, for drawings on another grid. */ stroke?: number; square?: boolean; body: ReactNode };

const line = (d: string): Drawing => ({ body: <path d={d} /> });
/* Lucide has no brand icons: these are drawn on its 24px grid and stroke. */
const bubble = (d: string): Drawing => ({
  body: (
    <>
      <path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719" />
      <path d={d} />
    </>
  ),
});

const DRAWN = {
  // Line icons for the services (redesign 2026-12), drawn in gold on the dark service cards.
  buildings: line("M4 20V9l4-2v13M8 20V5l6 2v13M14 20V11l6 2v7M3 20h18"),
  drafting: line("M4 8h10v12H4zM8 4h8M14 14l6-8 2 2-6 8z"),
  document: line("M6 3h9l4 4v14H6zM9 12h7M9 16h7"),
  helmet: line("M4 17a8 8 0 0 1 16 0zM3 17h18v3H3zM12 5v5"),
  drop: line("M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"),
  digger: line("M3 20h12M5 16l3-8h5l2 8M13 8l5-4 2 3M17 20a2 2 0 1 0 4 0"),
  shield: line("M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5"),
  office: line("M4 21V4h10v17M14 9h6v12M3 21h18M7 8h3M7 12h3M7 16h3M17 13h0M17 17h0"),
  // The company's own icons (MANI_icons_final, 2026-12-23), each on its own grid. The crane and gear
  // lines are a little heavier than in the files, to match the other icons at card size.
  crane: { box: 64, stroke: 3, body: <path d="M7 57H30 M14 57V17H23V57 M14 20L23 30L14 40L23 50 M5 17H58L18 5L5 17 M18 5V17 M23 17L43 12 M50 17V36 Q50 43 45 40 M10 57H27" /> },
  pipes: { box: 48, stroke: 2.6, body: <path d="M8 9 V28 Q8 38 18 38 H37 V28 H18 V9 Z M5 9 H21 M34 26 V40 M5 15 H21" /> },
  gear: {
    box: 64,
    stroke: 3.4,
    square: true,
    // The square-toothed wheel, then its hub (a circle of radius 9).
    body: (
      <path d="M26 13 L26 7 L38 7 L38 13 L41.192 14.322 L45.435 10.080 L53.920 18.565 L49.678 22.808 L51 26 L57 26 L57 38 L51 38 L49.678 41.192 L53.920 45.435 L45.435 53.920 L41.192 49.678 L38 51 L38 57 L26 57 L26 51 L22.808 49.678 L18.565 53.920 L10.080 45.435 L14.322 41.192 L13 38 L7 38 L7 26 L13 26 L14.322 22.808 L10.080 18.565 L18.565 10.080 L22.808 14.322 Z M41 32a9 9 0 1 1-18 0a9 9 0 1 1 18 0z" />
    ),
  },
  // The company's own picture for the land service (2026-12-24): a pin standing in a ring.
  plot: { box: 512, stroke: 37, body: <path d="M320 122.5a64 64 0 1 1-128 0a64 64 0 1 1 128 0zM256 186V357M176 288C102 305 53.5 335 53.5 368C53.5 412 144 448 256 448S458.5 412 458.5 368C458.5 335 410 305 336 288" /> },
  whatsapp: bubble("M9.2 8.2c-.4.3-.7.8-.6 1.4.4 2.6 2.4 4.7 5 5.3.6.1 1.2-.2 1.5-.7l.3-.6-1.9-1-.8.8a4.2 4.2 0 0 1-2.2-2.2l.8-.8-1-1.9Z"),
  messenger: bubble("m7.5 13.5 3-3.25 2.75 2 3.25-2.75-3 3.25-2.75-2Z"),
  facebook: line("M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"),
  instagram: {
    body: (
      <>
        <rect x="2" y="2" width="20" height="20" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <path d="M17.5 6.5h.01" />
      </>
    ),
  },
  linkedin: {
    body: (
      <>
        <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z" />
        <rect x="2" y="9" width="4" height="12" />
        <circle cx="4" cy="4" r="2" />
      </>
    ),
  },
  behance: {
    body: (
      <>
        <path d="M2.5 6h4.75a2.75 2.75 0 0 1 0 5.5H2.5zM2.5 11.5h5.25a3.25 3.25 0 0 1 0 6.5H2.5z" />
        <path d="M14.5 14.25h7a3.5 3.5 0 1 0-1.03 2.48" />
        <path d="M15.5 8h5" />
      </>
    ),
  },
  // PLACES: Home's contact card and its map.
  "contact-phone": line("M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"),
  "contact-email": line("M3 5h18v14H3zM3 6l9 7 9-7"),
  "contact-address": {
    body: (
      <>
        <path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
  },
  "map-marker": {
    body: (
      <g stroke="none">
        <path d="M12 22s8-7 8-12a8 8 0 0 0-16 0c0 5 8 12 8 12z" fill="currentColor" />
        <circle cx="12" cy="10" r="3" fill="#fff" />
      </g>
    ),
  },
} satisfies Record<string, Drawing>;

const LUCIDE = {
  building: Building2, house: House, hammer: Hammer, wrench: Wrench, bricks: BrickWall, layers: Layers, ruler: Ruler, paint: PaintRoller, sofa: Sofa, door: DoorOpen, fence: Fence,
  key: KeyRound, plug: Plug, bulb: Lightbulb, flame: Flame, sun: Sun, tree: TreePine, leaf: Leaf, truck: Truck, lock: Lock, camera: Camera, chart: ChartColumn, money: Banknote,
  handshake: Handshake, team: Users, person: User, award: Award, star: Star, heart: Heart, check: Check, plus: Plus, arrow: ArrowRight, pen: PenLine, phone: Phone, email: Mail,
  message: MessageCircle, address: MapPin, globe: Globe, hours: Clock, calendar: CalendarDays, social: Share2, info: Info,
} satisfies Record<string, ComponentType<LineProps>>;

/** Every drawing here: the ones the design uses, and the design's own for one place. */
export type DrawnIcon = keyof typeof DRAWN | keyof typeof LUCIDE;
// Every icon offered to the admin has a drawing.
const _all: IconName extends DrawnIcon | MoreIconName ? true : never = true;
void _all;

const has = <T extends object>(map: T, name: string): name is Extract<keyof T, string> => Object.hasOwn(map, name);

/** The icon called `name`, else `fallback` (a name this version of the website doesn't know). */
export function LibraryIcon({ name, fallback, strokeWidth = 1.5, ...props }: LineProps & { name: string; fallback: DrawnIcon }) {
  if (!has(DRAWN, name) && !has(LUCIDE, name)) {
    return <LazyIcon name={name} otherwise={<LibraryIcon name={fallback} fallback={fallback} strokeWidth={strokeWidth} {...props} />} strokeWidth={strokeWidth} {...props} />;
  }
  if (has(LUCIDE, name)) {
    const Icon: ComponentType<LineProps> = LUCIDE[name];
    return <Icon aria-hidden strokeWidth={strokeWidth} {...props} />;
  }
  const { box = 24, stroke, square, body }: Drawing = DRAWN[name];
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${box} ${box}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke ?? strokeWidth}
      strokeLinecap={square ? "square" : "round"}
      strokeLinejoin={square ? "miter" : "round"}
      {...props}
    >
      {body}
    </svg>
  );
}
