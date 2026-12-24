import { lang } from "next/root-params";
import { cache } from "react";
import type { i18n as I18n, TFunction } from "i18next";
import { getAddedLanguage, getSiteLook } from "@/lib/public-api";
import { DEFAULT_LOCALE, hasLocale, type Locale, type SiteLocale } from "./config";
import { createFormatters } from "./format";
import { createI18n } from "./instance";
import { UI_RESOURCES, withOverrides, withPluralForms, type Namespace, type UIResources } from "./resources";

/**
 * Server Component helpers. The locale comes from the `[lang]` root segment via `next/root-params`,
 * so no component needs `lang` passed down as a prop.
 */
const instances = new Map<string, I18n>();

/** One instance per language and version of its texts (an added language's texts change in the admin). */
function instanceFor(locale: SiteLocale, version: string, resources: UIResources) {
  const id = `${locale}@${version}`;
  let instance = instances.get(id);
  if (!instance) {
    for (const key of instances.keys()) if (key.startsWith(`${locale}@`)) instances.delete(key);
    instance = createI18n(locale, resources);
    instances.set(id, instance);
  }
  return instance;
}

/** A built-in language's texts with the ones the admin reworded; `version` changes with them. */
async function ownTexts(locale: Locale): Promise<{ resources: UIResources; version: string }> {
  const { texts } = await getSiteLook(locale);
  if (!Object.keys(texts).length) return { resources: UI_RESOURCES[locale], version: "" };
  return { resources: withOverrides(UI_RESOURCES[locale], texts), version: JSON.stringify(texts) };
}

/**
 * The interface texts of any language: the translation files for a built-in one, with the admin's rewordings; for an added one,
 * its base language's with the admin's texts over them. `null`: no such switched-on language.
 */
export const getUIResources = cache(async (locale: string): Promise<{ resources: UIResources; version: string; base: Locale } | null> => {
  if (hasLocale(locale)) {
    const own = await ownTexts(locale);
    return { resources: own.resources, version: own.version, base: locale };
  }
  const added = await getAddedLanguage(locale);
  if (!added) return null;
  const own = await ownTexts(added.baseLocale);
  const resources = withPluralForms(withOverrides(own.resources, added.uiStrings), locale);
  return { resources, version: `${added.updatedAt}${own.version}`, base: added.baseLocale };
});

export const getLocale = cache(async (): Promise<SiteLocale> => {
  const value = await lang();
  if (hasLocale(value)) return value;
  // An added language; the proxy only routes to known ones, this guards direct internal requests.
  return (await getUIResources(value)) ? value : DEFAULT_LOCALE;
});

export async function getT<N extends Namespace = "common">(ns?: N) {
  const locale = await getLocale();
  const ui = (await getUIResources(locale)) ?? { resources: UI_RESOURCES[DEFAULT_LOCALE], version: "", base: DEFAULT_LOCALE };
  const i18n = instanceFor(locale, ui.version, ui.resources);
  const t = i18n.getFixedT(locale, ns ?? "common") as TFunction<N>;
  return { t, i18n, locale };
}

export async function getFormatters() {
  const { t } = await getT("common");
  return createFormatters(t);
}
