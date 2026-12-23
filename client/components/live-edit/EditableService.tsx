"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLocalizeHref } from "@/i18n/LocaleLink";
import { can } from "@/lib/access";
import type { AdminService } from "@/lib/api";
import { EditPageButton, useSignedInAdmin } from "./EditPageButton";

// The editor is a separate bundle, fetched only when an admin starts editing.
const LiveServiceEditor = dynamic(() => import("./LiveServiceEditor").then((m) => m.LiveServiceEditor), { ssr: false });

/**
 * "Edit page" on a service's own page, for admins who may edit services. The page is made from the
 * service's texts, so it opens the same editor as Admin › Services, over the page.
 */
export function EditableService({ id, slug }: { id: string; slug: string }) {
  const router = useRouter();
  const localize = useLocalizeHref();
  const admin = useSignedInAdmin();
  const [editing, setEditing] = useState(false);

  if (!can(admin?.role, "services", "edit")) return null;

  const close = (saved: AdminService | null) => {
    setEditing(false);
    if (!saved) return;
    // A hidden service has no page any more; a renamed one has a new address.
    if (!saved.visible) router.replace(localize("/services"));
    else if (saved.slug !== slug) router.replace(localize(`/services/${saved.slug}`));
    else router.refresh();
  };

  return (
    <>
      <EditPageButton onClick={() => setEditing(true)} />
      {editing && <LiveServiceEditor id={id} onClose={close} />}
    </>
  );
}
