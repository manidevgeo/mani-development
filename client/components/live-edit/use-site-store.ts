"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useSiteEditing } from "@/components/site-edit/SiteEdit";
import { UI_RESOURCES, flattenResources } from "@/i18n/resources";
import type { Translate } from "@/i18n/admin";
import { can } from "@/lib/access";
import { api, type SessionRole } from "@/lib/api";
import { SiteStore, type ShownLanguage } from "@/lib/site-store";
import type { TranslationDrafts } from "@/lib/translation-drafts";
import { makeSiteEditing } from "./site-editing";
import { siteLabel } from "./site-labels";
import { CHROME, markedAt } from "./SelectionBar";

export type EditorSiteStore = SiteStore & { nameOf: (key: string, t: Translate) => string };

/** The website's own texts and looks while the editor is open; they turn into fields on the page. */
export function useSiteStore({ role, drafts, language }: { role: SessionRole; drafts: TranslationDrafts; language: ShownLanguage }): EditorSiteStore {
  const [{ store, editing }] = useState(() => {
    const wording = { ka: flattenResources(UI_RESOURCES.ka), en: flattenResources(UI_RESOURCES.en), ru: flattenResources(UI_RESOURCES.ru) };
    const made = Object.assign(new SiteStore({ request: api, can: (area, level) => can(role, area, level), drafts, wording, language }), {
      // What a refused save was about: "service.<id>" → that service's name.
      nameOf(this: SiteStore, key: string, t: Translate) {
        if (key === "look") return t("Website texts and colors");
        if (key === "settings") return t("Settings");
        if (key === "service" || key === "team") return t("Order of the cards");
        if (key.startsWith("language.")) return t("Website texts");
        const first = { service: "title", team: "name", slide: "heading", testimonial: "author", nav: "label" }[key.split(".")[0]!] ?? "title";
        const field = this.read(`${key}.${first}`);
        return field?.value || field?.fallback || siteLabel(`${key}.${first}`, t);
      },
    });
    return { store: made, editing: makeSiteEditing(made) };
  });
  useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion);
  useEffect(() => void store.load(), [store]);
  const { code, name, added } = language;
  useEffect(() => store.show({ code, name, added }), [store, code, name, added]);
  useSiteEditing(editing);
  return store;
}

/**
 * While editing, a click on the page chooses something; it never leads away from it (the changes would
 * be lost) and never presses the button whose label is being written.
 */
export function useKeepOnPage() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target?.closest || target.closest(CHROME)) return;
      const chosen = target.closest("[data-ed-text],[data-ed-icon]");
      if (!target.closest("a[href]") && !chosen?.closest("button, summary")) return;
      e.preventDefault();
      e.stopPropagation();
    };
    // A text inside a link or a button doesn't take the caret by itself everywhere, nor one that lies
    // under a card's link.
    const onUp = (e: PointerEvent) => {
      if ((e.target as Element | null)?.closest?.(CHROME)) return;
      const text = markedAt(e);
      if (!(text instanceof HTMLElement) || !text.hasAttribute("data-ed-text") || document.activeElement === text) return;
      if (text.contains(e.target as Node) && !text.closest("a, button, summary")) return;
      text.focus();
      const at = document.caretRangeFromPoint?.(e.clientX, e.clientY);
      if (at && text.contains(at.startContainer)) window.getSelection()?.collapse(at.startContainer, at.startOffset);
    };
    // Selecting words inside a link would otherwise drag the link.
    const onDrag = (e: DragEvent) => {
      const el = e.target instanceof Element ? e.target : (e.target as Node | null)?.parentElement;
      if (el?.closest("a") && !el.closest(CHROME)) e.preventDefault();
    };
    window.addEventListener("click", onClick, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("dragstart", onDrag, true);
    return () => {
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("dragstart", onDrag, true);
    };
  }, []);
}
