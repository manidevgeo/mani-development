// Which photo a visitor points at. Photos often lie under something: a slide under its shade and
// caption, a section's background under its texts, a service card's photo under the card's link.

/** Small pictures that are signs, not photos: icons, the logo. They carry data-no-zoom. */
export const isPhoto = (img: HTMLImageElement) => !img.closest("[data-no-zoom], dialog") && !!img.getAttribute("src");

const CONTROLS = "button, input, select, textarea, label, summary, video, iframe, [role=button]:not(img), dialog, [contenteditable=true]";

const holds = (r: DOMRect, x: number, y: number) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;

/** Whether a line of the element's own text is at the point: a click there is for the text. */
function hasTextAt(el: Element, x: number, y: number): boolean {
  for (const node of el.childNodes) {
    if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    if ([...range.getClientRects()].some((r) => holds(r, x, y))) return true;
  }
  return false;
}

/** Whether what lies under the element can't be seen: it has a color or blurs. Shades are gradients, which don't count. */
function covers(style: CSSStyleDeclaration): boolean {
  if (style.backdropFilter && style.backdropFilter !== "none") return true;
  return !/^(transparent|rgba\(.*, 0\)|.*\/ 0\))$/.test(style.backgroundColor);
}

export function photoAt(target: Element, x: number, y: number): HTMLImageElement | null {
  if (target.closest(CONTROLS)) return null;
  const link = target.closest("a[href]");
  /** A link gives way to a photo inside its card, never to one in the background: it has to stay a link. */
  const allowed = (img: HTMLImageElement) => {
    if (!link) return true;
    if (img.closest(".-z-10")) return false;
    // A stretched link (a card's) reaches further than its own box.
    return link.contains(img) || !holds(link.getBoundingClientRect(), x, y);
  };
  // Photos set freely over a container let clicks through, so the stack below doesn't have them.
  for (const img of target.closest("[data-box~=img]")?.querySelectorAll<HTMLImageElement>(".box-free img") ?? []) {
    if (holds(img.getBoundingClientRect(), x, y) && isPhoto(img) && allowed(img)) return img;
  }
  for (const el of document.elementsFromPoint(x, y)) {
    const style = getComputedStyle(el);
    // The opening's other photos, waiting unseen.
    if (style.opacity === "0") continue;
    if (el instanceof HTMLImageElement) return isPhoto(el) && allowed(el) ? el : null;
    if (covers(style) || hasTextAt(el, x, y)) return null;
  }
  return null;
}
