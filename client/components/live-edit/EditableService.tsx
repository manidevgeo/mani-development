"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLocalizeHref } from "@/i18n/LocaleLink";
import { can } from "@/lib/access";
import type { AdminService } from "@/lib/api";
import { EditPageButton, useSignedInAdmin } from "./EditPageButton";

// The editor is a separate bundle, fetched only when an admin starts editing.
const LiveServicePage = dynamic(() => import("./LiveServicePage").then((m) => m.LiveServicePage), { ssr: false });

/** "Edit page" on a service's own page, for admins who may edit services: its texts are then edited in place. */
export function EditableService({ id, slug }: { id: string; slug: string }) {
  const router = useRouter();
  const localize = useLocalizeHref();
  const admin = useSignedInAdmin();
  const [editing, setEditing] = useState(false);

  if (!admin || !can(admin.role, "services", "edit")) return null;

  const close = (saved: boolean, service: AdminService | null) => {
    setEditing(false);
    // A hidden service has no page any more; a renamed one has a new address.
    if (service && !service.visible) router.replace(localize("/services"));
    else if (service && service.slug !== slug) router.replace(localize(`/services/${service.slug}`));
    else if (saved) router.refresh();
  };

  return editing ? <LiveServicePage id={id} role={admin.role} onClose={close} /> : <EditPageButton admin={admin} onClick={() => setEditing(true)} />;
}
