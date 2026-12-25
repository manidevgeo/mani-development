"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useIsEditing } from "@/components/site-edit/SiteEdit";
import { useSiteSettings } from "@/components/layout/SiteSettings";
import { Img } from "@/components/ui/Img";
import { useIsRtl, useTranslation } from "@/i18n/client";
import { PHOTO_PARAM, nameOfFile, namePhotos, originalSrc, photoHref, type NamedPhoto, type Photo } from "@/lib/photo-link";
import { isPhoto, photoAt } from "./photo-at";

type Viewer = {
  /** Photos that aren't all in the page at once (a gallery's, the slider's). Returns what takes them away. */
  register: (photos: Photo[]) => () => void;
  /** Opens a photo; with `set`, the visitor can step through the others. */
  open: (src: string, set?: Photo[]) => void;
};
const ViewerContext = createContext<Viewer>({ register: () => () => {}, open: () => {} });
export const usePhotoViewer = () => useContext(ViewerContext);

/** Tells the viewer about photos the page doesn't show all at once, so their addresses work too. */
export function usePhotos(photos: Photo[]) {
  const { register } = usePhotoViewer();
  const key = JSON.stringify(photos);
  useEffect(() => register(JSON.parse(key) as Photo[]), [register, key]);
}

const text = (el: Element | null | undefined) => el?.textContent?.trim().replace(/\s+/g, " ") ?? "";

/** What a photo is called: its description (Media in the admin panel), else its file, its caption or the heading it stands with. */
function photoOf(img: HTMLImageElement): Photo {
  const src = originalSrc(img.getAttribute("src")!);
  const near = () => {
    for (let el = img.parentElement; el && el.id !== "main"; el = el.parentElement) {
      const found = text(el.querySelector("figcaption")) || text(el.querySelector("h1, h2, h3"));
      if (found) return found;
    }
    return text(document.querySelector("h1"));
  };
  return { src, label: img.alt.trim() || nameOfFile(src) || near() };
}

/**
 * Every photo of the website opens over the whole screen when it is clicked, whichever section it is
 * in and whoever added it: clicks are watched for the page as a whole, so a new photo needs nothing.
 * Icons and the logo aren't photos (data-no-zoom). The open photo is in the address
 * (?photo=villa-in-vake), so it can be shared, and Back closes it; the page's canonical address
 * stays without it. Off while an admin edits the page, where a click chooses the photo.
 */
export function PhotoViewerProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation("projects");
  const company = useSiteSettings().companyName;
  const editing = useIsEditing();
  const ahead: 1 | -1 = useIsRtl() ? -1 : 1;
  const [shown, setShown] = useState<{ photo: NamedPhoto; set: NamedPhoto[] } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const sets = useRef(new Set<Photo[]>());
  /** Whether closing goes back to the page's own entry in the history, or there is none (a shared link). */
  const pushed = useRef(false);

  const all = useCallback(() => {
    const drawn = [...(root.current?.querySelectorAll("img") ?? [])].filter(isPhoto).map(photoOf);
    return namePhotos([...[...sets.current].flat(), ...drawn]);
  }, []);

  /** A gallery's photos, when the photo is one of them. */
  const setOf = useCallback((src: string, named: NamedPhoto[], set?: Photo[]) => (set ? named.filter((p) => set.some((s) => s.src === p.src)) : named.filter((p) => p.src === src)), []);

  const open = useCallback(
    (src: string, set?: Photo[]) => {
      const named = all();
      const photo = named.find((p) => p.src === src);
      if (!photo) return;
      window.history.pushState(null, "", photoHref(window.location.href, photo.name));
      pushed.current = true;
      setShown({ photo, set: setOf(src, named, set) });
    },
    [all, setOf],
  );
  const register = useCallback((photos: Photo[]) => {
    sets.current.add(photos);
    return () => void sets.current.delete(photos);
  }, []);
  const viewer = useMemo(() => ({ register, open }), [register, open]);

  const close = () => {
    if (pushed.current) return window.history.back();
    window.history.replaceState(null, "", photoHref(window.location.href, null));
    setShown(null);
  };
  const step = (by: number) => {
    if (!shown || shown.set.length < 2) return;
    const at = shown.set.findIndex((p) => p.src === shown.photo.src);
    const photo = shown.set[(at + by + shown.set.length) % shown.set.length]!;
    window.history.replaceState(null, "", photoHref(window.location.href, photo.name));
    setShown({ ...shown, photo });
  };

  // The address decides: a shared link opens its photo as soon as the page has it, Back closes it.
  useEffect(() => {
    if (editing) return;
    const follow = () => {
      const name = new URLSearchParams(window.location.search).get(PHOTO_PARAM);
      if (!name) {
        pushed.current = false;
        setShown(null);
        return;
      }
      const named = all();
      const photo = named.find((p) => p.name === name);
      if (photo) setShown((now) => (now?.photo.src === photo.src ? now : { photo, set: setOf(photo.src, named, [...sets.current].find((s) => s.some((p) => p.src === photo.src))) }));
    };

    /** Photos can be reached with the keyboard too, unless they are inside a link or button already. */
    const reachable = () => {
      for (const img of root.current?.querySelectorAll("img") ?? []) {
        if (!isPhoto(img) || img.closest("a, button, [aria-hidden=true]")) continue;
        const label = t("gallery.openPhoto", { name: photoOf(img).label });
        if (img.getAttribute("aria-label") === label) continue;
        img.tabIndex = 0;
        img.setAttribute("role", "button");
        img.setAttribute("aria-label", label);
      }
    };

    // Marks on a photo React hasn't taken over yet would differ from what it expects: not before the page is loaded and quiet.
    let quiet = false;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const loaded = () => {
      settle = setTimeout(() => {
        quiet = true;
        reachable();
      }, 1000);
    };
    if (document.readyState === "complete") loaded();
    else window.addEventListener("load", loaded, { once: true });

    let wait: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      clearTimeout(wait);
      wait = setTimeout(() => {
        if (quiet) reachable();
        if (new URLSearchParams(window.location.search).has(PHOTO_PARAM)) follow();
      }, 150);
    };
    const watch = new MutationObserver(look);
    watch.observe(root.current!, { childList: true, subtree: true });
    look();
    window.addEventListener("popstate", follow);
    const page = root.current!;
    return () => {
      clearTimeout(wait);
      clearTimeout(settle);
      window.removeEventListener("load", loaded);
      watch.disconnect();
      window.removeEventListener("popstate", follow);
      for (const img of page.querySelectorAll("img[role=button]")) for (const name of ["tabindex", "role", "aria-label"]) img.removeAttribute(name);
    };
  }, [all, editing, setOf, t]);

  useEffect(() => {
    if (editing) return;
    const page = root.current!;
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !(e.target instanceof Element)) return;
      if (window.getSelection()?.toString()) return;
      const img = photoAt(e.target, e.clientX, e.clientY);
      if (!img) return;
      // Before the link the photo may be in.
      e.preventDefault();
      e.stopPropagation();
      open(photoOf(img).src);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "Enter" && e.key !== " ") || !(e.target instanceof HTMLImageElement) || !isPhoto(e.target)) return;
      e.preventDefault();
      open(photoOf(e.target).src);
    };
    // The cursor says it too, also where the photo lies under something else.
    let marked: Element | null = null;
    let frame = 0;
    const mark = (el: Element | null) => {
      if (el === marked) return;
      marked?.removeAttribute("data-over-photo");
      el?.setAttribute("data-over-photo", "");
      marked = el;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => mark(e.target instanceof Element && photoAt(e.target, e.clientX, e.clientY) ? e.target : null));
    };
    page.addEventListener("click", onClick, true);
    page.addEventListener("keydown", onKey);
    page.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      page.removeEventListener("click", onClick, true);
      page.removeEventListener("keydown", onKey);
      page.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(frame);
      mark(null);
    };
  }, [editing, open]);

  const label = shown?.photo.label;
  useEffect(() => {
    const d = dialog.current;
    if (!d || label === undefined) return;
    const [title, overflow] = [document.title, document.documentElement.style.overflow];
    // The browser gives the focus back to the photo when the dialog closes.
    if (!d.open) d.showModal();
    if (label) document.title = `${label} — ${company}`;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.title = title;
      document.documentElement.style.overflow = overflow;
    };
  }, [label, company]);
  const isOpen = shown !== null;
  useEffect(() => {
    const d = dialog.current;
    if (isOpen) return () => d?.close();
  }, [isOpen]);

  const many = (shown?.set.length ?? 0) > 1;
  const round = "grid size-12 place-items-center rounded-full bg-black/60 text-white transition-colors hover:bg-gold hover:text-[#1c1a16]";
  return (
    <ViewerContext.Provider value={viewer}>
      <div ref={root} className="contents">
        {children}
      </div>
      <dialog
        ref={dialog}
        aria-label={label || t("gallery.viewer")}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") step(ahead);
          if (e.key === "ArrowLeft") step(-ahead);
        }}
        className="photo-viewer m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-black/95 p-0 text-white"
      >
        {shown && (
          <>
            {/* The photo stands in the middle with room around it; a click anywhere closes. */}
            <div className="absolute inset-0 cursor-zoom-out" onClick={close}>
              <div className="absolute inset-x-4 inset-y-20 sm:inset-x-[12%] sm:inset-y-[12%]">
              <Img key={shown.photo.src} src={shown.photo.src} alt={shown.photo.label} sizes="(min-width: 640px) 76vw, 100vw" quality={80} noTone preload imgClassName="object-contain!" />
              </div>
            </div>
            <button type="button" autoFocus onClick={close} className={`${round} absolute end-4 top-[max(1rem,env(safe-area-inset-top))]`} aria-label={t("gallery.closePhoto")}>
              <X aria-hidden className="size-5" />
            </button>
            {many && (
              <>
                <button type="button" onClick={() => step(-1)} className={`${round} absolute start-4 top-1/2 -translate-y-1/2`} aria-label={t("gallery.previous")}>
                  <ChevronLeft aria-hidden className="size-6 rtl:-scale-x-100" />
                </button>
                <button type="button" onClick={() => step(1)} className={`${round} absolute end-4 top-1/2 -translate-y-1/2`} aria-label={t("gallery.next")}>
                  <ChevronRight aria-hidden className="size-6 rtl:-scale-x-100" />
                </button>
              </>
            )}
            {label && (
              <p className="pointer-events-none absolute inset-x-0 bottom-0 line-clamp-2 px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center text-[0.95rem]">{label}</p>
            )}
          </>
        )}
      </dialog>
    </ViewerContext.Provider>
  );
}
