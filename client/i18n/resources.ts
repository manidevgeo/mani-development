import enAbout from "./locales/en/about.json";
import enCommon from "./locales/en/common.json";
import enCompany from "./locales/en/company.json";
import enContact from "./locales/en/contact.json";
import enErrors from "./locales/en/errors.json";
import enHome from "./locales/en/home.json";
import enMeta from "./locales/en/meta.json";
import enProjects from "./locales/en/projects.json";
import enServices from "./locales/en/services.json";
import kaAbout from "./locales/ka/about.json";
import kaCommon from "./locales/ka/common.json";
import kaCompany from "./locales/ka/company.json";
import kaContact from "./locales/ka/contact.json";
import kaErrors from "./locales/ka/errors.json";
import kaHome from "./locales/ka/home.json";
import kaMeta from "./locales/ka/meta.json";
import kaProjects from "./locales/ka/projects.json";
import kaServices from "./locales/ka/services.json";
import ruAbout from "./locales/ru/about.json";
import ruCommon from "./locales/ru/common.json";
import ruCompany from "./locales/ru/company.json";
import ruContact from "./locales/ru/contact.json";
import ruErrors from "./locales/ru/errors.json";
import ruHome from "./locales/ru/home.json";
import ruMeta from "./locales/ru/meta.json";
import ruProjects from "./locales/ru/projects.json";
import ruServices from "./locales/ru/services.json";
import type { Locale } from "./config";

/** English is the source language: its shape defines every key the UI may use. */
const en = {
  common: enCommon,
  company: enCompany,
  home: enHome,
  projects: enProjects,
  services: enServices,
  about: enAbout,
  contact: enContact,
  errors: enErrors,
  meta: enMeta,
};

export type UIResources = typeof en;
export type Namespace = keyof UIResources;
export const NAMESPACES = Object.keys(en) as Namespace[];
export const DEFAULT_NS = "common" satisfies Namespace;

/** Typed against English, so a key missing from a Georgian file fails `tsc`. */
const ka: UIResources = {
  common: kaCommon,
  company: kaCompany,
  home: kaHome,
  projects: kaProjects,
  services: kaServices,
  about: kaAbout,
  contact: kaContact,
  errors: kaErrors,
  meta: kaMeta,
};


/** Typed against English too, so a key missing from a Russian file fails `tsc`. */
const ru: UIResources = {
  common: ruCommon,
  company: ruCompany,
  home: ruHome,
  projects: ruProjects,
  services: ruServices,
  about: ruAbout,
  contact: ruContact,
  errors: ruErrors,
  meta: ruMeta,
};

export const UI_RESOURCES: Record<Locale, UIResources> = { en, ka, ru };

/**
 * The interface texts of a language the admin added: its base language's texts with the admin's
 * overrides ("namespace:key.path" → text, Admin › Languages) laid over them. Keys that don't exist
 * in the base are ignored, so an override can never add or reshape a key.
 */
export function withOverrides(base: UIResources, overrides: Record<string, string>): UIResources {
  const copy = structuredClone(base) as unknown as Record<string, unknown>;
  for (const [id, text] of Object.entries(overrides)) {
    const colon = id.indexOf(":");
    if (colon < 1 || typeof text !== "string" || !text.trim()) continue;
    const path = [id.slice(0, colon), ...id.slice(colon + 1).split(".")];
    let node: unknown = copy;
    for (const part of path.slice(0, -1)) {
      node = node && typeof node === "object" && Object.hasOwn(node, part) ? (node as Record<string, unknown>)[part] : undefined;
    }
    const last = path[path.length - 1];
    if (node && typeof node === "object" && Object.hasOwn(node, last) && typeof (node as Record<string, unknown>)[last] === "string") {
      (node as Record<string, unknown>)[last] = text;
    }
  }
  return copy as unknown as UIResources;
}

/**
 * Gives every counted text the plural forms `locale` uses that its base language lacks, copied from
 * its "_other" form: Hebrew asks for "_two" (2 projects), Arabic for "_zero", "_few" and "_many", and
 * i18next shows the bare key when the form it looks for is missing. Returns a copy.
 */
export function withPluralForms(base: UIResources, locale: string): UIResources {
  let categories: string[];
  try {
    categories = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
  } catch {
    return base;
  }
  const copy = structuredClone(base) as unknown as Record<string, unknown>;
  const fill = (node: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(node)) {
      if (value && typeof value === "object") fill(value as Record<string, unknown>);
      else if (typeof value === "string" && key.endsWith("_other")) {
        const stem = key.slice(0, -"other".length);
        for (const c of categories) if (!Object.hasOwn(node, stem + c)) node[stem + c] = value;
      }
    }
  };
  fill(copy);
  return copy as unknown as UIResources;
}

/** Every interface text as "namespace:key.path" → text (arrays by index), the shape the admin edits. */
export function flattenResources(resources: UIResources): Record<string, string> {
  const out: Record<string, string> = {};
  const go = (value: unknown, path: string) => {
    if (typeof value === "string") out[path] = value;
    else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) go(v, path.includes(":") ? `${path}.${k}` : `${path}:${k}`);
  };
  for (const [ns, value] of Object.entries(resources)) go(value, ns);
  return out;
}
