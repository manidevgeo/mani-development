"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, Languages, Save, ScanSearch, Search, Trash2 } from "lucide-react";
import { ReadOnlyFieldset, useReadOnly } from "@/components/admin/access";
import { LoadError, without } from "@/components/admin/parts";
import { forgetEditorLanguages } from "@/components/admin/Translations";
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
import { useT } from "@/components/admin/i18n";
import { msg } from "@/i18n/admin";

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

const BASE_NAMES: Record<Locale, string> = { ka: msg("Georgian (ქართული)"), en: msg("English"), ru: msg("Russian (Русский)") };

/**
 * Admin › Languages: languages beyond Georgian, English and Russian. Each starts from a built-in
 * language (its base) and is served at /<code>/…; the admin translates the website's content texts
 * (every text the website shows, found automatically) and its interface texts (menus, buttons,
 * labels). Whatever is left untranslated shows in the base language.
 */
export function LanguagesAdmin() {
  const t = useT();
  const { data, error, reload } = useApiData<{ items: AdminLanguage[] }>("/api/admin/languages");
  const [openCode, setOpenCode] = useState<string | null>(null);
  /** A built-in language whose own wording is open for editing. */
  const [wordingOf, setWordingOf] = useState<Locale | null>(null);
  const languages = data?.items ?? [];
  const open = languages.find((l) => l.code === openCode) ?? null;

  return (
    <>
      <PageHeader
        title={t("Languages")}
        description={t("Add a language to the website. It starts as a copy of Georgian, English or Russian, and you translate its texts here; anything not translated yet shows in that language. Switch it on when it is ready: it then appears in the website's language menu.")}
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
          <Panel title={t("Website languages")} bodyClassName="p-0">
            <ul className="divide-y divide-line">
              {DISPLAY_ORDER.map((l) => (
                <li key={l} className="flex flex-wrap items-center gap-3 px-5 py-3.5 text-[0.9rem]">
                  <span className="w-10 font-semibold tracking-[0.06em]">{LOCALE_LABELS[l].short}</span>
                  <span className="flex-1">{LOCALE_LABELS[l].native}</span>
                  <span className="text-[0.8rem] text-muted">{t("Built in")}</span>
                  <Button variant={wordingOf === l ? "primary" : "outline"} size="sm" aria-expanded={wordingOf === l} onClick={() => setWordingOf(wordingOf === l ? null : l)}>
                    {wordingOf === l ? t("Close") : t("Interface texts")}
                  </Button>
                </li>
              ))}
              {!data && <li className="px-5 py-4 text-muted">{t("Loading…")}</li>}
              {languages.map((l) => (
                <LanguageRow key={l.code} language={l} active={l.code === openCode} onOpen={() => setOpenCode(l.code === openCode ? null : l.code)} onChanged={reload} />
              ))}
            </ul>
          </Panel>
          {wordingOf && <BuiltInTexts key={wordingOf} locale={wordingOf} />}
          {data && languages.length === 0 && (
            <EmptyState icon={Languages} title={t("No added languages yet")} body={t("Add one above, for example German (de) or Turkish (tr).")} />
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
  { code: "he", nativeName: "עברית", shortLabel: "HE", name: msg("Hebrew") },
];

function AddLanguage({ existing, onAdded }: { existing: string[]; onAdded: (code: string) => void }) {
  const t = useT();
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
    if (!/^[a-z]{2,3}$/.test(code)) found.code = t("2 or 3 Latin letters, e.g. de, fr, tr.");
    else if ((LOCALES as readonly string[]).includes(code)) found.code = t("That language is already built in.");
    if (!form.nativeName.trim()) found.nativeName = t("Required.");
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
      forgetEditorLanguages();
      if (ready) await api(`/api/admin/languages/${code}/scan`, { method: "POST" });
      toast({
        tone: "success",
        title: t("Language added"),
        body: ready
          ? t("{name} comes translated: check its texts below, then switch it on.", { name: form.nativeName.trim() })
          : t("{name}: translate it below, then switch it on.", { name: form.nativeName.trim() }),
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
    <Panel title={t("Add a language")} bodyClassName="p-5">
      <form onSubmit={submit} noValidate>
        <ReadOnlyFieldset className="grid items-start gap-4 md:grid-cols-[8rem_1fr_7rem_1fr_auto]">
          {errors.general && (
            <p role="alert" className="bg-danger-soft px-3.5 py-2.5 text-[0.88rem] text-danger md:col-span-5">
              {errors.general}
            </p>
          )}
          <Field label={t("Code")} required error={errors.code} hint={t("In the address: /de")}>
            {(a) => <Input {...a} value={form.code} maxLength={3} placeholder="de" autoCapitalize="none" onChange={(e) => set({ code: e.target.value })} />}
          </Field>
          <Field label={t("Name in that language")} required error={errors.nativeName} hint={t("Shown in the language menu.")}>
            {(a) => <Input {...a} value={form.nativeName} maxLength={40} placeholder={t("Deutsch")} onChange={(e) => set({ nativeName: e.target.value })} />}
          </Field>
          <Field label={t("Short label")} error={errors.shortLabel} hint={t("Default: the code.")}>
            {(a) => <Input {...a} value={form.shortLabel} maxLength={4} placeholder="DE" onChange={(e) => set({ shortLabel: e.target.value })} />}
          </Field>
          <Field label={t("Start from")} error={errors.baseLocale} hint={t("Shown wherever a text isn't translated.")}>
            {(a) => (
              <Select {...a} value={form.baseLocale} onChange={(e) => set({ baseLocale: e.target.value as Locale })}>
                {DISPLAY_ORDER.map((l) => (
                  <option key={l} value={l}>
                    {t(BASE_NAMES[l])}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Button type="submit" size="sm" loading={saving} className="md:mt-7.5">{t("Add language")}</Button>
        </ReadOnlyFieldset>
      </form>
      {READY_MADE.some((r) => !existing.includes(r.code)) && (
        <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-4 text-[0.82rem] text-muted">{t("Ready-made translations:")}{READY_MADE.filter((r) => !existing.includes(r.code)).map((r) => (
            <button
              key={r.code}
              type="button"
              onClick={() => set({ code: r.code, nativeName: r.nativeName, shortLabel: r.shortLabel, baseLocale: "en" })}
              className="rounded-full border border-line-strong px-3 py-1 text-ink hover:border-ink"
            >
              {t(r.name)} <span dir="rtl">{r.nativeName}</span>
            </button>
          ))}
          <span>{t("Fills in the form; the website’s texts are translated as soon as you add it.")}</span>
        </p>
      )}
    </Panel>
  );
}

function LanguageRow({ language: l, active, onOpen, onChanged }: { language: AdminLanguage; active: boolean; onOpen: () => void; onChanged: () => void }) {
  const t = useT();
  const toast = useToast();
  const readOnly = useReadOnly();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const percent = l.texts.total ? Math.round((l.texts.translated / l.texts.total) * 100) : 0;

  async function toggle(enabled: boolean) {
    setBusy(true);
    try {
      await api(`/api/admin/languages/${l.code}`, { method: "PATCH", body: { enabled } });
      forgetEditorLanguages();
      toast({ tone: "success", title: enabled ? t("Language switched on") : t("Language switched off"), body: enabled ? t("{nativeName} is now in the website's language menu.", { nativeName: l.nativeName }) : t("{nativeName} is hidden from visitors.", { nativeName: l.nativeName }) });
      onChanged();
    } catch (err) {
      toast({ tone: "error", title: t("Could not change"), body: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`/api/admin/languages/${l.code}`, { method: "DELETE" });
      forgetEditorLanguages();
      toast({ tone: "success", title: t("Language removed"), body: l.nativeName });
      setConfirm(false);
      onChanged();
    } catch (err) {
      toast({ tone: "error", title: t("Could not remove"), body: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={cx("flex flex-wrap items-center gap-3 px-5 py-3.5 text-[0.9rem]", active && "bg-paper-2")}>
      <span className="w-10 font-semibold tracking-[0.06em]">{l.shortLabel}</span>
      <span className="min-w-[10rem] flex-1">
        {l.nativeName} <span className="text-muted">{t("· /{code} · from {native}", { code: l.code, native: LOCALE_LABELS[l.baseLocale].native })}</span>
      </span>
      <span className="text-[0.8rem] text-muted" title={t("Website content texts translated")}>
        {t("{translated}/{total} texts · {percent}%", { translated: l.texts.translated, total: l.texts.total, percent })}</span>
      <Toggle checked={l.enabled} onChange={toggle} disabled={busy || readOnly} label={l.enabled ? t("On") : t("Off")} />
      <Button variant={active ? "primary" : "outline"} size="sm" onClick={onOpen} aria-expanded={active}>
        {active ? t("Close") : t("Translate")}
      </Button>
      <IconButton label={t("Remove {nativeName}", { nativeName: l.nativeName })} icon={Trash2} tone="danger" onClick={() => setConfirm(true)} disabled={busy} />
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={remove}
        loading={busy}
        title={t("Remove {nativeName}?", { nativeName: l.nativeName })}
        description={t("The language and all {translated} of its translations are deleted. Its addresses (/{code}/…) stop working. This can't be undone.", { translated: l.texts.translated, code: l.code })}
        confirmLabel={t("Remove language")}
      />
    </li>
  );
}

function LanguageEditor({ language, onChanged }: { language: AdminLanguage; onChanged: () => void }) {
  const t = useT();
  const [tab, setTab] = useState<"content" | "interface" | "details">("content");
  return (
    <Panel title={t("Translate: {nativeName}", { nativeName: language.nativeName })} bodyClassName="p-5">
      <FilterTabs
        label={t("What to translate")}
        value={tab}
        onChange={setTab}
        options={[
          { value: "content", label: t("Website content"), count: language.texts.total },
          { value: "interface", label: t("Interface texts") },
          { value: "details", label: t("Name and base") },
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
  const t = useT();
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
      toast({ tone: "success", title: t("Website read"), body: r.added ? t("{added} new texts to translate ({total} in all).", { added: r.added, total: r.total }) : t("No new texts ({total} in all).", { total: r.total }) });
      reload();
      onChanged();
    } catch (err) {
      toast({ tone: "error", title: t("Could not read the website"), body: errorMessage(err) });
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
      toast({ tone: "success", title: t("Translations saved"), body: t("{count} texts. The website shows them within seconds.", { count: items.length }) });
      setEdits({});
      reload();
      onChanged();
    } catch (err) {
      toast({ tone: "error", title: t("Could not save"), body: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  const change = (patch: () => void) => {
    if (dirty && !window.confirm(t("Discard the unsaved translations on this page?"))) return;
    setEdits({});
    patch();
  };

  return (
    <ReadOnlyFieldset>
      <div className="flex flex-wrap items-center gap-3">
        <FilterTabs
          label={t("Show")}
          value={state}
          onChange={(v) => change(() => (setState(v), setPage(1)))}
          options={[
            { value: "missing", label: t("Not translated") },
            { value: "done", label: t("Translated") },
            { value: "all", label: t("All") },
          ]}
        />
        <label className="relative ml-auto min-w-[14rem]">
          <span className="sr-only">{t("Search texts")}</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} placeholder={t("Search")} className="pl-9" onChange={(e) => change(() => (setQ(e.target.value), setPage(1)))} />
        </label>
        <Button variant="outline" size="sm" loading={scanning} onClick={scan}>
          <ScanSearch aria-hidden className="size-4" />{" "}{t("Find texts on the website")}</Button>
      </div>
      <p className="mt-3 text-[0.85rem] text-muted">{t("Texts appear here once the website has shown them in this language. Press “Find texts on the website” after adding the language or new content. One translation covers every place the same text appears. Leave a box empty to show the {native} text.", { native: LOCALE_LABELS[language.baseLocale].native })}</p>

      {error ? (
        <div className="mt-4">
          <LoadError message={error.message} onRetry={reload} />
        </div>
      ) : !data ? (
        <p className="mt-6 text-muted">{t("Loading…")}</p>
      ) : data.items.length === 0 ? (
        <p className="mt-6 text-muted">{state === "missing" && !term ? t("Everything found so far is translated.") : t("No texts match.")}</p>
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
                    aria-label={t("Translation of: {text}", { text: row.source.slice(0, 60) })}
                    lang={language.code}
                    rows={Math.min(8, Math.ceil(row.source.length / 70))}
                    value={value}
                    onChange={(e) => setEdits((x) => ({ ...x, [row.id]: e.target.value }))}
                  />
                ) : (
                  <Input
                    aria-label={t("Translation of: {text}", { text: row.source })}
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
          <Save aria-hidden className="size-4" />{" "}{dirty ? t("Save {count} translations", { count: dirty }) : t("Save translations")}</Button>
        {data && pages > 1 && (
          <div className="ml-auto flex items-center gap-2 text-[0.85rem]">
            <IconButton label={t("Previous page")} icon={ChevronLeft} viewSafe disabled={page <= 1} onClick={() => change(() => setPage((p) => p - 1))} />
            <span>{t("Page {page} of {pages}", { page, pages })}
            </span>
            <IconButton label={t("Next page")} icon={ChevronRight} viewSafe disabled={page >= pages} onClick={() => change(() => setPage((p) => p + 1))} />
          </div>
        )}
      </div>
    </ReadOnlyFieldset>
  );
}

type SiteLook = { texts: Record<Locale, Record<string, string>> };

/** A built-in language's buttons, labels and fixed lines in the admin's own words (also edited on the page itself). */
function BuiltInTexts({ locale }: { locale: Locale }) {
  const t = useT();
  const { data, error, reload } = useApiData<SiteLook>("/api/admin/site-look");
  const own = data?.texts[locale];
  return (
    <Panel title={t("Interface texts: {language}", { language: LOCALE_LABELS[locale].native })} bodyClassName="p-5">
      {error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : !own ? (
        <p className="text-muted">{t("Loading…")}</p>
      ) : (
        <InterfaceTexts
          builtIn
          language={{ code: locale, baseLocale: locale, uiStrings: own }}
          onChanged={reload}
          send={(strings) => {
            // Only what changed: another admin may be rewording other texts on the page.
            const changes = Object.fromEntries([...new Set([...Object.keys(own), ...Object.keys(strings)])].filter((k) => (strings[k] ?? "") !== (own[k] ?? "")).map((k) => [k, strings[k] ?? null]));
            return api("/api/admin/site-look", { method: "PATCH", body: { texts: { [locale]: changes } } });
          }}
        />
      )}
    </Panel>
  );
}

const INTERFACE_PAGE = 60;

/** The website's own texts (menus, buttons, form labels, headings): the base language's, overridden. */
function InterfaceTexts({
  language,
  onChanged,
  builtIn = false,
  send = (uiStrings) => api(`/api/admin/languages/${language.code}`, { method: "PATCH", body: { uiStrings } }),
}: {
  language: Pick<AdminLanguage, "code" | "baseLocale" | "uiStrings">;
  onChanged: () => void;
  /** The website's own language: an empty box keeps its ready wording, so nothing counts as missing. */
  builtIn?: boolean;
  send?: (strings: Record<string, string>) => Promise<unknown>;
}) {
  const t = useT();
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
      await send(cleaned);
      toast({ tone: "success", title: t("Interface texts saved"), body: t("The website shows them within seconds.") });
      onChanged();
    } catch (err) {
      toast({ tone: "error", title: t("Could not save"), body: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <ReadOnlyFieldset>
      <div className="flex flex-wrap items-center gap-3">
        {builtIn ? (
          <span className="text-[0.85rem] text-muted">{t("Leave a box empty to keep the website's own wording.")}</span>
        ) : (
          <>
            <span className="text-[0.85rem] text-muted">
              {t("{done} of {count} translated", { done, count: base.length })}</span>
            <Toggle checked={onlyMissing} onChange={(v) => (setOnlyMissing(v), setPage(1))} label={t("Only not translated")} />
          </>
        )}
        <label className="relative ml-auto min-w-[14rem]">
          <span className="sr-only">{t("Search interface texts")}</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} placeholder={t("Search")} className="pl-9" onChange={(e) => (setQ(e.target.value), setPage(1))} />
        </label>
      </div>
      <p className="mt-3 text-[0.85rem] text-muted">{t("Keep anything in {braces} and tags such as {tag} as they are: the website fills them in.", { braces: "{{curly braces}}", tag: "<em>" })}</p>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {shown.map(([key, text]) => (
          <li key={key} className="grid gap-2 py-3 md:grid-cols-2 md:gap-5">
            <div>
              <p lang={language.baseLocale} className="text-[0.9rem] text-ink-soft">
                {text}
              </p>
              <p className="mt-0.5 font-mono text-[0.7rem] text-muted">{key}</p>
            </div>
            <Input aria-label={t("Translation of: {text}", { text })} lang={language.code} value={strings[key] ?? ""} onChange={(e) => setStrings((s) => ({ ...s, [key]: e.target.value }))} />
          </li>
        ))}
      </ul>
      <div className="sticky bottom-0 mt-4 flex flex-wrap items-center gap-3 bg-card py-3">
        <Button size="sm" onClick={save} loading={saving} disabled={!dirty}>
          <Save aria-hidden className="size-4" />{" "}{t("Save interface texts")}</Button>
        {pages > 1 && (
          <div className="ml-auto flex items-center gap-2 text-[0.85rem]">
            <IconButton label={t("Previous page")} icon={ChevronLeft} viewSafe disabled={page <= 1} onClick={() => setPage((p) => p - 1)} />
            <span>{t("Page {page} of {pages}", { page: Math.min(page, pages), pages })}
            </span>
            <IconButton label={t("Next page")} icon={ChevronRight} viewSafe disabled={page >= pages} onClick={() => setPage((p) => p + 1)} />
          </div>
        )}
      </div>
    </ReadOnlyFieldset>
  );
}

function Details({ language, onChanged }: { language: AdminLanguage; onChanged: () => void }) {
  const t = useT();
  const toast = useToast();
  const [form, setForm] = useState({ nativeName: language.nativeName, shortLabel: language.shortLabel, baseLocale: language.baseLocale });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.nativeName.trim() || !form.shortLabel.trim()) {
      setErrors({ ...(form.nativeName.trim() ? {} : { nativeName: t("Required.") }), ...(form.shortLabel.trim() ? {} : { shortLabel: t("Required.") }) });
      return;
    }
    setSaving(true);
    try {
      await api(`/api/admin/languages/${language.code}`, {
        method: "PATCH",
        body: { nativeName: form.nativeName.trim(), shortLabel: form.shortLabel.trim().toUpperCase(), baseLocale: form.baseLocale },
      });
      forgetEditorLanguages();
      toast({ tone: "success", title: t("Language saved"), body: form.nativeName.trim() });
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
        <Field label={t("Name in that language")} required error={errors.nativeName}>
          {(a) => <Input {...a} value={form.nativeName} maxLength={40} onChange={(e) => setForm((f) => ({ ...f, nativeName: e.target.value }))} />}
        </Field>
        <Field label={t("Short label")} required error={errors.shortLabel}>
          {(a) => <Input {...a} value={form.shortLabel} maxLength={4} onChange={(e) => setForm((f) => ({ ...f, shortLabel: e.target.value }))} />}
        </Field>
        <Field
          label={t("Start from")}
          error={errors.baseLocale}
          hint={t("Changing it keeps the interface translations, but content translations were matched to the old language's texts: press “Find texts on the website” again and translate the new ones.")}
        >
          {(a) => (
            <Select {...a} value={form.baseLocale} onChange={(e) => setForm((f) => ({ ...f, baseLocale: e.target.value as Locale }))}>
              {DISPLAY_ORDER.map((l) => (
                <option key={l} value={l}>
                  {t(BASE_NAMES[l])}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <p className="text-[0.85rem] text-muted">{t("The code (/{code}) can’t change: remove the language and add it again instead.", { code: language.code })}</p>
        <div>
          <Button type="submit" size="sm" loading={saving}>{t("Save")}</Button>
        </div>
      </ReadOnlyFieldset>
    </form>
  );
}
