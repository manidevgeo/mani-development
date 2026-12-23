"use client";

import { useState } from "react";
import { useT } from "@/components/admin/i18n";
import { LoadError } from "@/components/admin/parts";
import { ServiceEditor } from "@/components/admin/ServicesAdmin";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import type { AdminService } from "@/lib/api";

/** Admin › Services' editor for one service, on its page. `onClose` gets the last saved service, or null. */
export function LiveServiceEditor({ id, onClose }: { id: string; onClose: (saved: AdminService | null) => void }) {
  const t = useT();
  const toast = useToast();
  const { data, error, reload } = useApiData<{ items: AdminService[] }>("/api/admin/services");
  const [saved, setSaved] = useState<AdminService | null>(null);
  const item = data?.items.find((s) => s.id === id);

  if (!item) {
    return (
      <Dialog open onClose={() => onClose(null)} title={t("Edit service")} size="xl">
        {error || data ? (
          <LoadError message={error?.message ?? t("Could not open the editor")} onRetry={reload} />
        ) : (
          <div className="h-64 animate-pulse bg-paper-2/50" role="status" aria-label={t("Opening the editor…")} />
        )}
      </Dialog>
    );
  }
  return (
    <ServiceEditor
      item={saved ?? item}
      onClose={() => onClose(saved)}
      onSaved={(service) => {
        setSaved(service);
        toast({ tone: "success", title: t("Service saved"), body: service.titleKa });
      }}
    />
  );
}
