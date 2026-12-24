"use client";

import { useT } from "@/components/admin/i18n";
import { useToast } from "@/components/ui/Toast";
import { errorsFrom } from "@/lib/api";
import { GoneError, type SaveProblem } from "@/lib/site-store";
import type { EditorSiteStore } from "./use-site-store";

/** Says what the server refused, item by item; true when there was any. */
export function useRefusals(site: EditorSiteStore) {
  const t = useT();
  const toast = useToast();
  return (refused: SaveProblem[]) => {
    for (const { key, error } of refused) {
      const { fields, message } = errorsFrom(error);
      const body = error instanceof GoneError ? t("It was deleted in the admin panel meanwhile.") : (Object.values(fields)[0] ?? message);
      toast({ tone: "error", title: t("Could not save: {what}", { what: site.nameOf(key, t) }), body });
    }
    return refused.length > 0;
  };
}
