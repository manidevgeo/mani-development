"use client";

import { createContext, useContext, type ReactNode } from "react";
import { Eye, Lock } from "lucide-react";
import { useAdminSession } from "@/hooks/useAdminSession";
import { can as roleCan } from "@/lib/access";
import type { AccessArea, AccessLevel } from "@/lib/api";
import { cx } from "@/lib/format";
import { useT } from "@/components/admin/i18n";

/**
 * Role restrictions in the admin panel (lib/access.ts). The API enforces them; this only shapes the
 * screens: areas without access are left out of the menu and show a notice, and in a view-only area
 * every control that would change something is switched off (`ReadOnlyFieldset`, and the shared
 * PageHeader, IconButton, drag handles and Dialog read `useReadOnly`).
 */
const ReadOnlyContext = createContext(false);

export function ReadOnlyScope({
  readOnly,
  children,
}: {
  readOnly: boolean;
  children: ReactNode;
}) {
  return (
    <ReadOnlyContext.Provider value={readOnly}>
      {children}
    </ReadOnlyContext.Provider>
  );
}

/** True inside an area the signed-in role may only view. */
export const useReadOnly = () => useContext(ReadOnlyContext);

/** Whether the signed-in role reaches `level` in `area` (false while the session is loading). */
export function useCan(
  area: AccessArea,
  level: Exclude<AccessLevel, "none"> = "view",
) {
  const session = useAdminSession();
  return roleCan(session?.role, area, level);
}

/**
 * Switches off every form control inside it (inputs, selects, buttons) in a view-only area. A
 * fieldset does it natively, so nothing inside needs to know.
 */
export function ReadOnlyFieldset({
  children,
  className,
  disabled,
}: {
  children: ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  const readOnly = useReadOnly();
  return (
    <fieldset
      disabled={readOnly || disabled}
      className={cx("m-0 min-w-0 border-0 p-0", className)}
    >
      {children}
    </fieldset>
  );
}

/** Shown above a view-only area. */
export function ReadOnlyBanner({ area, role }: { area: string; role: string }) {
  const t = useT();
  return (
    <p
      role="status"
      className="mb-6 flex items-start gap-3 rounded-md border border-line bg-paper-2 px-4 py-3 text-[0.88rem] text-ink-soft"
    >
      <Eye aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
      <span>
        <strong className="font-medium text-ink">{t("View only.")}</strong>{" "}{t("Your role ({role}) can look at {area} but not change anything here.", { role, area })}</span>
    </p>
  );
}

/** Shown instead of an area the role has no access to. */
export function NoAccess({ area, role }: { area: string; role: string }) {
  const t = useT();
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-24 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-paper-2">
        <Lock aria-hidden className="size-5 text-muted" />
      </span>
      <h1 className="mt-5 text-[1.25rem] font-semibold">{t("No access to {area}", { area })}</h1>
      <p className="mt-2 text-[0.92rem] text-muted">{t("Your role ({role}) doesn't include this part of the admin panel. If you need it, ask an Owner to change your role.", { role })}</p>
    </div>
  );
}
