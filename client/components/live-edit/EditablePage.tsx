"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { CHROME_STYLE } from "@/lib/style";
import { LiveSlotsProvider, useLiveSlots, type LiveSlots } from "@/components/site-edit/SiteEdit";
import { useT } from "@/components/admin/i18n";
import { EditPageButton, useSignedInAdmin } from "./EditPageButton";

// The editor (Tiptap, drag and drop, pickers) is a separate bundle, fetched only when an admin
// starts editing. Visitors without a session never download it.
const LiveEditor = dynamic(() => import("./LiveEditor").then((m) => m.LiveEditor), {
  ssr: false,
  loading: () => <EditorLoading />,
});

function EditorLoading() {
  const t = useT();
  return <div style={CHROME_STYLE} role="status" className="fixed bottom-4 left-4 z-[60] sm:right-4 sm:left-auto rounded-full bg-card px-4 py-2 text-[0.85rem] shadow-card">{t("Loading editor…")}</div>;
}

/**
 * Wraps an admin-built page. For a signed-in admin it adds an "Edit page" button that switches the
 * page into in-place editing; everyone else just sees the page.
 */
export function EditablePage({ pageId, children }: { pageId: string; children: ReactNode }) {
  const router = useRouter();
  const admin = useSignedInAdmin();
  const live = useLiveSlots();
  /** While editing: what the website drew for the page's live sections. */
  const [editing, setEditing] = useState<LiveSlots | null>(null);
  const [, startTransition] = useTransition();

  if (editing && admin) {
    return (
      <LiveEditor
        pageId={pageId}
        role={admin.role}
        slots={editing}
        onClose={(saved) =>
          // After a save, fetch the page again from the server and swap it in together,
          // so the saved result shows without a full reload.
          startTransition(() => {
            if (saved) router.refresh();
            setEditing(null);
          })
        }
      />
    );
  }

  return (
    <>
      <LiveSlotsProvider slots={live}>{children}</LiveSlotsProvider>
      {admin && <EditPageButton admin={admin} onClick={() => setEditing(new Map(live.current))} />}
    </>
  );
}
