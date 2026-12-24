// The icons the admin can choose from on the edit page and for a contact card. The drawings are in
// components/ui/LibraryIcon.tsx; a name saved here must stay, as pages keep it. Pure, for `npm test`.

/** Marks an English text for the admin's translations (shown with t(…), see i18n/admin/index.ts). */
const msg = (text: string) => text;

export const ICONS = [
  { name: "buildings", label: msg("Buildings") },
  { name: "building", label: msg("Building") },
  { name: "office", label: msg("Office building") },
  { name: "house", label: msg("House") },
  { name: "crane", label: msg("Crane") },
  { name: "digger", label: msg("Digger") },
  { name: "helmet", label: msg("Helmet") },
  { name: "hammer", label: msg("Hammer") },
  { name: "wrench", label: msg("Wrench") },
  { name: "bricks", label: msg("Bricks") },
  { name: "layers", label: msg("Layers") },
  { name: "drafting", label: msg("Drafting") },
  { name: "ruler", label: msg("Ruler") },
  { name: "document", label: msg("Document") },
  { name: "paint", label: msg("Paint roller") },
  { name: "sofa", label: msg("Sofa") },
  { name: "door", label: msg("Door") },
  { name: "fence", label: msg("Fence") },
  { name: "key", label: msg("Key") },
  { name: "drop", label: msg("Water drop") },
  { name: "pipes", label: msg("Pipes") },
  { name: "gear", label: msg("Gear") },
  { name: "plug", label: msg("Plug") },
  { name: "bulb", label: msg("Light bulb") },
  { name: "flame", label: msg("Flame") },
  { name: "sun", label: msg("Sun") },
  { name: "tree", label: msg("Tree") },
  { name: "leaf", label: msg("Leaf") },
  { name: "truck", label: msg("Truck") },
  { name: "shield", label: msg("Shield") },
  { name: "lock", label: msg("Lock") },
  { name: "camera", label: msg("Camera") },
  { name: "chart", label: msg("Chart") },
  { name: "money", label: msg("Money") },
  { name: "handshake", label: msg("Handshake") },
  { name: "team", label: msg("People") },
  { name: "person", label: msg("Person") },
  { name: "award", label: msg("Award") },
  { name: "star", label: msg("Star") },
  { name: "heart", label: msg("Heart") },
  { name: "check", label: msg("Check mark") },
  { name: "plus", label: msg("Plus") },
  { name: "arrow", label: msg("Arrow") },
  { name: "pen", label: msg("Pen") },
  { name: "phone", label: msg("Phone") },
  { name: "email", label: msg("Email") },
  { name: "message", label: msg("Message") },
  { name: "address", label: msg("Map pin") },
  { name: "globe", label: msg("Globe") },
  { name: "hours", label: msg("Clock") },
  { name: "calendar", label: msg("Calendar") },
  { name: "social", label: msg("Share") },
  { name: "info", label: msg("Info") },
  { name: "whatsapp", label: "WhatsApp" },
  { name: "messenger", label: "Messenger" },
  { name: "facebook", label: "Facebook" },
  { name: "instagram", label: "Instagram" },
  { name: "linkedin", label: "LinkedIn" },
  { name: "behance", label: "Behance" },
] as const;

export type IconName = (typeof ICONS)[number]["name"];

const NAMES: ReadonlySet<string> = new Set(ICONS.map((i) => i.name));
/** Whether the library has it: a page may keep one this version of the website doesn't know. */
export const isIconName = (name: unknown): name is IconName => typeof name === "string" && NAMES.has(name);
