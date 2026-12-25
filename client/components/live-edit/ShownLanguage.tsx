"use client";

import { useMemo, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { SiteSettingsProvider, useSiteSettings } from "@/components/layout/SiteSettings";
import type { Locale } from "@/i18n/config";
import { createI18n } from "@/i18n/instance";
import { UI_RESOURCES, withOverrides, withPluralForms } from "@/i18n/resources";
import type { MapPlace } from "@/lib/map-places";
import type { SiteStore } from "@/lib/site-store";

/**
 * The page in the language being edited, which need not be the one it was opened in: what the
 * sections write by themselves (a contact card's usual title, the office's address and hours, the
 * map) follows the language chosen in the editor's bar, as visitors of that language see it.
 */
export function ShownLanguage({ site, children }: { site: SiteStore; children: ReactNode }) {
  const { code, added } = site.language;
  const { reworded, own } = site.wordingIn();
  const i18n = useMemo(() => {
    const base = withOverrides(UI_RESOURCES[added ?? (code as Locale)], reworded);
    return createI18n(code, added ? withPluralForms(withOverrides(base, own), code) : base);
  }, [code, added, reworded, own]);

  const opened = useSiteSettings();
  // A detail this admin may not read stays as the page was opened.
  const detail = (key: "address" | "hours" | "phone" | "email") => {
    const field = site.read(`settings.${key}`);
    return field ? field.value.trim() || field.fallback : opened[key];
  };
  const [address, hours, phone, email] = [detail("address"), detail("hours"), detail("phone"), detail("email")];
  // As edited: the locations added, removed and renamed since the page was opened.
  const edited = site.locations();
  const places = edited && JSON.stringify(edited.map((l) => {
    const text = (part: string) => {
      const field = site.read(`location.${String(l.id)}.${part}`);
      return field?.value.trim() || field?.fallback || "";
    };
    return { id: l.id, name: text("name"), address: text("address"), mapUrl: l.mapUrl, latitude: l.latitude, longitude: l.longitude };
  }));
  const settings = useMemo(
    () => ({ ...opened, address, hours, phone, email, ...(places ? { locations: JSON.parse(places) as MapPlace[] } : {}) }),
    [opened, address, hours, phone, email, places],
  );

  return (
    <I18nextProvider i18n={i18n}>
      <SiteSettingsProvider settings={settings}>{children}</SiteSettingsProvider>
    </I18nextProvider>
  );
}
