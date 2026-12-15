"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, Languages, Save, ScanSearch, Search, Trash2 } from "lucide-react";
import { ReadOnlyFieldset, useReadOnly } from "@/components/admin/access";
import { LoadError, without } from "@/components/admin/parts";
import { EmptyState, FilterTabs, IconButton, PageHeader, Panel } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import { useDebounced } from "@/hooks/useDebounced";
import { DISPLAY_ORDER, LOCALE_LABELS, LOCALES, type Locale } from "@/i18n/config";
import { UI_RESOURCES, flattenResources } from "@/i18n/resources";
import { api, errorMessage, fieldErrorsFrom } from "@/lib/api";
import { cx } from "@/lib/format";

type AdminLanguage = {
  code: string;
  nativeName: string;
  shortLabel: string;
  baseLocale: Locale;
  enabled: boolean;
  position: number;
  uiStrings: Record<string, string>;
  texts: { total: number; translated: number };
  updatedAt: string;
};
type TextRow = { id: string; source: string; text: string | null };
type TextList = { items: TextRow[]; total: number; page: number; pageSize: number };
type TextState = "all" | "missing" | "done";

const BASE_NAMES: Record<Locale, string> = { ka: "Georgian (ქართული)", en: "English", ru: "Russian (Русский)" };

/**
 * Admin › Languages: languages beyond Georgian, English and Russian. Each starts from a built-in
 * language (its base) and is served at /<code>/…; the admin translates the website's content texts
 * (every text the website shows, found automatically) and its interface texts (menus, buttons,
 * labels). Whatever is left untranslated shows in the base language.
 */
export function LanguagesAdmin() {
  const { data, error, reload } = useApiData<{ items: AdminLanguage[] }>("/api/admin/languages");
  const [openCode, setOpenCode] = useState<string | null>(null);
  const languages = data?.items ?? [];
  const open = languages.find((l) => l.code === openCode) ?? null;

  return (
    <>
      <PageHeader
        title="Languages"
        description="Add a language to the website. It starts as a copy of Georgian, English or Russian, and you translate its texts here; anything not translated yet shows in that language. Switch it on when it is ready: it then appears in the website's language menu."
      />
      {error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : (
        <div className="grid gap-6">
          <AddLanguage
            existing={languages.map((l) => l.code)}
            onAdded={(code) => {
              reload();
              setOpenCode(code);
            }}
          />
          <Panel title="Website languages" bodyClassName="p-0">
            <ul className="divide-y divide-line">
              {DISPLAY_ORDER.map((l) => (
                <li key={l} className="flex flex-wrap items-center gap-3 px-5 py-3.5 text-[0.9rem]">
                  <span className="w-10 font-semibold tracking-[0.06em]">{LOCALE_LABELS[l].short}</span>
                  <span className="flex-1">{LOCALE_LABELS[l].native}</span>
                  <span className="text-[0.8rem] text-muted">Built in</span>
                </li>
              ))}
              {!data && <li className="px-5 py-4 text-muted">Loading…</li>}
              {languages.map((l) => (
                <LanguageRow key={l.code} language={l} active={l.code === openCode} onOpen={() => setOpenCode(l.code === openCode ? null : l.code)} onChanged={reload} />
              ))}
            </ul>
          </Panel>
          {data && languages.length === 0 && (
            <EmptyState icon={Languages} title="No added languages yet" body="Add one above, for example German (de) or Turkish (tr)." />
          )}
          {open && <LanguageEditor key={open.code} language={open} onChanged={reload} />}
        </div>
      )}
    </>
  );
}

/**
 * Languages that come with ready-made translations (the server's languages/bundled): the interface
 * is translated as soon as one is added, and the website's texts as soon as they're found.
 */
const READY_MADE: { code: string; nativeName: string; shortLabel: string; name: string }[] = [
  { code: "he", nativeName: "עברית", shortLabel: "HE", name: "Hebrew" },
];

function AddLanguage({ existing, onAdded }: { existing: string[]; onAdded: (code: string) => void }) {
  const toast = useToast();
  const [form, setForm] = useState({ code: "", nativeName: "", shortLabel: "", baseLocale: "en" as Locale });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((e) => Object.keys(patch).reduce((acc, k) => without(acc, k), without(e, "general")));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const code = form.code.trim().toLowerCase();
    const found: Record<string, string> = {};
    if (!/^[a-z]{2,3}$/.test(code)) found.code = "2 or 3 Latin letters, e.g. de, fr, tr.";
    else if ((LOCALES as readonly string[]).includes(code)) found.code = "That language is already built in.";
    if (!form.nativeName.trim()) found.nativeName = "Required.";
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      await api("/api/admin/languages", {
        method: "POST",
        body: { code, nativeName: form.nativeName.trim(), shortLabel: (form.shortLabel.trim() || code).toUpperCase(), baseLocale: form.baseLocale, enabled: false },
      });
      const ready = READY_MADE.some((r) => r.code === code) && form.baseLocale === "en";
      // Its ready-made translations are matched to the website's texts as they are found.
      if (ready) await api(`/api/admin/languages/${code}/scan`, { method: "POST" });
      toast({
        tone: "success",
        title: "Language added",
        body: ready
          ? `${form.nativeName.trim()} comes translated: check its texts below, then switch it on.`
          : `${form.nativeName.trim()} — translate it below, then switch it on.`,
      });
      setForm({ code: "", nativeName: "", shortLabel: "", baseLocale: "en" });
      onAdded(code);
    } catch (err) {
      const fields = fieldErrorsFrom(err);
      setErrors(Object.keys(fields).length ? fields : { general: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel title="Add a language" bodyClassName="p-5">
      <form onSubmit={submit} noValidate>
        <ReadOnlyFieldset className="grid items-start gap-4 md:grid-cols-[8rem_1fr_7rem_1fr_auto]">
          {errors.general && (
            <p role="alert" className="bg-danger-soft px-3.5 py-2.5 text-[0.88rem] text-danger md:col-span-5">
              {errors.general}
            </p>
          )}
          <Field label="Code" required error={errors.code} hint="In the address: /de">
            {(a) => <Input {...a} value={form.code} maxLength={3} placeholder="de" autoCapitalize="none" onChange={(e) => set({ code: e.target.value })} />}
          </Field>
          <Field label="Name in that language" required error={errors.nativeName} hint="Shown in the language menu.">
            {(a) => <Input {...a} value={form.nativeName} maxLength={40} placeholder="Deutsch" onChange={(e) => set({ nativeName: e.target.value })} />}
          </Field>
          <Field label="Short label" error={errors.shortLabel} hint="Default: the code.">
            {(a) => <Input {...a} value={form.shortLabel} maxLength={4} placeholder="DE" onChange={(e) => set({ shortLabel: e.target.value })} />}
          </Field>
          <Field label="Start from" error={errors.baseLocale} hint="Shown wherever a text isn't translated.">
            {(a) => (
              <Select {...a} value={form.baseLocale} onChange={(e) => set({ baseLocale: e.target.value as Locale })}>
                {DISPLAY_ORDER.map((l) => (
                  <option key={l} value={l}>
                    {BASE_NAMES[l]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Button type="submit" size="sm" loading={saving} className="md:mt-7.5">
            Add language
          </Button>
        </ReadOnlyFieldset>
      </form>
      {READY_MADE.some((r) => !existing.includes(r.code)) && (
        <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-4 text-[0.82rem] text-muted">
          Ready-made translations:
          {READY_MADE.filter((r) => !existing.includes(r.code)).map((r) => (
            <button
              key={r.code}
              type="button"
              onClick={() => set({ code: r.code, nativeName: r.nativeName, shortLabel: r.shortLabel, baseLocale: "en" })}
              className="rounded-full border border-line-strong px-3 py-1 text-ink hover:border-ink"
            >
              {r.name} <span dir="rtl">{r.nativeName}</span>
            </button>
          ))}
          <span>Fills in the form; the website&rsquo;s texts are translated as soon as you add it.</span>
        </p>
      )}
    </Panel>
  );
}

function LanguageRow({ language: l, active, onOpen, onChanged }: { language: AdminLanguage; active: boolean; onOpen: () => void; onChanged: () => void }) {
  const toast = useToast();
  const readOnly = useReadOnly();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const percent = l.texts.total ? Math.round((l.texts.translated / l.texts.total) * 100) : 0;

  async function toggle(enabled: boolean) {
    setBusy(true);
    try {
      await api(`/api/admin/languages/${l.code}`, { method: "PATCH", body: { enabled } });
      toast({ tone: "success", title: enabled ? "Language switched on" : "Language switched off", body: enabled ? `${l.nativeName} is now in the website's language menu.` : `${l.nativeName} is hidden from visitors.` });
      onChanged();
    } catch (err) {
      toast({ tone: "error", title: "Could not change", body: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`/api/admin/languages/${l.code}`, { method: "DELETE" });
      toast({ tone: "success", title: "Language removed", body: l.nativeName });
      setConfirm(false);
      onChanged();
    } catch (err) {
      toast({ tone: "error", title: "Could not remove", body: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={cx("flex flex-wrap items-center gap-3 px-5 py-3.5 text-[0.9rem]", active && "bg-paper-2")}>
      <span className="w-10 font-semibold tracking-[0.06em]">{l.shortLabel}</span>
      <span className="min-w-[10rem] flex-1">
        {l.nativeName} <span className="text-muted">· /{l.code} · from {LOCALE_LABELS[l.baseLocale].native}</span>
      </span>
      <span className="text-[0.8rem] text-muted" title="Website content texts translated">
        {l.texts.translated}/{l.texts.total} texts · {percent}%
      </span>
      <Toggle checked={l.enabled} onChange={toggle} disabled={busy || readOnly} label={l.enabled ? "On" : "Off"} />
      <Button variant={active ? "primary" : "outline"} size="sm" onClick={onOpen} aria-expanded={active}>
        {active ? "Close" : "Translate"}
      </Button>
      <IconButton label={`Remove ${l.nativeName}`} icon={Trash2} tone="danger" onClick={() => setConfirm(true)} disabled={busy} />
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={remove}
        loading={busy}
        title={`Remove ${l.nativeName}?`}
        description={`The language and all ${l.texts.translated} of its translations are deleted. Its addresses (/${l.code}/…) stop working. This can't be undone.`}
        confirmLabel="Remove language"
      />
    </li>
  );
}

function LanguageEditor({ language, onChanged }: { language: AdminLanguage; onChanged: () => void }) {
  const [tab, setTab] = useState<"content" | "interface" | "details">("content");
  return (
    <Panel title={`Translate: ${language.nativeName}`} bodyClassName="p-5">
      <FilterTabs
        label="What to translate"
        value={tab}
        onChange={setTab}
        options={[
          { value: "content", label: "Website content", count: language.texts.total },
          { value: "interface", label: "Interface texts" },
          { value: "details", label: "Name and base" },
        ]}
      />
      <div className="mt-5">
        {tab === "content" && <ContentTexts language={language} onChanged={onChanged} />}
        {tab === "interface" && <InterfaceTexts language={language} onChanged={onChanged} />}
        {tab === "details" && <Details language={language} onChanged={onChanged} />}
      </div>
    </Panel>
  );
}

/** Every text the website shows (services, projects, pages, menus, settings…), one translation each. */
function ContentTexts({ language, onChanged }: { language: AdminLanguage; onChanged: () => void }) {
  const toast = useToast();
  const [state, setState] = useState<TextState>("missing");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const term = useDebounced(q.trim(), 300);
  const query = new URLSearchParams({ state, page: String(page) });
  if (term) query.set("q", term);
  const { data, error, reload } = useApiData<TextList>(`/api/admin/languages/${language.code}/texts?${query}`);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const dirty = Object.keys(edits).length;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  async function scan() {
    setScanning(true);
    try {
      const r = await api<{ added: number; total: number }>(`/api/admin/languages/${language.code}/scan`, { method: "POST" });
      toast({ tone: "success", title: "Website read", body: r.added ? `${r.added} new texts to translate (${r.total} in all).` : `No new texts (${r.total} in all).` });
      reload();
      onChanged();
    } catch (err) {
      toast({ tone: "error", title: "Could not read the website", body: errorMessage(err) });
    } finally {
      setScanning(false);
    }
  }

  async function save() {
    setSaving(true);
    try {
      const items = Object.entries(edits).map(([id, text]) => ({ id, text: text.trim() || null }));
      for (let i = 0; i < items.length; i += 500) {
        await api(`/api/admin/languages/${language.code}/texts`, { method: "PATCH", body: { items: items.slice(i, i + 500) } });
      }
      toast({ tone: "success", title: "Translations saved", body: `${items.length} texts. The website shows them within seconds.` });
      setEdits({});
      reload();
      onChanged();
    } catch (err) {
      toast({ tone: "error", title: "Could not save", body: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  const change = (patch: () => void) => {
    if (dirty && !window.confirm("Discard the unsaved translations on this page?")) return;
    setEdits({});
    patch();
  };

  return (
    <ReadOnlyFieldset>
      <div className="flex flex-wrap items-center gap-3">
        <FilterTabs
          label="Show"
          value={state}
          onChange={(v) => change(() => (setState(v), setPage(1)))}
          options={[
            { value: "missing", label: "Not translated" },
            { value: "done", label: "Translated" },
            { value: "all", label: "All" },
          ]}
        />
        <label className="relative ml-auto min-w-[14rem]">
          <span className="sr-only">Search texts</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} placeholder="Search" className="pl-9" onChange={(e) => change(() => (setQ(e.target.value), setPage(1)))} />
        </label>
        <Button variant="outline" size="sm" loading={scanning} onClick={scan}>
          <ScanSearch aria-hidden className="size-4" /> Find texts on the website
        </Button>
      </div>
      <p className="mt-3 text-[0.85rem] text-muted">
        Texts appear here once the website has shown them in this language. Press &ldquo;Find texts on the website&rdquo; after adding the language or new content.
        One translation covers every place the same text appears. Leave a box empty to show the {LOCALE_LABELS[language.baseLocale].native} text.
      </p>

      {error ? (
        <div className="mt-4">
          <LoadError message={error.message} onRetry={reload} />
        </div>
      ) : !data ? (
        <p className="mt-6 text-muted">Loading…</p>
      ) : data.items.length === 0 ? (
        <p className="mt-6 text-muted">{state === "missing" && !term ? "Everything found so far is translated." : "No texts match."}</p>
      ) : (
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {data.items.map((row) => {
            const value = edits[row.id] ?? row.text ?? "";
            const long = row.source.length > 80;
            return (
              <li key={row.id} className="grid gap-2 py-3 md:grid-cols-2 md:gap-5">
                <p lang={language.baseLocale} className="text-[0.9rem] whitespace-pre-wrap text-ink-soft">
                  {row.source}
                </p>
                {long ? (
                  <Textarea
                    aria-label={`Translation of: ${row.source.slice(0, 60)}`}
                    lang={language.code}
                    rows={Math.min(8, Math.ceil(row.source.length / 70))}
                    value={value}
                    onChange={(e) => setEdits((x) => ({ ...x, [row.id]: e.target.value }))}
                  />
                ) : (
                  <Input
                    aria-label={`Translation of: ${row.source}`}
                    lang={language.code}
                    value={value}
                    onChange={(e) => setEdits((x) => ({ ...x, [row.id]: e.target.value }))}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="sticky bottom-0 mt-4 flex flex-wrap items-center gap-3 bg-card py-3">
        <Button size="sm" onClick={save} loading={saving} disabled={!dirty}>
          <Save aria-hidden className="size-4" /> Save {dirty ? `${dirty} ` : ""}translations
        </Button>
        {data && pages > 1 && (
          <div className="ml-auto flex items-center gap-2 text-[0.85rem]">
            <IconButton label="Previous page" icon={ChevronLeft} viewSafe disabled={page <= 1} onClick={() => change(() => setPage((p) => p - 1))} />
            <span>
              Page {page} of {pages}
            </span>
            <IconButton label="Next page" icon={ChevronRight} viewSafe disabled={page >= pages} onClick={() => change(() => setPage((p) => p + 1))} />
          </div>
        )}
      </div>
    </ReadOnlyFieldset>
  );
}

const INTERFACE_PAGE = 60;

/** The website's own texts (menus, buttons, form labels, headings): the base language's, overridden. */
function InterfaceTexts({ language, onChanged }: { language: AdminLanguage; onChanged: () => void }) {
  const toast = useToast();
  const base = useMemo(() => Object.entries(flattenResources(UI_RESOURCES[language.baseLocale])), [language.baseLocale]);
  const [strings, setStrings] = useState<Record<string, string>>(language.uiStrings);
  const [q, setQ] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [page, setPage] = useState(1);
  const [saving, setSaving] = useState(false);
  const term = q.trim().toLowerCase();
  const rows = base.filter(
    ([key, text]) =>
      (!onlyMissing || !strings[key]?.trim()) && (!term || key.toLowerCase().includes(term) || text.toLowerCase().includes(term) || strings[key]?.toLowerCase().includes(term)),
  );
  const pages = Math.max(1, Math.ceil(rows.length / INTERFACE_PAGE));
  const shown = rows.slice((Math.min(page, pages) - 1) * INTERFACE_PAGE, Math.min(page, pages) * INTERFACE_PAGE);
  const done = base.filter(([key]) => strings[key]?.trim()).length;
  const dirty = JSON.stringify(strings) !== JSON.stringify(language.uiStrings);

  async function save() {
    setSaving(true);
    try {
      const cleaned = Object.fromEntries(Object.entries(strings).filter(([, v]) => v.trim()));
      await api(`/api/admin/languages/${language.code}`, { method: "PATCH", body: { uiStrings: cleaned } });
      toast({ tone: "success", title: "Interface texts saved", body: "The website shows them within seconds." });
      onChanged();
    } catch (err) {
      toast({ tone: "error", title: "Could not save", body: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <ReadOnlyFieldset>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[0.85rem] text-muted">
          {done} of {base.length} translated
        </span>
        <Toggle checked={onlyMissing} onChange={(v) => (setOnlyMissing(v), setPage(1))} label="Only not translated" />
        <label className="relative ml-auto min-w-[14rem]">
          <span className="sr-only">Search interface texts</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} placeholder="Search" className="pl-9" onChange={(e) => (setQ(e.target.value), setPage(1))} />
        </label>
      </div>
      <p className="mt-3 text-[0.85rem] text-muted">
        Keep anything in {"{{curly braces}}"} and tags such as {"<em>"} as they are: the website fills them in.
      </p>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {shown.map(([key, text]) => (
          <li key={key} className="grid gap-2 py-3 md:grid-cols-2 md:gap-5">
            <div>
              <p lang={language.baseLocale} className="text-[0.9rem] text-ink-soft">
                {text}
              </p>
              <p className="mt-0.5 font-mono text-[0.7rem] text-muted">{key}</p>
            </div>
            <Input aria-label={`Translation of: ${text}`} lang={language.code} value={strings[key] ?? ""} onChange={(e) => setStrings((s) => ({ ...s, [key]: e.target.value }))} />
          </li>
        ))}
      </ul>
      <div className="sticky bottom-0 mt-4 flex flex-wrap items-center gap-3 bg-card py-3">
        <Button size="sm" onClick={save} loading={saving} disabled={!dirty}>
          <Save aria-hidden className="size-4" /> Save interface texts
        </Button>
        {pages > 1 && (
          <div className="ml-auto flex items-center gap-2 text-[0.85rem]">
            <IconButton label="Previous page" icon={ChevronLeft} viewSafe disabled={page <= 1} onClick={() => setPage((p) => p - 1)} />
            <span>
              Page {Math.min(page, pages)} of {pages}
            </span>
            <IconButton label="Next page" icon={ChevronRight} viewSafe disabled={page >= pages} onClick={() => setPage((p) => p + 1)} />
          </div>
        )}
      </div>
    </ReadOnlyFieldset>
  );
}

function Details({ language, onChanged }: { language: AdminLanguage; onChanged: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({ nativeName: language.nativeName, shortLabel: language.shortLabel, baseLocale: language.baseLocale });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.nativeName.trim() || !form.shortLabel.trim()) {
      setErrors({ ...(form.nativeName.trim() ? {} : { nativeName: "Required." }), ...(form.shortLabel.trim() ? {} : { shortLabel: "Required." }) });
      return;
    }
    setSaving(true);
    try {
      await api(`/api/admin/languages/${language.code}`, {
        method: "PATCH",
        body: { nativeName: form.nativeName.trim(), shortLabel: form.shortLabel.trim().toUpperCase(), baseLocale: form.baseLocale },
      });
      toast({ tone: "success", title: "Language saved", body: form.nativeName.trim() });
      onChanged();
    } catch (err) {
      const fields = fieldErrorsFrom(err);
      setErrors(Object.keys(fields).length ? fields : { general: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <ReadOnlyFieldset className="grid max-w-2xl gap-4">
        {errors.general && (
          <p role="alert" className="bg-danger-soft px-3.5 py-2.5 text-[0.88rem] text-danger">
            {errors.general}
          </p>
        )}
        <Field label="Name in that language" required error={errors.nativeName}>
          {(a) => <Input {...a} value={form.nativeName} maxLength={40} onChange={(e) => setForm((f) => ({ ...f, nativeName: e.target.value }))} />}
        </Field>
        <Field label="Short label" required error={errors.shortLabel}>
          {(a) => <Input {...a} value={form.shortLabel} maxLength={4} onChange={(e) => setForm((f) => ({ ...f, shortLabel: e.target.value }))} />}
        </Field>
        <Field
          label="Start from"
          error={errors.baseLocale}
          hint="Changing it keeps the interface translations, but content translations were matched to the old language's texts: press “Find texts on the website” again and translate the new ones."
        >
          {(a) => (
            <Select {...a} value={form.baseLocale} onChange={(e) => setForm((f) => ({ ...f, baseLocale: e.target.value as Locale }))}>
              {DISPLAY_ORDER.map((l) => (
                <option key={l} value={l}>
                  {BASE_NAMES[l]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <p className="text-[0.85rem] text-muted">The code (/{language.code}) can&rsquo;t change: remove the language and add it again instead.</p>
        <div>
          <Button type="submit" size="sm" loading={saving}>
            Save
          </Button>
        </div>
      </ReadOnlyFieldset>
    </form>
  );
}
