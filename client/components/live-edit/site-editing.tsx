"use client";

// The website's own texts as editable fields: what <SiteText> becomes while the editor is open.
import { useSyncExternalStore } from "react";
import { useT } from "@/components/admin/i18n";
import { styledText, type SiteEditing, type SiteTextProps } from "@/components/site-edit/SiteEdit";
import { cx } from "@/lib/format";
import type { SiteStore } from "@/lib/site-store";
import { addedPath } from "@/lib/box-images";
import { siteBoxKind } from "@/lib/box-kinds";
import { textStyle } from "@/lib/style";
import { siteLabel } from "./site-labels";
import { EditableText } from "./TextEditing";

/** The values a text's {{placeholders}} stand for, filled in to read and put back to save. */
const fill = (text: string, vars?: Record<string, string>) => Object.entries(vars ?? {}).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, v), text);
const unfill = (text: string, vars?: Record<string, string>) => Object.entries(vars ?? {}).reduce((s, [k, v]) => (v ? s.replace(v, () => `{{${k}}}`) : s), text);

export function makeSiteEditing(store: SiteStore): SiteEditing {
  function SiteField({ k, vars, multiline, block, children }: SiteTextProps) {
    const t = useT();
    useSyncExternalStore(store.subscribe, store.getVersion, store.getVersion);
    const look = store.styleOf(k);
    const field = store.read(k);
    // Still loading, or this admin's role can't change it.
    if (!field?.editable) return styledText(look, children, block);
    const { code, name } = store.language;
    return (
      <EditableText
        value={fill(field.value, vars)}
        placeholder={fill(field.fallback, vars) || siteLabel(k, t)}
        onChange={(v) => store.write(k, unfill(v, vars))}
        label={`${siteLabel(k, t)} (${name})`}
        multiline={multiline}
        maxLength={field.maxLength}
        className={cx("select-text", block && "block")}
        lang={code}
        resetKey={`${k}-${code}`}
        style={textStyle(look)}
        scope="site"
        path={k}
      />
    );
  }
  return {
    subscribe: store.subscribe,
    getVersion: store.getVersion,
    styleOf: store.styleOf,
    boxAttributes: (key) => ({ "data-ed-scope": "site", "data-ed-box": key, "data-ed-kind": siteBoxKind(key) ?? "" }),
    addedAttributes: (key, index) => ({ "data-ed-scope": "site", "data-ed-added": addedPath(key, index) }),
    iconAttributes: (key, name) => ({ "data-ed-scope": "site", "data-ed-icon": key, "data-ed-shown": name }),
    imageAttributes: (key): Record<string, string> => (store.canImage(key) ? { "data-ed-scope": "site", "data-ed-image": key } : {}),
    imageOf: store.image,
    orderOf: store.orderOf,
    Text: SiteField,
  };
}
