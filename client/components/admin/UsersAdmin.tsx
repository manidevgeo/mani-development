"use client";

import { useState, type FormEvent } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  Crown,
  Link2,
  MailCheck,
  MailWarning,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  UserX,
  X,
} from "lucide-react";
import { LoadError, without } from "@/components/admin/parts";
import { EmptyState, FilterTabs, IconButton, PageHeader, Panel, rowClass, tableClass, theadClass } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Field, Input } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import { useNow } from "@/hooks/useNow";
import { AREAS, LEVELS } from "@/lib/access";
import {
  api,
  ApiError,
  errorMessage,
  fieldErrorsFrom,
  type AccessLevel,
  type AdminInvite,
  type AdminPerson,
  type AdminRole,
  type IssuedInvite,
  type PeopleList,
  type Permissions,
} from "@/lib/api";
import { cx, formatDate, timeAgo } from "@/lib/format";
import { TextWith, useT } from "@/components/admin/i18n";
import { msg, type Translate } from "@/i18n/admin";

/**
 * Admin › Users & roles (Owners only; the API refuses everyone else). Owners make their own roles,
 * choosing for each admin area "no access", "view only" or "can edit", then invite people into a
 * role by email. The invitee opens the link (/admin/accept-invite), chooses a name and password,
 * and lands in the panel with exactly that role. Until email is set up the link is shown here to
 * pass on by hand.
 */

type Tab = "people" | "roles";
type RoleList = { items: AdminRole[] };
type Issued = IssuedInvite & { renewed: boolean };
type RoleEditor = { role: AdminRole | null; thenInvite: boolean };

const allAt = (level: AccessLevel) => Object.fromEntries(AREAS.map((a) => [a.key, level])) as Permissions;

/** Ready-made starting points for a new role; every area can still be changed after. */
const PRESETS: { label: string; permissions: () => Permissions }[] = [
  {
    label: msg("Content editor"),
    permissions: () => ({ ...allAt("edit"), inquiries: "none", redirects: "none", settings: "view" }),
  },
  {
    label: msg("Sales & inquiries"),
    permissions: () => ({ ...allAt("view"), inquiries: "edit", reviews: "edit", redirects: "none", settings: "none", media: "none" }),
  },
  { label: msg("View everything"), permissions: () => allAt("view") },
];

const WORKPLACES = [
  { siteOnly: false, label: msg("In the admin panel"), hint: msg("You choose what they see and change there.") },
  { siteOnly: true, label: msg("Only on the website"), hint: msg("They never see the admin panel. After signing in they get the “Edit page” button and can change everything on the pages.") },
];

export function UsersAdmin() {
  const t = useT();
  const toast = useToast();
  const now = useNow();
  const [tab, setTab] = useState<Tab>("people");
  const people = useApiData<PeopleList>("/api/admin/access/people");
  const roles = useApiData<RoleList>("/api/admin/access/roles");
  const reloadAll = () => {
    people.reload();
    roles.reload();
  };

  const [invite, setInvite] = useState<{ roleId: string | null; email: string } | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [editor, setEditor] = useState<RoleEditor | null>(null);

  const [toRemove, setToRemove] = useState<AdminPerson | null>(null);
  const [toCancel, setToCancel] = useState<AdminInvite | null>(null);
  const [toDeleteRole, setToDeleteRole] = useState<AdminRole | null>(null);
  const [promotion, setPromotion] = useState<{ person: AdminPerson; role: AdminRole } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const roleItems = roles.data?.items ?? [];
  const customRoles = roleItems.filter((r) => !r.isOwner);

  async function changeRole(person: AdminPerson, role: AdminRole) {
    setBusy(`role:${person.id}`);
    try {
      await api(`/api/admin/access/people/${person.id}`, { method: "PATCH", body: { roleId: role.id } });
      toast({ tone: "success", title: t("Role changed"), body: t("{name} is now {name2}. It applies right away.", { name: person.name, name2: role.name }) });
      setPromotion(null);
      reloadAll();
    } catch (err) {
      toast({ tone: "error", title: t("Could not change the role"), body: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  async function removePerson(person: AdminPerson) {
    setBusy("remove");
    try {
      await api(`/api/admin/access/people/${person.id}`, { method: "DELETE" });
      toast({ tone: "success", title: t("Access removed"), body: t("{email} can no longer sign in.", { email: person.email }) });
      setToRemove(null);
      reloadAll();
    } catch (err) {
      toast({ tone: "error", title: t("Could not remove"), body: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  async function renewInvite(inv: AdminInvite) {
    setBusy(`renew:${inv.id}`);
    try {
      const result = await api<IssuedInvite>(`/api/admin/access/invites/${inv.id}/renew`, { method: "POST", body: {} });
      setIssued({ ...result, renewed: true });
      people.reload();
    } catch (err) {
      toast({ tone: "error", title: t("Could not make a new link"), body: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  async function cancelInvite(inv: AdminInvite) {
    setBusy("cancel");
    try {
      await api(`/api/admin/access/invites/${inv.id}`, { method: "DELETE" });
      toast({ tone: "success", title: t("Invitation cancelled"), body: t("The link sent to {email} no longer works.", { email: inv.email }) });
      setToCancel(null);
      reloadAll();
    } catch (err) {
      toast({ tone: "error", title: t("Could not cancel"), body: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  async function deleteRole(role: AdminRole) {
    setBusy("delete-role");
    try {
      await api(`/api/admin/access/roles/${role.id}`, { method: "DELETE" });
      toast({ tone: "success", title: t("Role deleted"), body: role.name });
      setToDeleteRole(null);
      roles.reload();
    } catch (err) {
      toast({ tone: "error", title: t("Could not delete the role"), body: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  const openInvite = (roleId: string | null = null) => setInvite({ roleId, email: "" });

  return (
    <>
      <PageHeader
        title={t("Users & roles")}
        description={t("Create roles that say what each person may do, then invite people into them by email. Only Owners see this page.")}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditor({ role: null, thenInvite: false })}>
              <Plus aria-hidden className="size-4" />{" "}{t("New role")}</Button>
            <Button size="sm" onClick={() => openInvite()}>
              <UserPlus aria-hidden className="size-4" />{" "}{t("Invite someone")}</Button>
          </>
        }
      />

      <div className="mb-5">
        <FilterTabs<Tab>
          label={t("Show")}
          value={tab}
          onChange={setTab}
          options={[
            { value: "people", label: t("People"), count: people.data ? people.data.people.length + people.data.invites.length : undefined },
            { value: "roles", label: t("Roles"), count: roles.data?.items.length },
          ]}
        />
      </div>

      {tab === "people" ? (
        people.error && !people.data ? (
          <LoadError message={people.error.message} onRetry={people.reload} />
        ) : !people.data ? (
          <div className="h-64 animate-pulse rounded-md bg-paper-2/50" aria-busy="true" />
        ) : (
          <div className="space-y-6">
            {people.data.invites.length > 0 && (
              <Panel title={t("Waiting to join ({count})", { count: people.data.invites.length })}>
                <ul className="divide-y divide-line">
                  {people.data.invites.map((inv) => (
                    <li key={inv.id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center">
                      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full border border-dashed border-line-strong text-muted max-sm:hidden">
                        <Link2 className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium break-all">{inv.email}</p>
                        <p className="mt-0.5 text-[0.8rem] text-muted"><TextWith
                            text={inv.invitedBy ? t("Invited as {role} by {invitedBy}") : t("Invited as {role}")}
                            values={{ role: <span className="text-ink-soft">{inv.role.name}</span>, invitedBy: inv.invitedBy }}
                          />
                          {now ? <> · {timeAgo(inv.createdAt, now, t)}</> : null}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 sm:justify-end">
                        {inv.expired ? (
                          <span className="rounded-full bg-warn-soft px-2.5 py-0.5 text-[0.72rem] text-warn">{t("Link expired")}</span>
                        ) : (
                          <span className="text-[0.78rem] whitespace-nowrap text-muted">{t("Link valid until {date}", { date: formatDate(inv.expiresAt, t) })}</span>
                        )}
                        <Button variant="ghost" size="sm" loading={busy === `renew:${inv.id}`} onClick={() => void renewInvite(inv)}>
                          <RefreshCw aria-hidden className={cx("size-3.5", busy === `renew:${inv.id}` && "hidden")} />{" "}{t("New link")}</Button>
                        <IconButton label={t("Cancel the invitation for {email}", { email: inv.email })} icon={X} tone="danger" onClick={() => setToCancel(inv)} />
                      </div>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}

            <Panel title={t("People with access ({count})", { count: people.data.people.length })}>
              <div className="relative overflow-x-auto">
                <table className={tableClass}>
                  <caption className="sr-only">{t("People with access to the admin panel")}</caption>
                  <thead className={theadClass}>
                    <tr>
                      <th scope="col" className="px-5 py-3 text-left font-medium">{t("Person")}</th>
                      <th scope="col" className="px-4 py-3 text-left font-medium max-sm:hidden">{t("Role")}</th>
                      <th scope="col" className="px-4 py-3 text-left font-medium max-md:hidden">{t("Last signed in")}</th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">
                        <span className="sr-only">{t("Actions")}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {people.data.people.map((p) => (
                      <tr key={p.id} className={rowClass}>
                        <td className="px-5 py-3 max-sm:px-3">
                          <div className="flex items-center gap-3">
                            <Avatar name={p.name} owner={p.role.isOwner} />
                            <div className="min-w-0">
                              <p className="font-medium">
                                {p.name}
                                {p.isYou && <span className="ml-2 rounded-full bg-paper-2 px-2 py-0.5 text-[0.7rem] font-normal text-muted">{t("You")}</span>}
                              </p>
                              <p className="text-[0.8rem] break-all text-muted">{p.email}</p>
                              {/* On phones the role sits under the person, so the table fits the screen. */}
                              <div className="mt-2 sm:hidden">
                                <RoleSelect
                                  person={p}
                                  roles={roleItems}
                                  busy={busy === `role:${p.id}`}
                                  onChange={(role) => (role.isOwner ? setPromotion({ person: p, role }) : void changeRole(p, role))}
                                />
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 max-sm:hidden">
                          <RoleSelect
                            person={p}
                            roles={roleItems}
                            busy={busy === `role:${p.id}`}
                            onChange={(role) => (role.isOwner ? setPromotion({ person: p, role }) : void changeRole(p, role))}
                          />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-muted max-md:hidden">{p.lastLoginAt ? (now ? timeAgo(p.lastLoginAt, now, t) : "") : t("Never")}</td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end">
                            <IconButton
                              label={p.isYou ? t("You can't remove your own account") : t("Remove {name}'s access", { name: p.name })}
                              icon={UserX}
                              tone="danger"
                              disabled={p.isYou}
                              onClick={() => setToRemove(p)}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>

            {people.data.people.length === 1 && people.data.invites.length === 0 && (
              <Panel>
                <EmptyState
                  icon={UserPlus}
                  title={t("It's just you so far")}
                  body={t("Invite colleagues by email. Each one joins in the role you choose and sees only what that role allows.")}
                  action={
                    <Button size="sm" onClick={() => openInvite()}>
                      <UserPlus aria-hidden className="size-4" />{" "}{t("Invite someone")}</Button>
                  }
                />
              </Panel>
            )}
          </div>
        )
      ) : roles.error && !roles.data ? (
        <LoadError message={roles.error.message} onRetry={roles.reload} />
      ) : !roles.data ? (
        <div className="h-64 animate-pulse rounded-md bg-paper-2/50" aria-busy="true" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {roleItems.map((role) => (
            <RoleCard
              key={role.id}
              role={role}
              onEdit={() => setEditor({ role, thenInvite: false })}
              onDelete={() => setToDeleteRole(role)}
              onInvite={() => openInvite(role.id)}
            />
          ))}
          <button
            type="button"
            onClick={() => setEditor({ role: null, thenInvite: false })}
            className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-line-strong p-6 text-center text-muted transition-colors hover:border-ink hover:text-ink focus-visible:border-ink"
          >
            <Plus aria-hidden className="size-5" />
            <span className="font-medium">{customRoles.length === 0 ? t("Create your first role") : t("New role")}</span>
            <span className="max-w-xs text-[0.82rem]">{t("e.g. “Content editor” can change projects and pages, but not settings or inquiries.")}</span>
          </button>
        </div>
      )}

      <InviteDialog
        state={invite}
        roles={roleItems}
        onClose={() => setInvite(null)}
        onCreateRole={() => {
          setInvite(null);
          setEditor({ role: null, thenInvite: true });
        }}
        onIssued={(result) => {
          setInvite(null);
          setIssued({ ...result, renewed: false });
          reloadAll();
        }}
      />

      <InviteLinkDialog
        issued={issued}
        onClose={() => setIssued(null)}
        onInviteAnother={() => {
          const roleId = issued?.invite.role.id ?? null;
          setIssued(null);
          openInvite(roleId);
        }}
      />

      {editor && (
        <RoleDialog
          key={editor.role?.id ?? "new"}
          role={editor.role}
          onClose={() => setEditor(null)}
          onSaved={(saved, created) => {
            const thenInvite = editor.thenInvite;
            setEditor(null);
            toast({ tone: "success", title: created ? t("Role created") : t("Role saved"), body: created ? saved.name : t("{name}: changes apply right away.", { name: saved.name }) });
            roles.reload();
            people.reload();
            if (thenInvite) openInvite(saved.id);
          }}
        />
      )}

      <ConfirmDialog
        open={!!promotion}
        onClose={() => setPromotion(null)}
        title={t("Make {value} an Owner?", { value: promotion?.person.name ?? "" })}
        description={t("Owners have full access, including inviting and removing people and changing every role, yours too.")}
        confirmLabel={t("Make Owner")}
        loading={!!promotion && busy === `role:${promotion.person.id}`}
        onConfirm={() => promotion && void changeRole(promotion.person, promotion.role)}
      />
      <ConfirmDialog
        open={!!toRemove}
        onClose={() => setToRemove(null)}
        title={t("Remove {value}'s access?", { value: toRemove?.name ?? "" })}
        description={t("{value} is signed out everywhere and can't sign in again. What they made stays. You can invite them again later.", { value: toRemove?.email ?? "" })}
        confirmLabel={t("Remove access")}
        loading={busy === "remove"}
        onConfirm={() => toRemove && void removePerson(toRemove)}
      />
      <ConfirmDialog
        open={!!toCancel}
        onClose={() => setToCancel(null)}
        title={t("Cancel this invitation?")}
        description={t("The link sent to {value} stops working.", { value: toCancel?.email ?? "" })}
        confirmLabel={t("Cancel invitation")}
        loading={busy === "cancel"}
        onConfirm={() => toCancel && void cancelInvite(toCancel)}
      />
      <ConfirmDialog
        open={!!toDeleteRole}
        onClose={() => setToDeleteRole(null)}
        title={t("Delete the role \"{value}\"?", { value: toDeleteRole?.name ?? "" })}
        description={t("Nobody uses it, so nothing else changes.")}
        confirmLabel={t("Delete role")}
        loading={busy === "delete-role"}
        onConfirm={() => toDeleteRole && void deleteRole(toDeleteRole)}
      />
    </>
  );
}

// ─── People ─────────────────────────────────────────────────────────────────

function Avatar({ name, owner }: { name: string; owner?: boolean }) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => Array.from(w)[0]?.toUpperCase())
      .join("") || "?";
  return (
    <span aria-hidden className="relative grid size-9 shrink-0 place-items-center rounded-full bg-paper-2 text-[0.78rem] font-semibold text-ink-soft">
      {initials}
      {owner && (
        <span className="absolute -right-0.5 -bottom-0.5 grid size-4 place-items-center rounded-full bg-gold text-[var(--brand-black)] ring-2 ring-card">
          <Crown className="size-2.5" />
        </span>
      )}
    </span>
  );
}

function RoleSelect({ person, roles, busy, onChange }: { person: AdminPerson; roles: AdminRole[]; busy: boolean; onChange: (role: AdminRole) => void }) {
  const t = useT();
  const locked = person.isYou;
  // The roles list may still be loading: always offer at least the person's current role.
  const options = roles.length ? roles : [{ ...person.role } as AdminRole];
  return (
    <span className="relative inline-flex">
      <select
        aria-label={t("Role of {name}", { name: person.name })}
        title={locked ? t("Your own role can't be changed. Ask another Owner.") : undefined}
        value={person.role.id}
        disabled={locked || busy || !roles.length}
        onChange={(e) => {
          const next = roles.find((r) => r.id === e.target.value);
          if (next) onChange(next);
        }}
        className="h-9 min-w-40 appearance-none border border-line-strong bg-card pr-9 pl-3 text-[0.85rem] text-ink transition-colors hover:border-ink/40 focus:border-ink focus:ring-1 focus:ring-ink focus:outline-none disabled:cursor-not-allowed disabled:border-line disabled:bg-transparent disabled:text-ink-soft"
      >
        {options.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden className={cx("pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted", locked && "opacity-40")} />
    </span>
  );
}

// ─── Roles ──────────────────────────────────────────────────────────────────

function RoleCard({ role, onEdit, onDelete, onInvite }: { role: AdminRole; onEdit: () => void; onDelete: () => void; onInvite: () => void }) {
  const t = useT();
  const inUse = role.people + role.pendingInvites;
  const edits = AREAS.filter((a) => role.permissions[a.key] === "edit");
  const views = AREAS.filter((a) => role.permissions[a.key] === "view");
  return (
    <article className={cx("flex flex-col rounded-md border bg-card", role.isOwner ? "border-gold/60" : "border-line")}>
      <header className="flex items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-[1rem] font-semibold">
            {role.isOwner && <Crown aria-hidden className="size-4 text-gold" />}
            <span className="truncate">{role.name}</span>
          </h3>
          <p className="mt-1 text-[0.84rem] text-muted">{role.description || t("No description.")}</p>
        </div>
        {!role.isOwner && (
          <div className="-mr-2 flex shrink-0">
            <IconButton label={t("Edit the role {name}", { name: role.name })} icon={Pencil} onClick={onEdit} />
            <IconButton
              label={inUse ? t("{name} is in use: give its people another role first", { name: role.name }) : t("Delete the role {name}", { name: role.name })}
              icon={Trash2}
              tone="danger"
              disabled={inUse > 0}
              onClick={onDelete}
            />
          </div>
        )}
      </header>

      <div className="flex-1 px-5 py-4 text-[0.84rem]">
        {role.isOwner ? (
          <p className="flex items-start gap-2 text-ink-soft">
            <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-gold" />{t("Everything, including people and roles. This role can't be changed or deleted.")}</p>
        ) : role.siteOnly ? (
          <p className="flex items-start gap-2 text-ink-soft">
            <Pencil aria-hidden className="mt-0.5 size-4 shrink-0" />{t("Only the website: they sign in, open a page and press “Edit page”. No admin panel.")}</p>
        ) : edits.length + views.length === 0 ? (
          <p className="text-muted">{t("No access to anything yet. Edit the role to choose what it may do.")}</p>
        ) : (
          <dl className="grid gap-2.5">
            {edits.length > 0 && <AreaChips label={t("Can edit")} areas={edits.map((a) => t(a.label))} strong />}
            {views.length > 0 && <AreaChips label={t("View only")} areas={views.map((a) => t(a.label))} />}
          </dl>
        )}
      </div>

      <footer className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
        <p className="text-[0.8rem] text-muted">
          {t(role.people === 1 ? "{count} person" : "{count} people", { count: role.people })}
          {role.pendingInvites > 0 && <>{" "}{t("· {pendingInvites} invited", { pendingInvites: role.pendingInvites })}</>}
        </p>
        <Button variant="ghost" size="sm" onClick={onInvite}>
          <UserPlus aria-hidden className="size-4" />{" "}{t("Invite")}</Button>
      </footer>
    </article>
  );
}

function AreaChips({ label, areas, strong }: { label: string; areas: string[]; strong?: boolean }) {
  return (
    <div>
      <dt className="mb-1.5 text-[0.72rem] tracking-[0.06em] text-muted uppercase">{label}</dt>
      <dd className="flex flex-wrap gap-1.5">
        {areas.map((a) => (
          <span key={a} className={cx("rounded-full px-2.5 py-0.5 text-[0.76rem]", strong ? "bg-ink text-paper" : "border border-line-strong text-ink-soft")}>
            {a}
          </span>
        ))}
      </dd>
    </div>
  );
}

function RoleDialog({ role, onClose, onSaved }: { role: AdminRole | null; onClose: () => void; onSaved: (role: AdminRole, created: boolean) => void }) {
  const t = useT();
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [permissions, setPermissions] = useState<Permissions>(role?.permissions ?? allAt("none"));
  const [siteOnly, setSiteOnly] = useState(role?.siteOnly ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const counts = { edit: 0, view: 0, none: 0 } as Record<AccessLevel, number>;
  for (const a of AREAS) counts[permissions[a.key]]++;

  async function save(e?: FormEvent) {
    e?.preventDefault();
    const found: Record<string, string> = {};
    const n = name.trim();
    if (n.length < 2) found.name = t("At least 2 characters.");
    else if (n.length > 40) found.name = t("At most 40 characters.");
    if (description.trim().length > 200) found.description = t("At most 200 characters.");
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const body = { name: n, description: description.trim(), permissions, siteOnly };
      const saved = role
        ? await api<AdminRole>(`/api/admin/access/roles/${role.id}`, { method: "PUT", body })
        : await api<AdminRole>("/api/admin/access/roles", { method: "POST", body });
      onSaved(saved, !role);
    } catch (err) {
      if (err instanceof ApiError && err.code === "ROLE_NAME_TAKEN") setErrors({ name: t("Another role already has this name.") });
      else {
        const fields = fieldErrorsFrom(err);
        setErrors(Object.keys(fields).length ? fields : { general: errorMessage(err) });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={role ? t("Edit role: {name}", { name: role.name }) : t("New role")}
      description={
        role && role.people > 0
          ? t(role.people === 1 ? "Changes apply right away to the {count} person in this role." : "Changes apply right away to the {count} people in this role.", { count: role.people })
          : t("Choose what people in this role may do in each part of the admin panel.")
      }
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>{t("Cancel")}</Button>
          <Button size="sm" loading={saving} onClick={() => void save()}>
            {role ? t("Save role") : t("Create role")}
          </Button>
        </>
      }
    >
      <form onSubmit={save} noValidate className="grid gap-5">
        {errors.general && (
          <p role="alert" className="bg-danger-soft px-3.5 py-2.5 text-[0.88rem] text-danger">
            {errors.general}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-[1fr_1.4fr]">
          <Field label={t("Role name")} required error={errors.name}>
            {(a) => <Input {...a} value={name} maxLength={40} placeholder={t("e.g. Content editor")} onChange={(e) => setName(e.target.value)} />}
          </Field>
          <Field label={t("Description")} error={errors.description} hint={t("Optional. Shown when you choose a role for someone.")}>
            {(a) => <Input {...a} value={description} maxLength={200} placeholder={t("What this role is for")} onChange={(e) => setDescription(e.target.value)} />}
          </Field>
        </div>

        <fieldset>
          <legend className="mb-2 text-[0.82rem] font-medium text-ink-soft">{t("Where they work")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {WORKPLACES.map((w) => (
              <label key={w.label} className={cx("flex cursor-pointer items-start gap-3 rounded-md border p-3.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus", siteOnly === w.siteOnly ? "border-ink" : "border-line-strong hover:border-ink/50")}>
                <input type="radio" name="workplace" checked={siteOnly === w.siteOnly} onChange={() => setSiteOnly(w.siteOnly)} className="mt-1 accent-[var(--ink)]" />
                <span>
                  <span className="block text-[0.9rem] font-medium">{t(w.label)}</span>
                  <span className="mt-0.5 block text-[0.78rem] text-muted">{t(w.hint)}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {!siteOnly && <div>
          <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-[0.82rem] font-medium text-ink-soft">{t("What this role may do")}</p>
              <p className="text-[0.78rem] text-muted tabular-nums" aria-live="polite">{t("Can edit {edit} · View only {view} · No access {none}", { edit: counts.edit, view: counts.view, none: counts.none })}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[0.78rem]">
              <span className="text-muted">{t("Start from:")}</span>
              {PRESETS.map((p) => (
                <button key={p.label} type="button" onClick={() => setPermissions(p.permissions())} className="rounded-full border border-line-strong px-2.5 py-1 text-ink-soft hover:border-ink hover:text-ink">
                  {t(p.label)}
                </button>
              ))}
              <button type="button" onClick={() => setPermissions(allAt("none"))} className="rounded-full px-2 py-1 text-muted underline-offset-2 hover:text-ink hover:underline">{t("Clear")}</button>
            </div>
          </div>

          <div className="divide-y divide-line rounded-md border border-line">
            {AREAS.map((a) => (
              <div key={a.key} className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
                <div>
                  <p id={`area-${a.key}`} className="text-[0.9rem] font-medium">
                    {t(a.label)}
                  </p>
                  <p className="text-[0.78rem] text-muted">{t(a.hint)}</p>
                </div>
                <LevelPicker name={`level-${a.key}`} labelledBy={`area-${a.key}`} value={permissions[a.key]} onChange={(level) => setPermissions((p) => ({ ...p, [a.key]: level }))} />
              </div>
            ))}
          </div>
          <p className="mt-2 text-[0.78rem] text-muted">{t("“Can edit” includes adding and deleting. Anyone who can edit content may also pick and upload photos. Only Owners manage people and roles.")}</p>
        </div>}
        {/* Enter in a field saves. */}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

/** Three-way segmented control built on native radios (arrow keys move between them). */
function LevelPicker({ name, labelledBy, value, onChange }: { name: string; labelledBy: string; value: AccessLevel; onChange: (level: AccessLevel) => void }) {
  const t = useT();
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="inline-grid grid-cols-3 rounded-md border border-line-strong p-0.5 text-[0.8rem]">
      {LEVELS.map((l) => {
        const active = value === l.value;
        return (
          <label
            key={l.value}
            className={cx(
              "relative cursor-pointer rounded-[3px] px-3 py-1.5 text-center whitespace-nowrap transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus",
              active ? (l.value === "none" ? "bg-paper-2 font-medium text-ink" : "bg-ink font-medium text-paper") : "text-muted hover:text-ink",
            )}
          >
            <input type="radio" name={name} value={l.value} checked={active} onChange={() => onChange(l.value)} className="sr-only" />
            {t(l.label)}
          </label>
        );
      })}
    </div>
  );
}

// ─── Invitations ────────────────────────────────────────────────────────────

function InviteDialog({
  state,
  roles,
  onClose,
  onCreateRole,
  onIssued,
}: {
  state: { roleId: string | null; email: string } | null;
  roles: AdminRole[];
  onClose: () => void;
  onCreateRole: () => void;
  onIssued: (result: IssuedInvite) => void;
}) {
  const t = useT();
  // Reset the form each time the dialog opens (state is a new object per opening).
  const [opened, setOpened] = useState(state);
  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  if (state !== opened) {
    setOpened(state);
    if (state) {
      setEmail(state.email);
      setRoleId(state.roleId);
      setErrors({});
    }
  }

  // Custom roles first: an Owner is rarely what you mean when inviting someone.
  const ordered = [...roles.filter((r) => !r.isOwner), ...roles.filter((r) => r.isOwner)];
  const chosen = roleId ?? ordered.find((r) => !r.isOwner)?.id ?? null;
  const hasCustom = roles.some((r) => !r.isOwner);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const found: Record<string, string> = {};
    const value = email.trim();
    if (!value) found.email = t("Required.");
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) found.email = t("Enter a valid email address.");
    if (!chosen) found.roleId = t("Choose a role.");
    setErrors(found);
    if (Object.keys(found).length) return;
    setSending(true);
    try {
      onIssued(await api<IssuedInvite>("/api/admin/access/invites", { method: "POST", body: { email: value, roleId: chosen } }));
    } catch (err) {
      if (err instanceof ApiError && err.code === "ALREADY_MEMBER") setErrors({ email: t("This person already has an account. Change their role in the list instead.") });
      else {
        const fields = fieldErrorsFrom(err);
        setErrors(Object.keys(fields).length ? fields : { general: errorMessage(err) });
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog
      open={!!state}
      onClose={onClose}
      title={t("Invite someone")}
      description={t("They get a link to choose their name and password. It works once, for 7 days.")}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={sending}>{t("Cancel")}</Button>
          <Button size="sm" loading={sending} onClick={() => void send()}>
            <UserPlus aria-hidden className={cx("size-4", sending && "hidden")} />{" "}{t("Send invitation")}</Button>
        </>
      }
    >
      <form onSubmit={send} noValidate className="grid gap-5">
        {errors.general && (
          <p role="alert" className="bg-danger-soft px-3.5 py-2.5 text-[0.88rem] text-danger">
            {errors.general}
          </p>
        )}
        <Field label={t("Email address")} required error={errors.email}>
          {(a) => (
            <Input
              {...a}
              type="email"
              autoComplete="off"
              inputMode="email"
              placeholder={t("name@example.com")}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setErrors((x) => without(without(x, "email"), "general"));
              }}
            />
          )}
        </Field>

        <fieldset className="m-0 min-w-0 border-0 p-0">
          <legend className="mb-1.5 text-[0.82rem] font-medium text-ink-soft">{t("Role")}<span aria-hidden className="ml-0.5 text-muted">*</span>
          </legend>
          {!hasCustom && (
            <div className="mb-3 flex flex-col gap-3 rounded-md border border-line bg-paper-2/60 px-4 py-3 text-[0.84rem] sm:flex-row sm:items-center sm:justify-between">
              <p className="text-ink-soft">{t("You haven't made any roles yet, so the only choice is Owner (full access).")}</p>
              <Button variant="outline" size="sm" onClick={onCreateRole}>
                <Plus aria-hidden className="size-4" />{" "}{t("Create a role")}</Button>
            </div>
          )}
          <div className="grid gap-2" role="radiogroup" aria-invalid={errors.roleId ? true : undefined}>
            {ordered.map((r) => {
              const active = chosen === r.id;
              return (
                <label
                  key={r.id}
                  className={cx(
                    "flex cursor-pointer items-start gap-3 rounded-md border px-4 py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus",
                    active ? "border-ink bg-paper/60" : "border-line hover:border-line-strong",
                  )}
                >
                  <input type="radio" name="invite-role" value={r.id} checked={active} onChange={() => setRoleId(r.id)} className="mt-1 accent-ink" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[0.9rem] font-medium">
                      {r.isOwner && <Crown aria-hidden className="size-3.5 text-gold" />}
                      {r.name}
                    </span>
                    <span className="block text-[0.8rem] text-muted">{r.isOwner ? t("Full access, including inviting and removing people.") : r.description || summary(r.permissions, t)}</span>
                  </span>
                </label>
              );
            })}
          </div>
          {errors.roleId && (
            <p role="alert" className="mt-1.5 text-[0.8rem] text-danger">
              {errors.roleId}
            </p>
          )}
          {hasCustom && (
            <button type="button" onClick={onCreateRole} className="mt-2 inline-flex items-center gap-1 text-[0.8rem] text-muted underline-offset-2 hover:text-ink hover:underline">
              <Plus aria-hidden className="size-3.5" />{" "}{t("Need a different role? Create one")}</button>
          )}
        </fieldset>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

const summary = (p: Permissions, t: Translate) => {
  const edits = AREAS.filter((a) => p[a.key] === "edit").length;
  const views = AREAS.filter((a) => p[a.key] === "view").length;
  if (!edits && !views) return t("No access yet.");
  return [edits && t(edits === 1 ? "Edits {count} area" : "Edits {count} areas", { count: edits }), views && t("views {count}", { count: views })].filter(Boolean).join(", ") + ".";
};

function InviteLinkDialog({ issued, onClose, onInviteAnother }: { issued: Issued | null; onClose: () => void; onInviteAnother: () => void }) {
  const t = useT();
  const [copied, setCopied] = useState<string | null>(null);
  const toast = useToast();
  const email = issued?.invite.email ?? "";
  const roleName = issued?.invite.role.name ?? "";

  async function copy() {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.link);
      setCopied(issued.link);
    } catch {
      toast({ tone: "error", title: t("Couldn't copy"), body: t("Select the link and copy it by hand.") });
    }
  }

  return (
    <Dialog
      open={!!issued}
      onClose={onClose}
      title={issued?.emailSent ? t("Invitation sent") : t("Invitation ready")}
      description={issued?.renewed ? t("A new link was made. The previous one no longer works.") : undefined}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onInviteAnother}>
            <UserPlus aria-hidden className="size-4" />{" "}{t("Invite someone else")}</Button>
          <Button size="sm" onClick={onClose}>{t("Done")}</Button>
        </>
      }
    >
      {issued && (
        <div className="grid gap-4">
          {issued.emailSent ? (
            <p className="flex items-start gap-3 rounded-md bg-ok-soft px-4 py-3 text-[0.88rem] text-ok">
              <MailCheck aria-hidden className="mt-0.5 size-4.5 shrink-0" />
              <span>
                <TextWith
                  text={t("We emailed {email} an invitation to join as {role}.")}
                  values={{ email: <strong className="font-medium break-all">{email}</strong>, role: <strong className="font-medium">{roleName}</strong> }}
                />
              </span>
            </p>
          ) : (
            <p className="flex items-start gap-3 rounded-md bg-warn-soft px-4 py-3 text-[0.88rem] text-warn">
              <MailWarning aria-hidden className="mt-0.5 size-4.5 shrink-0" />
              <span>
                <TextWith
                  text={t("Email isn't set up yet, so nothing was sent. Copy the link below and send it to {email} yourself, e.g. by WhatsApp.")}
                  values={{ email: <strong className="font-medium break-all">{email}</strong> }}
                />
              </span>
            </p>
          )}

          <div>
            <label htmlFor="invite-link" className="text-[0.82rem] font-medium text-ink-soft">
              {issued.emailSent ? t("You can also share the link yourself") : t("Invitation link")}
            </label>
            <div className="mt-1.5 flex">
              <input
                id="invite-link"
                readOnly
                value={issued.link}
                onFocus={(e) => e.currentTarget.select()}
                className="h-11 min-w-0 flex-1 border border-r-0 border-line-strong bg-paper/60 px-3 font-mono text-[0.78rem] text-ink-soft focus:border-ink focus:outline-none"
              />
              <Button variant={copied === issued.link ? "outline" : "primary"} onClick={() => void copy()} className="shrink-0">
                {copied === issued.link ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
                {copied === issued.link ? t("Copied") : t("Copy link")}
              </Button>
            </div>
            <p className="mt-2 text-[0.78rem] text-muted">{t("Anyone with this link can join as {roleName}, so send it only to {email}. It works once and expires on {date}. You won't see it again, but you can make a new one from the list.", { roleName, email, date: formatDate(issued.invite.expiresAt, t) })}</p>
          </div>
        </div>
      )}
    </Dialog>
  );
}
