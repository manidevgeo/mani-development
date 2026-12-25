import { z } from "zod";

/**
 * The look of a page and of each section, chosen in the editor. Colors are exact #rrggbb values
 * (stored lower-case), and everything else is a fixed choice, so nothing but a color can ever
 * reach the website's styles.
 */

/** The website's icon library, by name (the drawings: client/lib/icons.ts and components/ui/LibraryIcon.tsx). */
export const ICON_NAMES = [
  "buildings", "building", "office", "house", "houseplus", "househeart", "housewifi", "houseplug", "warehouse", "factory",
  "store", "hotel", "hospital", "school", "bank", "castle", "church", "tent", "crane", "digger", "helmet", "hardhat",
  "hammer", "wrench", "toolbox", "drill", "shovel", "pickaxe", "axe", "anvil", "nut", "bolt", "bricks", "blocks", "barrier",
  "cone", "forklift", "tractor", "truck", "container", "box", "boxes", "weight", "layers", "drafting", "compasses", "ruler",
  "pencilruler", "pencil", "pen", "paint", "paintbrush", "brush", "bucket", "palette", "swatches", "plan", "grid", "frame",
  "cube", "rotate", "area", "triangle", "plot", "map", "mappinned", "address", "pinhouse", "pincheck", "compass",
  "navigation", "route", "signpost", "flag", "mountain", "snowmountain", "tree", "trees", "roundtree", "palm", "leaf",
  "sprout", "flower", "clover", "wheat", "recycle", "earth", "fence", "door", "doorclosed", "sofa", "armchair", "bed",
  "bath", "shower", "toilet", "lamp", "floorlamp", "ceilinglamp", "kitchen", "fridge", "washer", "tv", "pool", "gym",
  "dining", "coffee", "drop", "droplets", "waves", "rain", "umbrella", "pipes", "plug", "charge", "lightning", "cable",
  "battery", "bulb", "flame", "heater", "thermometer", "snowflake", "aircon", "fan", "wind", "sun", "sunrise", "moon",
  "gear", "cog", "settings", "shield", "shieldcheck", "shieldhalf", "lock", "keyhole", "key", "keycard", "cctv", "eye",
  "fingerprint", "siren", "smoke", "extinguisher", "wifi", "router", "smartphone", "laptop", "monitor", "chip", "robot",
  "camera", "video", "picture", "document", "file", "filecheck", "files", "folder", "clipboard", "checklist", "contract",
  "signature", "stamp", "law", "gavel", "book", "briefcase", "chart", "piechart", "growth", "target", "calculator",
  "percent", "money", "coins", "wallet", "card", "savings", "receipt", "cart", "rocket", "person", "usercheck",
  "usercircle", "team", "group", "handshake", "support", "idcard", "smile", "thumbsup", "star", "heart", "award", "medal",
  "trophy", "badge", "crown", "diamond", "sparkles", "phone", "phonecall", "email", "mailopen", "at", "send", "message",
  "messagesquare", "chat", "typing", "globe", "bell", "social", "link", "qr", "whatsapp", "messenger", "facebook",
  "instagram", "linkedin", "behance", "hours", "alarmclock", "timer", "hourglass", "calendar", "calendarcheck", "check",
  "checkcircle", "checksquare", "doublecheck", "plus", "pluscircle", "arrow", "arrowup", "arrowcircle", "arrowlong",
  "chevron", "info", "question", "search", "play", "infinity", "car", "bus", "bike", "plane", "ship", "parking",
  "accessible",
] as const;
export const iconName = z.enum(ICON_NAMES);
export type IconName = z.output<typeof iconName>;

const color = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "invalid_color")
  .transform((value) => value.toLowerCase());

/** Where a photo added to a container stands: in a row of its own above or below, at the start or end side, behind everything, or anywhere (`x`, `y`). */
export const IMAGE_PLACES = ["top", "bottom", "start", "end", "background", "free"] as const;
/** At most this many photos in one container. */
export const MAX_BOX_IMAGES = 6;

/**
 * A photo added to a container in the edit page. `size` is its width in percent of the container;
 * `height` in px (else its own proportions); `x` and `y` in percent: where a "free" one stands, and
 * which part of a "background" one shows. The answer adds the address and natural size (icon-photos.ts).
 */
const boxImageInput = z.object({
  id: z.uuid(),
  place: z.enum(IMAGE_PLACES),
  size: z.number().int().min(5).max(100).nullish(),
  height: z.number().int().min(20).max(1600).nullish(),
  align: z.enum(["left", "center", "right"]).nullish(),
  x: z.number().int().min(0).max(100).nullish(),
  y: z.number().int().min(0).max(100).nullish(),
});

/**
 * The look of one text or container, chosen in the edit page or the page form. `size` is a percentage of the text's
 * normal size. Containers (cards, panels, buttons) use the background; texts use the rest;
 * icons use the color, the size and `icon` (another drawing in place of the design's)
 * or `photo` (the admin's own photo; stored as its id, see icon-photos.ts). Containers also take a
 * `width` (percent of their place), a `height` (px, grows with the content), more columns of their
 * grid (`span`) and `images`. A text with a background, width, height or `pad` is a container itself.
 */
export const elementStyleInput = z.strictObject({
  color: color.nullish(),
  background: color.nullish(),
  size: z.number().int().min(50).max(300).nullish(),
  weight: z.enum(["normal", "semibold", "bold"]).nullish(),
  italic: z.boolean().nullish(),
  underline: z.boolean().nullish(),
  align: z.enum(["left", "center", "right"]).nullish(),
  icon: iconName.nullish(),
  // The editors send back the photo as they got it, with its address; only the id counts.
  photo: z.union([z.uuid(), z.object({ id: z.uuid() }).transform((photo) => photo.id)]).nullish(),
  width: z.number().int().min(10).max(100).nullish(),
  height: z.number().int().min(20).max(2000).nullish(),
  span: z.enum(["two", "full"]).nullish(),
  pad: z.number().int().min(0).max(120).nullish(),
  images: z.array(boxImageInput).max(MAX_BOX_IMAGES).nullish(),
});

export type BoxImage = {
  id: string;
  place: (typeof IMAGE_PLACES)[number];
  size?: number;
  height?: number;
  align?: "left" | "center" | "right";
  x?: number;
  y?: number;
};

export type ElementStyle = {
  color?: string;
  background?: string;
  size?: number;
  weight?: "normal" | "semibold" | "bold";
  italic?: true;
  underline?: true;
  align?: "left" | "center" | "right";
  icon?: IconName;
  photo?: string;
  width?: number;
  height?: number;
  span?: "two" | "full";
  pad?: number;
  images?: BoxImage[];
};
export type ElementStyles = Record<string, ElementStyle>;

const boxImage = ({ id, place, ...rest }: z.output<typeof boxImageInput>): BoxImage => ({
  id,
  place,
  ...(Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== null && value !== undefined)) as Omit<BoxImage, "id" | "place">),
});

/** Only what differs from the design; null when nothing does. */
export function elementStyle(s: z.output<typeof elementStyleInput>): ElementStyle | null {
  const out: ElementStyle = {
    ...(s.color ? { color: s.color } : {}),
    ...(s.background ? { background: s.background } : {}),
    ...(s.size && s.size !== 100 ? { size: s.size } : {}),
    ...(s.weight ? { weight: s.weight } : {}),
    ...(s.italic ? { italic: true as const } : {}),
    ...(s.underline ? { underline: true as const } : {}),
    ...(s.align ? { align: s.align } : {}),
    ...(s.icon ? { icon: s.icon } : {}),
    ...(s.photo ? { photo: s.photo } : {}),
    ...(s.width ? { width: s.width } : {}),
    ...(s.height ? { height: s.height } : {}),
    ...(s.span ? { span: s.span } : {}),
    ...(typeof s.pad === "number" ? { pad: s.pad } : {}),
    ...(s.images?.length ? { images: s.images.map(boxImage) } : {}),
  };
  return Object.keys(out).length ? out : null;
}

/** Styles by the element's place in the section or page: "title", "items.2.body", "items.2". */
const elementsInput = z
  .record(z.string().regex(/^[A-Za-z][A-Za-z0-9]*(\.[A-Za-z0-9]+){0,7}$/).max(80), elementStyleInput)
  .refine((map) => Object.keys(map).length <= 300, { message: "too_many" });

/**
 * `{ elements }` when at least one element has a style of its own, else nothing: a page without any
 * is stored, compared (page history) and served exactly as before these styles existed.
 */
function withElements(input: z.output<typeof elementsInput> | null | undefined): { elements?: ElementStyles } {
  const elements: ElementStyles = {};
  for (const [path, style] of Object.entries(input ?? {})) {
    const own = elementStyle(style);
    if (own) elements[path] = own;
  }
  return Object.keys(elements).length ? { elements } : {};
}

export const blockStyleInput = z.strictObject({
  background: color.nullish(),
  textColor: color.nullish(),
  align: z.enum(["left", "center", "right"]).optional(),
  padding: z.enum(["none", "small", "medium", "large"]).optional(),
  width: z.enum(["narrow", "normal", "wide", "full"]).optional(),
  // "night" = the site's black band (About and Services pages), in both site themes.
  surface: z.enum(["default", "night"]).optional(),
  // Hidden sections stay in the editor but are never sent to the website.
  hidden: z.boolean().optional(),
  // A thin rule above or below the section, as between some parts of the built-in pages.
  lines: z.enum(["none", "top", "bottom"]).optional(),
  elements: elementsInput.nullish(),
});

export const pageStyleInput = z.strictObject({
  background: color.nullish(),
  textColor: color.nullish(),
  accent: color.nullish(),
  elements: elementsInput.nullish(),
});

export type BlockStyle = {
  background: string | null;
  textColor: string | null;
  align: "left" | "center" | "right";
  padding: "none" | "small" | "medium" | "large";
  width: "narrow" | "normal" | "wide" | "full";
  surface: "default" | "night";
  hidden: boolean;
  lines: "none" | "top" | "bottom";
  elements?: ElementStyles;
};

export type PageStyle = { background: string | null; textColor: string | null; accent: string | null; elements?: ElementStyles };

/** Fills in the defaults, so the website always gets every setting. */
export function blockStyle(value: unknown): BlockStyle {
  const parsed = blockStyleInput.safeParse(value ?? {});
  const s = parsed.success ? parsed.data : {};
  return {
    background: s.background ?? null,
    textColor: s.textColor ?? null,
    align: s.align ?? "left",
    padding: s.padding ?? "medium",
    width: s.width ?? "normal",
    surface: s.surface ?? "default",
    hidden: s.hidden ?? false,
    lines: s.lines ?? "none",
    ...withElements(s.elements),
  };
}

export function pageStyle(value: unknown): PageStyle {
  const parsed = pageStyleInput.safeParse(value ?? {});
  const s = parsed.success ? parsed.data : {};
  return { background: s.background ?? null, textColor: s.textColor ?? null, accent: s.accent ?? null, ...withElements(s.elements) };
}
