// How much room a container on the page has, for the photo recommendations (lib/box-images.ts).
import type { Room } from "@/lib/box-images";

/** What counts as content: pictures and controls. Texts are measured by their own lines. */
const SOLID = "img, svg, button, iframe, video, input, hr, [data-ed-frame]";

export function measureRoom(el: HTMLElement): Room {
  const box = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  const top = box.top + parseFloat(style.paddingTop) + parseFloat(style.borderTopWidth);
  // The space under the content is the container's own, or its last part's where that has it instead.
  const last = [...el.children].filter((c) => !c.closest("[data-ed-added]") && !c.querySelector("[data-ed-added]")).at(-1);
  const pad = (parseFloat(style.paddingBottom) || (last ? parseFloat(getComputedStyle(last).paddingBottom) : 0)) + parseFloat(style.borderBottomWidth);
  const bottom = box.bottom - pad;

  const parts: { top: number; bottom: number }[] = [];
  const add = (r: DOMRect) => r.height > 0 && r.width > 0 && r.bottom > top && r.top < bottom && parts.push({ top: r.top, bottom: r.bottom });
  // What is behind the content, or the editor's own, takes no room.
  const aside = (at: Element) => !!at.closest("[data-ed-chrome]") || !!at.closest('[data-ed-added]')?.matches(".-z-10") || (at.matches("svg") && at.clientHeight > box.height * 0.9);
  for (const solid of el.querySelectorAll(SOLID)) if (!aside(solid)) add(solid.getBoundingClientRect());
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent?.trim() || !n.parentElement || aside(n.parentElement)) continue;
    range.selectNodeContents(n);
    add(range.getBoundingClientRect());
  }
  // A text still empty shows its placeholder.
  for (const field of el.querySelectorAll("[data-ed-text]:empty")) add(field.getBoundingClientRect());

  parts.sort((a, b) => a.top - b.top);
  let end = top;
  let gap = { top: 0, height: 0 };
  for (const part of parts) {
    if (end > top && part.top - end > gap.height) gap = { top: end - box.top, height: part.top - end };
    end = Math.max(end, part.bottom);
  }
  return { width: Math.round(box.width), height: Math.round(box.height), free: Math.max(0, Math.round(bottom - end)), pad: Math.round(pad), ...(gap.height > 0 ? { gap: { top: Math.round(gap.top), height: Math.round(gap.height) } } : {}) };
}

/** A section's own spacing isn't room for a photo: only one made taller by the admin has some. */
export const roomOf = (el: HTMLElement, sized: boolean): Room => {
  const room = measureRoom(el);
  const band = el.dataset.edKind === "band" || el.dataset.edKind === "opening";
  return band && !sized ? { width: room.width, height: room.height, free: 0 } : room;
};
