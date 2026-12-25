"use client";

import { useEffect, useState } from "react";
import { LogOut, Pencil } from "lucide-react";
import { useT } from "@/components/admin/i18n";
import { signOut } from "@/hooks/useAdminSession";
import { hasAdminHint, setAdminHint } from "@/lib/admin-hint";
import { API_URL, type SessionUser } from "@/lib/api";
import { CHROME_STYLE } from "@/lib/style";

/** The admin signed in to this browser, on a public page; null for visitors and while unknown. */
export function useSignedInAdmin(): SessionUser | null {
  const [user, setUser] = useState<SessionUser | null>(null);
  useEffect(() => {
    // Only browsers where an admin has signed in ask (lib/admin-hint.ts); visitors send nothing.
    if (!hasAdminHint()) return;
    const ctrl = new AbortController();
    // Browser only, with the session cookie. An ended session answers 401 and clears the hint.
    fetch(`${API_URL}/api/auth/session`, { credentials: "include", signal: ctrl.signal })
      .then(async (res) => {
        if (res.ok) setUser(((await res.json()) as { user: SessionUser }).user);
        else if (res.status === 401) setAdminHint(false);
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, []);
  return user;
}

/** The floating "Edit page" button a signed-in admin sees on the website. */
export function EditPageButton({ admin, onClick }: { admin: SessionUser; onClick: () => void }) {
  const t = useT();
  return (
    // Bottom left on phones, where the floating call and chat buttons take the bottom right.
    <div style={CHROME_STYLE} className="fixed bottom-4 left-4 z-[60] flex items-center gap-2 sm:right-4 sm:left-auto">
      <button
        type="button"
        onClick={onClick}
        className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[0.9rem] font-medium text-paper shadow-card hover:bg-accent focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        <Pencil aria-hidden className="size-4" /> {t("Edit page")}
      </button>
      {/* The only way out for people who have no admin panel. */}
      {admin.role.siteOnly && (
        <button
          type="button"
          onClick={() => void signOut()}
          aria-label={t("Sign out")}
          title={t("Sign out")}
          className="grid size-11 place-items-center rounded-full border border-line-strong bg-card text-ink shadow-card hover:border-ink focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none"
        >
          <LogOut aria-hidden className="size-4" />
        </button>
      )}
    </div>
  );
}
