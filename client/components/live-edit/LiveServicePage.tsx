"use client";

import { useEffect, useState } from "react";
import { ImagePlus, SlidersHorizontal } from "lucide-react";
import { useT } from "@/components/admin/i18n";
import { languageName, useTranslationDrafts } from "@/components/admin/Translations";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { useLocale } from "@/i18n/client";
import { hasLocale, type Locale } from "@/i18n/config";
import { errorsFrom, type AdminService, type SessionRole } from "@/lib/api";
import { CHROME_STYLE } from "@/lib/style";
import { BarButton, EditorBar } from "./EditorBar";
import { LiveServiceEditor } from "./LiveServiceEditor";
import type { Looks } from "./looks";
import { SelectionBar } from "./SelectionBar";
import { siteLabel } from "./site-labels";
import { LANG_NAME } from "./TextEditing";
import { useRefusals } from "./refusals";
import { useSitePhoto } from "./use-site-photo";
import { useKeepOnPage, useSiteStore } from "./use-site-store";

/**
 * A service's own page, edited in place: the page stays as it is and its texts become fields. The
 * photo, address and visibility are in Admin › Services' form, a button away. `onClose` gets the
 * service when that form saved it, and whether anything was saved.
 */
export function LiveServicePage({ id, role, onClose }: { id: string; role: SessionRole; onClose: (saved: boolean, service: AdminService | null) => void }) {
  const t = useT();
  const toast = useToast();
  const drafts = useTranslationDrafts();
  const pageLocale = useLocale();
  const [shownLang, setShownLang] = useState<string>(hasLocale(pageLocale) ? pageLocale : "ka");
  const language = drafts.languages.find((l) => l.code === shownLang);
  const site = useSiteStore({
    role,
    drafts,
    language: { code: shownLang, name: language ? languageName(language, t) : t(LANG_NAME[shownLang as Locale]), added: language?.baseLocale ?? null },
  });
  useKeepOnPage();
  const sayRefused = useRefusals(site);
  const photo = useSitePhoto(site);
  const [spots, setSpots] = useState(true);
  const [settings, setSettings] = useState(false);
  const [savedOnce, setSavedOnce] = useState(false);
  const [service, setService] = useState<AdminService | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const dirty = site.dirty || drafts.dirty;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const showLanguage = async (code: string) => {
    if (drafts.languages.some((l) => l.code === code)) {
      try {
        await drafts.loadAll(site.texts());
      } catch (error) {
        toast({ tone: "error", title: t("Couldn't load the translations"), body: errorsFrom(error).message });
        return;
      }
    }
    setShownLang(code);
  };

  async function save() {
    setSaving(true);
    try {
      await drafts.save(site.texts());
      const refused = await site.save();
      setSavedOnce(true);
      if (!sayRefused(refused)) toast({ tone: "success", title: t("Page saved"), body: t("The changes are live.") });
    } catch (error) {
      toast({ tone: "error", title: t("Could not save"), body: errorsFrom(error).message });
    } finally {
      setSaving(false);
    }
  }

  const looks: Looks = {
    get: (_scope, path) => site.styleOf(path),
    set: (_scope, path, patch) => site.setStyle(path, patch),
    can: () => site.canStyle,
    photo: (_scope, path) => photo.choose(path),
    name: (_scope, path) => siteLabel(path, t),
  };

  return (
    <>
      <EditorBar
        languages={drafts.languages}
        shownLang={shownLang}
        onLanguage={(code) => void showLanguage(code)}
        dirty={dirty}
        saving={saving}
        adminHref={role.siteOnly ? undefined : "/admin/services"}
        onSave={() => void save()}
        onClose={() => (dirty ? setConfirmCancel(true) : onClose(savedOnce, service))}
      >
        <BarButton icon={SlidersHorizontal} onClick={() => setSettings(true)} disabled={dirty} title={dirty ? t("Save your changes first") : undefined}>
          {t("Photo and settings")}
        </BarButton>
        <BarButton icon={ImagePlus} onClick={() => setSpots((s) => !s)} pressed={spots}>{t("Places for photos")}</BarButton>
      </EditorBar>
      <SelectionBar looks={looks} spots={spots} />
      <div style={CHROME_STYLE} data-ed-chrome="">
        {photo.picker}
        {settings && (
          <LiveServiceEditor
            id={id}
            onClose={(saved) => {
              setSettings(false);
              if (!saved) return;
              setService(saved);
              setSavedOnce(true);
              void site.load();
            }}
          />
        )}
        <ConfirmDialog
          open={confirmCancel}
          onClose={() => setConfirmCancel(false)}
          title={t("Discard your changes?")}
          description={t("Everything you changed since opening the editor will be lost.")}
          confirmLabel={t("Discard changes")}
          onConfirm={() => {
            setConfirmCancel(false);
            onClose(savedOnce, service);
          }}
        />
      </div>
    </>
  );
}
