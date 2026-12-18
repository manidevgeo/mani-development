"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { Building2, Info, Lock, Mail, PauseCircle, PlayCircle, Plus, Send, ShieldAlert, Trash2, TriangleAlert } from "lucide-react";
import { useReadOnly } from "@/components/admin/access";
import { LoadError } from "@/components/admin/parts";
import { IconButton, PageHeader, Panel } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import { api, errorMessage, type AdminEmailRouting, type EmailEvent, type EmailRecipient, type RoutingService } from "@/lib/api";
import { cx } from "@/lib/format";
import { TextWith, useAdminLocale, useT } from "@/components/admin/i18n";
import { msg, type Translate } from "@/i18n/admin";

/**
 * Admin › Email notifications: which emails the company inbox (Admin › Settings) and each extra
 * address receive. Website emails carry the whole message; account alerts only say what happened,
 * never with the reset or invitation link (server modules/notifications/email-routing.ts).
 * Changes are made on a draft and go live with Save (PUT /api/admin/email-notifications).
 */

type EventInfo = { id: EmailEvent; label: string; hint: string; security: boolean };
const EVENTS: EventInfo[] = [
  { id: "call_request", label: msg("Call requests"), hint: msg("Name, phone, service and the answers from the request form."), security: false },
  { id: "review_submitted", label: msg("New reviews"), hint: msg("A visitor's review, waiting for your approval."), security: false },
  { id: "password_reset", label: msg("Password reset requests"), hint: msg("Someone asked to reset an admin password."), security: true },
  { id: "password_changed", label: msg("Password changes"), hint: msg("An admin password was changed or reset."), security: true },
  { id: "admin_invite", label: msg("Admin invitations"), hint: msg("Someone was invited to the admin panel."), security: true },
];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Draft = Pick<AdminEmailRouting, "companyEvents" | "companyServices" | "recipients">;

const CODE_TEXT: Record<string, string> = {
  duplicate_email: msg("this address is on the list twice"),
  invalid_format: msg("isn't a valid email address"),
  too_big: msg("too long, or too many addresses"),
};
function describeSaveError(error: unknown, draft: Draft, t: Translate): string {
  const details = (error as { fieldErrors?: Record<string, { code: string }[]> }).fieldErrors ?? {};
  const lines = Object.entries(details).map(([path, issues]) => {
    const [, index] = path.split(".");
    const who = index !== undefined ? draft.recipients[Number(index)]?.email : undefined;
    const what = issues.map((i) => t(CODE_TEXT[i.code] ?? i.code.replace(/_/g, " "))).join(", ");
    return who ? `${who}: ${what}` : what;
  });
  return [errorMessage(error), ...lines].join(" · ");
}

const summary = (events: EmailEvent[], t: Translate) =>
  events.length === 0 ? t("Nothing yet") : events.length === EVENTS.length ? t("Every email") : t("{count} of {total} emails", { count: events.length, total: EVENTS.length });

export function EmailNotificationsAdmin() {
  const t = useT();
  const { data, error, reload, update } = useApiData<AdminEmailRouting>("/api/admin/email-notifications");
  const readOnly = useReadOnly();
  const toast = useToast();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toRemove, setToRemove] = useState<string | null>(null);
  const [testing, setTesting] = useState<string | null>(null);

  // Older APIs send no services: every address then gets every call request.
  const saved: Draft | null = data
    ? { companyEvents: data.companyEvents, companyServices: data.companyServices ?? [], recipients: data.recipients.map((r) => ({ ...r, services: r.services ?? [] })) }
    : null;
  const services = data?.services ?? [];
  const current = draft ?? saved;
  const dirty = !!draft && !!saved && JSON.stringify(draft) !== JSON.stringify(saved);
  const canSecurity = !!data?.canEditSecurity;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = (next: Partial<Draft>) => {
    if (!current) return;
    setDraft({ ...current, ...next });
    setSaveError(null);
  };
  const changeRecipient = (email: string, changes: Partial<EmailRecipient>) =>
    current && change({ recipients: current.recipients.map((r) => (r.email === email ? { ...r, ...changes } : r)) });

  async function save() {
    if (!current) return;
    setSaving(true);
    setSaveError(null);
    try {
      const result = await api<AdminEmailRouting>("/api/admin/email-notifications", { method: "PUT", body: current });
      update(() => result);
      setDraft(null);
      toast({ tone: "success", title: t("Email notifications saved"), body: t("New emails go to the addresses as chosen, from now on.") });
    } catch (e) {
      setSaveError(describeSaveError(e, current, t));
    } finally {
      setSaving(false);
    }
  }

  async function sendTest(email: string) {
    setTesting(email);
    try {
      await api("/api/admin/email-notifications/test", { method: "POST", body: { email } });
      toast({ tone: "success", title: t("Test email on its way"), body: t("Check {email} in a minute, including the spam folder.", { email }) });
    } catch (e) {
      toast({ tone: "error", title: t("The test email wasn't sent"), body: errorMessage(e) });
    } finally {
      setTesting(null);
    }
  }

  const savedEmails = new Set([...(saved?.recipients.map((r) => r.email) ?? []), data?.companyEmail?.toLowerCase() ?? ""]);
  // A call request is never lost: with nobody chosen, the company inbox gets it anyway.
  const nobodyGetsCalls = !!current && !current.companyEvents.includes("call_request") && !current.recipients.some((r) => !r.paused && r.events.includes("call_request"));

  return (
    <>
      <PageHeader
        title={t("Email notifications")}
        description={t("Choose who is emailed when a visitor asks for a call or leaves a review, and who is alerted about admin passwords and invitations.")}
        actions={
          <Button size="sm" onClick={() => void save()} loading={saving} disabled={!dirty}>{t("Save changes")}</Button>
        }
      />

      {error ? (
        <Panel>
          <LoadError message={error.message} onRetry={reload} />
        </Panel>
      ) : !current || !data ? (
        <div className="h-96 animate-pulse rounded-md bg-paper-2/50" aria-busy="true" />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
          <div className="grid min-w-0 gap-6">
            {nobodyGetsCalls && (
              <p role="status" className="flex items-start gap-2.5 rounded-md border border-warn/30 bg-warn-soft px-4 py-3 text-[0.86rem] text-ink">
                <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warn" />
                <span>{t("Nobody is chosen for call requests, so they will still go to the company inbox{address}. A request is never lost.", { address: data.companyEmail ? ` (${data.companyEmail})` : "" })}</span>
              </p>
            )}

            <RecipientCard
              icon={Building2}
              title={t("Company inbox")}
              email={data.companyEmail ?? t("No email set")}
              subtitle={
                <TextWith
                  text={t("The contact email in {settings}.")}
                  values={{ settings: <Link href="/admin/settings" className="underline underline-offset-2 hover:text-ink">{t("Admin › Settings")}</Link> }}
                />
              }
              events={current.companyEvents}
              services={services}
              chosenServices={current.companyServices}
              onServices={(companyServices) => change({ companyServices })}
              paused={false}
              canSecurity={canSecurity}
              readOnly={readOnly}
              onEvents={(companyEvents) => change({ companyEvents })}
              onTest={data.companyEmail ? () => void sendTest(data.companyEmail!) : undefined}
              testing={testing === data.companyEmail}
            />

            <Panel title={t("More addresses ({count}/{maxRecipients})", { count: current.recipients.length, maxRecipients: data.maxRecipients })} bodyClassName="grid gap-4 p-4 sm:p-5">
              {current.recipients.length === 0 ? (
                <p className="border border-dashed border-line-strong px-4 py-5 text-center text-[0.86rem] text-muted">{t("No other addresses yet. Add a colleague, a sales inbox or your own email below.")}</p>
              ) : (
                <ul className="grid gap-4" aria-label={t("Addresses")}>
                  {current.recipients.map((r) => (
                    <li key={r.email}>
                      <RecipientCard
                        icon={Mail}
                        title={r.label || r.email}
                        email={r.label ? r.email : ""}
                        label={r.label}
                        onLabel={(label) => changeRecipient(r.email, { label })}
                        events={r.events}
                        services={services}
                        chosenServices={r.services}
                        onServices={(chosen) => changeRecipient(r.email, { services: chosen })}
                        paused={r.paused}
                        canSecurity={canSecurity}
                        readOnly={readOnly}
                        onEvents={(events) => changeRecipient(r.email, { events })}
                        onPause={() => changeRecipient(r.email, { paused: !r.paused })}
                        onRemove={() => setToRemove(r.email)}
                        onTest={savedEmails.has(r.email) ? () => void sendTest(r.email) : undefined}
                        testing={testing === r.email}
                      />
                    </li>
                  ))}
                </ul>
              )}
              {!readOnly && current.recipients.length < data.maxRecipients && (
                <AddRecipient
                  taken={[...current.recipients.map((r) => r.email), data.companyEmail?.toLowerCase() ?? ""]}
                  onAdd={(recipient) => change({ recipients: [...current.recipients, recipient] })}
                />
              )}
            </Panel>
          </div>

          <aside className="grid gap-4 xl:sticky xl:top-24">
            <Panel title={t("How it works")} bodyClassName="grid gap-3 p-5 text-[0.84rem] leading-relaxed text-ink-soft">
              <p>{t("Tick the emails each address should get. Untick everything, or pause an address, to stop its emails without removing it.")}</p>
              <p>{t("Call requests can be split by service: choose “Only some services” under an address, and it gets only the requests about those services. A request that no address is chosen for still goes to the company inbox.")}</p>
              <p>
                <TextWith
                  text={t("Contact-page messages and new requests also wait in {inquiries}, with the bell, whoever is emailed.")}
                  values={{ inquiries: <Link href="/admin/inquiries" className="underline underline-offset-2 hover:text-ink">{t("Inquiries")}</Link> }}
                />
              </p>
              <p className="flex items-start gap-2">
                <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
                <span>
                  <span className="font-medium text-ink">{t("Account alerts never carry a link.")}</span>{" "}{t("A reset or invitation link goes only to the account's own address; the others are told what happened, to whom and when. A copy of the link would let anyone reading that inbox take over the account.")}</span>
              </p>
              {!canSecurity && (
                <p className="flex items-start gap-2">
                  <Lock aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
                  <span>{t("Only an Owner can choose who gets account alerts.")}</span>
                </p>
              )}
            </Panel>
          </aside>
        </div>
      )}

      {dirty && !readOnly && (
        <div className="sticky bottom-4 z-20 mt-6 flex flex-col gap-3 rounded-md border border-line bg-card px-4 py-3 shadow-lg sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 text-[0.88rem]">
            <p className="font-medium">{t("You have unsaved changes")}</p>
            {saveError ? (
              <p role="alert" className="mt-0.5 text-[0.82rem] text-danger">
                {saveError}
              </p>
            ) : (
              <p className="mt-0.5 text-[0.82rem] text-muted">{t("Emails keep going where they did until you save.")}</p>
            )}
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDraft(null);
                setSaveError(null);
              }}
            >{t("Discard")}</Button>
            <Button size="sm" loading={saving} onClick={() => void save()}>{t("Save changes")}</Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={toRemove !== null}
        onClose={() => setToRemove(null)}
        title={t("Remove {value}?", { value: toRemove ?? "" })}
        description={t("It gets no more emails once you save. You can add it again at any time.")}
        confirmLabel={t("Remove address")}
        onConfirm={() => {
          if (current && toRemove) change({ recipients: current.recipients.filter((r) => r.email !== toRemove) });
          setToRemove(null);
        }}
      />
    </>
  );
}

function RecipientCard({
  icon: Icon,
  title,
  email,
  subtitle,
  label,
  onLabel,
  events,
  services,
  chosenServices,
  onServices,
  paused,
  canSecurity,
  readOnly,
  onEvents,
  onPause,
  onRemove,
  onTest,
  testing,
}: {
  icon: typeof Mail;
  title: string;
  email: string;
  subtitle?: ReactNode;
  label?: string;
  onLabel?: (label: string) => void;
  events: EmailEvent[];
  /** Every service, and the ones this address's call requests are limited to (empty = all). */
  services: RoutingService[];
  chosenServices: string[];
  onServices: (services: string[]) => void;
  paused: boolean;
  canSecurity: boolean;
  readOnly: boolean;
  onEvents: (events: EmailEvent[]) => void;
  onPause?: () => void;
  onRemove?: () => void;
  onTest?: () => void;
  testing: boolean;
}) {
  const t = useT();
  const id = useId();
  const toggle = (event: EmailEvent, on: boolean) => onEvents(EVENTS.map((e) => e.id).filter((e) => (e === event ? on : events.includes(e))));
  const groups = [
    { title: t("Website"), items: EVENTS.filter((e) => !e.security) },
    { title: t("Admin account alerts"), items: EVENTS.filter((e) => e.security) },
  ];

  return (
    <section aria-labelledby={`${id}-title`} className={cx("rounded-md border bg-card", paused ? "border-dashed border-line-strong" : "border-line")}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-3">
        <span className={cx("grid size-9 shrink-0 place-items-center border border-line bg-paper-2/60", paused && "opacity-50")}>
          <Icon aria-hidden className="size-4 text-ink-soft" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-title`} className={cx("truncate text-[0.95rem] font-medium", paused && "text-muted")}>
            {title}
          </h2>
          <p className="truncate text-[0.8rem] text-muted">
            {email && <span className="break-all">{email}</span>}
            {email && subtitle ? " · " : ""}
            {subtitle}
          </p>
        </div>
        <span className={cx("rounded-full px-2.5 py-0.5 text-[0.72rem]", paused ? "bg-warn-soft text-warn" : "bg-paper-2 text-muted")}>{paused ? t("Paused") : summary(events, t)}</span>
        <div className="flex items-center">
          {onTest && (
            <Button size="sm" variant="ghost" onClick={onTest} loading={testing} disabled={readOnly}>
              <Send aria-hidden className="size-3.5" />{" "}{t("Test")}</Button>
          )}
          {onPause && <IconButton label={paused ? t("Resume {title}", { title }) : t("Pause {title}", { title })} icon={paused ? PlayCircle : PauseCircle} onClick={onPause} />}
          {onRemove && <IconButton label={t("Remove {title}", { title })} icon={Trash2} tone="danger" onClick={onRemove} />}
        </div>
      </header>

      <div className="grid gap-5 px-4 py-4 sm:grid-cols-2">
        {onLabel && (
          <label className="grid gap-1.5 sm:col-span-2">
            <span className="text-[0.78rem] font-medium text-ink-soft">{t("Name for this address (optional)")}</span>
            <Input value={label ?? ""} maxLength={60} placeholder={t("e.g. Sales team")} readOnly={readOnly} onChange={(e) => onLabel(e.target.value)} className="h-9 max-w-sm text-[0.88rem]" />
          </label>
        )}
        {groups.map((group) => {
          const locked = group.items[0]!.security && !canSecurity;
          return (
            <fieldset key={group.title} disabled={readOnly || locked} className="min-w-0">
              <legend className="mb-2 flex items-center gap-1.5 text-[0.72rem] font-medium tracking-[0.06em] text-muted uppercase">
                {group.title}
                {locked && <Lock aria-label={t("Only an Owner can change these")} className="size-3" />}
              </legend>
              <ul className="grid gap-2.5">
                {group.items.map((e) => (
                  <li key={e.id}>
                    <label className={cx("flex items-start gap-2.5", readOnly || locked ? "cursor-default" : "cursor-pointer")}>
                      <input
                        type="checkbox"
                        checked={events.includes(e.id)}
                        onChange={(ev) => toggle(e.id, ev.target.checked)}
                        className="mt-0.5 size-4 shrink-0 accent-[var(--gold)] disabled:opacity-50"
                      />
                      <span className="min-w-0">
                        <span className="block text-[0.88rem]">{t(e.label)}</span>
                        <span className="block text-[0.78rem] text-muted">{t(e.hint)}</span>
                      </span>
                    </label>
                    {e.id === "call_request" && events.includes("call_request") && services.length > 0 && (
                      <ServiceChoice services={services} chosen={chosenServices} onChange={onServices} />
                    )}
                  </li>
                ))}
              </ul>
            </fieldset>
          );
        })}
      </div>
    </section>
  );
}

/**
 * Which call requests an address gets: all of them, or only those about the services ticked. A
 * service that is hidden on the website is still listed (its requests can't come in while hidden).
 */
function ServiceChoice({ services, chosen, onChange }: { services: RoutingService[]; chosen: string[]; onChange: (services: string[]) => void }) {
  const t = useT();
  const [locale] = useAdminLocale();
  const id = useId();
  // "Only some" stays open while the admin ticks services, even before the first one.
  const [some, setSome] = useState(chosen.length > 0);
  const limited = some || chosen.length > 0;
  const title = (s: RoutingService) => (locale === "ru" ? s.titleRu || s.titleEn : locale === "en" ? s.titleEn : null) || s.titleKa;
  const toggle = (serviceId: string, on: boolean) =>
    onChange(services.map((s) => s.id).filter((x) => (x === serviceId ? on : chosen.includes(x))));

  return (
    <div className="ms-6.5 mt-2.5 rounded-md border border-line bg-paper-2/40 p-3">
      <p id={`${id}-label`} className="text-[0.78rem] font-medium text-ink-soft">
        {t("Which call requests")}
      </p>
      <div role="radiogroup" aria-labelledby={`${id}-label`} className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1.5">
        <label className="flex cursor-pointer items-center gap-2 text-[0.84rem]">
          <input
            type="radio"
            name={`${id}-scope`}
            checked={!limited}
            onChange={() => {
              setSome(false);
              onChange([]);
            }}
            className="size-4 accent-[var(--gold)]"
          />
          {t("All services")}
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-[0.84rem]">
          <input type="radio" name={`${id}-scope`} checked={limited} onChange={() => setSome(true)} className="size-4 accent-[var(--gold)]" />
          {t("Only some services")}
        </label>
      </div>
      {limited && (
        <>
          <ul className="mt-2.5 grid gap-x-4 gap-y-1.5 sm:grid-cols-2" aria-label={t("Services")}>
            {services.map((s) => (
              <li key={s.id} className="min-w-0">
                <label className="flex cursor-pointer items-start gap-2 text-[0.84rem]">
                  <input
                    type="checkbox"
                    checked={chosen.includes(s.id)}
                    onChange={(ev) => toggle(s.id, ev.target.checked)}
                    className="mt-0.5 size-4 shrink-0 accent-[var(--gold)]"
                  />
                  <span className="min-w-0 break-words">
                    {title(s)}
                    {!s.visible && <span className="text-muted"> · {t("hidden")}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {chosen.length === 0 && (
            <p className="mt-2 text-[0.78rem] text-warn">{t("Tick at least one service, or this address keeps getting every call request.")}</p>
          )}
        </>
      )}
    </div>
  );
}

function AddRecipient({ taken, onAdd }: { taken: string[]; onAdd: (r: EmailRecipient) => void }) {
  const t = useT();
  const [email, setEmail] = useState("");
  const [label, setLabel] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const ids = { email: useId(), label: useId(), problem: useId() };

  function add() {
    const value = email.trim().toLowerCase();
    if (!value) return;
    if (!EMAIL_RE.test(value) || value.length > 254) return setProblem(t("Enter a valid email address, like sales@example.com."));
    if (taken.includes(value)) return setProblem(t("That address is already on the list."));
    // A new address starts with call requests: the reason most are added.
    onAdd({ email: value, label: label.trim(), events: ["call_request"], services: [], paused: false });
    setEmail("");
    setLabel("");
    setProblem(null);
  }

  return (
    <div className="rounded-md border border-line bg-paper-2/40 p-4">
      <p className="mb-3 flex items-center gap-2 text-[0.88rem] font-medium">
        <Plus aria-hidden className="size-4" />{" "}{t("Add an address")}</p>
      <form
        className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label htmlFor={ids.email} className="grid gap-1.5">
          <span className="text-[0.78rem] font-medium text-ink-soft">{t("Email address")}</span>
          <Input
            id={ids.email}
            type="email"
            inputMode="email"
            autoComplete="off"
            placeholder={t("name@example.com")}
            maxLength={254}
            value={email}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? ids.problem : undefined}
            onChange={(e) => {
              setEmail(e.target.value);
              setProblem(null);
            }}
          />
        </label>
        <label htmlFor={ids.label} className="grid gap-1.5">
          <span className="text-[0.78rem] font-medium text-ink-soft">{t("Name (optional)")}</span>
          <Input id={ids.label} placeholder={t("e.g. Sales team")} maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} />
        </label>
        <Button type="submit" variant="outline" disabled={!email.trim()}>{t("Add")}</Button>
      </form>
      {problem ? (
        <p id={ids.problem} role="alert" className="mt-2 text-[0.8rem] text-danger">
          {problem}
        </p>
      ) : (
        <p className="mt-2 flex items-start gap-1.5 text-[0.78rem] text-muted">
          <Info aria-hidden className="mt-px size-3.5 shrink-0" />{" "}{t("It starts with call requests; tick the other emails it should get, then save.")}</p>
      )}
    </div>
  );
}
