"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { arrayMove } from "@dnd-kit/sortable";
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  BellRing,
  CalendarDays,
  CircleDot,
  CirclePause,
  Eye,
  EyeOff,
  Hash,
  Heading,
  ListChecks,
  ListCollapse,
  Lock,
  Mail,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  SquareCheck,
  Trash2,
  Type,
  X,
  type LucideIcon,
} from "lucide-react";
import { useReadOnly } from "@/components/admin/access";
import { BiField } from "@/components/admin/BiField";
import { DragHandleButton, LoadError } from "@/components/admin/parts";
import { SortableItem, SortableList } from "@/components/admin/SortableList";
import { IconButton, PageHeader, Panel } from "@/components/admin/ui";
import { RequestCard, RequestForm, type RequestService } from "@/components/request/RequestDialog";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import { I18nProvider } from "@/i18n/client";
import { UI_RESOURCES } from "@/i18n/resources";
import { api, errorMessage, type AdminFormField, type AdminRequestForm, type AdminRequestSettings, type ContactFieldOption, type ContactFieldType } from "@/lib/api";
import { cx } from "@/lib/format";
import type { PublicRequestField, PublicRequestSettings } from "@/lib/public-types";

/**
 * Admin › Inquiries › Request form: what the website's "Request a call" dialog asks (Fields) and how
 * it behaves (Settings: taking requests or paused, and its wording). Changes are made on a draft
 * beside a live preview of the real dialog, and go live together with Save (PUT
 * /api/admin/request-form; the API checks the same rules as here, modules/inquiries/request-form.ts).
 * Who is emailed about requests is chosen in Admin › Email notifications.
 */

type Lang = "ka" | "en" | "ru";
type AdminContactField = AdminFormField;

const TYPES: Record<ContactFieldType, { label: string; hint: string; icon: LucideIcon }> = {
  text: { label: "Short answer", hint: "One line, e.g. the plot's address", icon: Type },
  textarea: { label: "Paragraph", hint: "Several lines of free text", icon: AlignLeft },
  email: { label: "Email", hint: "Checked to look like an email address", icon: Mail },
  number: { label: "Number", hint: "e.g. plot size or number of floors", icon: Hash },
  phone: { label: "Phone number", hint: "e.g. a second number to call", icon: Phone },
  date: { label: "Date", hint: "e.g. a good day to call", icon: CalendarDays },
  select: { label: "Dropdown", hint: "Pick one from a compact list", icon: ListCollapse },
  radio: { label: "Single choice", hint: "Pick one; every choice is visible", icon: CircleDot },
  checkboxes: { label: "Checkboxes", hint: "Pick any number of choices", icon: ListChecks },
  checkbox: { label: "Yes/no box", hint: "One tick box, e.g. consent to be called", icon: SquareCheck },
  section: { label: "Section", hint: "A heading that groups the fields below it", icon: Heading },
};
const CUSTOM_TYPES: ContactFieldType[] = ["text", "textarea", "email", "phone", "number", "date", "select", "radio", "checkboxes", "checkbox", "section"];
const CHOICE_TYPES = new Set<ContactFieldType>(["select", "radio", "checkboxes"]);
const PLACEHOLDER_TYPES = new Set<ContactFieldType>(["text", "textarea", "number", "phone", "select", "email"]);
const BUILT_IN: Record<string, string> = { name: "Name", phone: "Phone number", service: "Service" };
/** Name and phone are always asked: the company calls back. */
const LOCKED = new Set(["name", "phone"]);
const MAX_FIELDS = 20;
const MAX_OPTIONS = 20;
const LANGS: { value: Lang; label: string; long: string }[] = [
  { value: "ka", label: "KA", long: "Georgian" },
  { value: "en", label: "EN", long: "English" },
  { value: "ru", label: "RU", long: "Russian" },
];

const isBuiltIn = (key: string) => key in BUILT_IN;
const pickText = (ka: string, en: string | null, ru: string | null, lang: Lang) => (lang === "ru" && ru ? ru : lang !== "ka" && en ? en : ka);
const randomId = (prefix: string) => `${prefix}${Math.random().toString(36).slice(2, 10)}`;

/** The draft as the website would show it in one language (the API's toPublicRequestFields). */
function toPublic(fields: AdminContactField[], lang: Lang): PublicRequestField[] {
  return fields
    .filter((f) => f.visible)
    .map((f) => ({
      key: f.key,
      type: f.type,
      label: pickText(f.labelKa, f.labelEn, f.labelRu, lang),
      placeholder: pickText(f.placeholderKa, f.placeholderEn, f.placeholderRu, lang),
      help: pickText(f.helpKa, f.helpEn, f.helpRu, lang),
      required: f.required,
      width: f.width,
      options: f.options.map((o) => ({ id: o.id, label: pickText(o.labelKa, o.labelEn, o.labelRu, lang) })),
    }));
}

const blankOption = (): ContactFieldOption => ({ id: randomId("o"), labelKa: "", labelEn: null, labelRu: null });

function blankField(type: ContactFieldType): AdminContactField {
  return {
    key: randomId("f_"),
    type,
    labelKa: "",
    labelEn: null,
    labelRu: null,
    placeholderKa: "",
    placeholderEn: null,
    placeholderRu: null,
    helpKa: "",
    helpEn: null,
    helpRu: null,
    required: false,
    visible: true,
    // The dialog is narrow: short answers may sit two to a row, the rest take the full width.
    width: type === "number" || type === "date" || type === "phone" ? "half" : "full",
    options: CHOICE_TYPES.has(type) ? [blankOption(), blankOption()] : [],
  };
}

/** Problems with one field, by input (the API's rules). */
function validateField(f: AdminContactField): Record<string, string> {
  const e: Record<string, string> = {};
  const over = (v: string | null, max: number) => (v ?? "").trim().length > max;
  if (!f.labelKa.trim()) e.labelKa = f.type === "section" ? "Add a heading." : "Add a label.";
  for (const [k, max] of [["labelKa", 120], ["labelEn", 120], ["labelRu", 120], ["placeholderKa", 150], ["placeholderEn", 150], ["placeholderRu", 150], ["helpKa", 300], ["helpEn", 300], ["helpRu", 300]] as const) {
    if (!e[k] && over(f[k], max)) e[k] = `At most ${max} characters.`;
  }
  if (CHOICE_TYPES.has(f.type) && f.key !== "service") {
    if (f.options.length === 0) e.options = "Add at least one choice.";
    else if (f.options.some((o) => !o.labelKa.trim())) e.options = "Every choice needs its Georgian text.";
    else if (f.options.some((o) => over(o.labelKa, 100) || over(o.labelEn, 100) || over(o.labelRu, 100))) e.options = "Each choice: at most 100 characters.";
  }
  return e;
}

/** The API's codes for a refused save, in words (paths like "fields.3.options" or "settings.submitEn"). */
const CODE_TEXT: Record<string, string> = {
  duplicate_key: "two fields share the same key",
  type_not_allowed: "this type isn't allowed for this field",
  always_required: "name and phone must stay visible and required",
  options_required: "it needs at least one choice",
  duplicate_option: "two choices share the same id",
  too_small: "a text is missing",
  too_big: "a text is too long",
};
const SETTING_NAME: Record<string, string> = {
  closed: "Paused notice",
  title: "Heading",
  intro: "Intro",
  submit: "Button text",
  note: "Note under the button",
  success: "Thank-you message",
};
function describeSaveError(error: unknown, fields: AdminContactField[]): string {
  const details = (error as { fieldErrors?: Record<string, { code: string }[]> }).fieldErrors ?? {};
  const lines = Object.entries(details).map(([path, issues]) => {
    const [root, second] = path.split(".");
    const what = issues.map((i) => CODE_TEXT[i.code] ?? i.code.replace(/_/g, " ")).join(", ");
    if (root === "settings" && second) {
      const name = SETTING_NAME[second.replace(/(Ka|En|Ru)$/, "")] ?? second;
      return `${name}: ${what}`;
    }
    const index = Number(second);
    const field = Number.isInteger(index) ? fields[index] : undefined;
    return field ? `“${field.labelKa || TYPES[field.type].label}”: ${what}` : what;
  });
  return [errorMessage(error), ...lines].join(" · ");
}

type Draft = { fields: AdminContactField[]; settings: AdminRequestSettings };
type Pane = "fields" | "settings";
type Screen = "form" | "sent" | "paused";

/** The wording the website shows in one language: exactly that language, or its own default (the API's toPublicRequestSettings). */
function toPublicSettings(s: AdminRequestSettings, lang: Lang, screen: Screen): PublicRequestSettings {
  const w = (k: WordingKey) => s[wkey(k, lang)] ?? "";
  return {
    accepting: screen !== "paused",
    closedMessage: w("closed"),
    title: w("title"),
    intro: w("intro"),
    submit: w("submit"),
    note: w("note"),
    success: w("success"),
  };
}

/** The visible services in one language: the service question's choices in the preview. */
function usePreviewServices(lang: Lang): RequestService[] {
  const [services, setServices] = useState<Partial<Record<Lang, RequestService[]>>>({});
  const loaded = services[lang];
  useEffect(() => {
    if (loaded) return;
    let live = true;
    api<{ items: { slug: string; title: string }[] }>(`/api/public/services?locale=${lang}`)
      .then((res) => live && setServices((s) => ({ ...s, [lang]: res.items.map((i) => ({ slug: i.slug, title: i.title })) })))
      .catch(() => live && setServices((s) => ({ ...s, [lang]: [] })));
    return () => {
      live = false;
    };
  }, [lang, loaded]);
  return loaded ?? [];
}

export function RequestFormAdmin() {
  const { data, error, reload, update } = useApiData<AdminRequestForm>("/api/admin/request-form");
  const readOnly = useReadOnly();
  const toast = useToast();
  /** Unsaved changes; null = showing what is saved. */
  const [draft, setDraft] = useState<Draft | null>(null);
  const saved: Draft | null = data ? { fields: data.fields, settings: data.settings } : null;
  const current = draft ?? saved;
  const fields = current?.fields ?? null;
  const fieldsDirty = !!draft && !!saved && JSON.stringify(draft.fields) !== JSON.stringify(saved.fields);
  const settingsDirty = !!draft && !!saved && JSON.stringify(draft.settings) !== JSON.stringify(saved.settings);
  const dirty = fieldsDirty || settingsDirty;
  const [editing, setEditing] = useState<{ field: AdminContactField; index: number | null; key: number } | null>(null);
  const [picking, setPicking] = useState(false);
  const [toDelete, setToDelete] = useState<number | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lang, setLang] = useState<Lang>("ka");
  const [pane, setPane] = useState<Pane>("fields");
  /** Small screens show the editor or the preview; large screens show both. */
  const [previewOnly, setPreviewOnly] = useState(false);
  /** What the preview shows; starts on the notice when the form is paused. */
  const [screen, setScreen] = useState<Screen | null>(null);
  const shownScreen: Screen = screen ?? (current && !current.settings.accepting ? "paused" : "form");
  const services = usePreviewServices(lang);

  // Leaving with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Growing to two columns shows the preview anyway: go back to the editor tab.
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 64rem)");
    const onChange = () => wide.matches && setPreviewOnly(false);
    wide.addEventListener("change", onChange);
    return () => wide.removeEventListener("change", onChange);
  }, []);

  const change = (next: Partial<Draft>) => {
    if (!current) return;
    setDraft({ ...current, ...next });
    setSaveError(null);
  };
  const changeFields = (next: AdminContactField[]) => change({ fields: next });
  const changeSettings = (changes: Partial<AdminRequestSettings>) => current && change({ settings: { ...current.settings, ...changes } });
  const move = (from: number, to: number) => fields && to >= 0 && to < fields.length && changeFields(arrayMove(fields, from, to));
  const patch = (index: number, changes: Partial<AdminContactField>) => fields && changeFields(fields.map((f, i) => (i === index ? { ...f, ...changes } : f)));

  async function save() {
    if (!current) return;
    setSaving(true);
    setSaveError(null);
    try {
      const result = await api<AdminRequestForm>("/api/admin/request-form", { method: "PUT", body: current });
      update(() => result);
      setDraft(null);
      toast({
        tone: "success",
        title: "Request form saved",
        body: result.settings.accepting ? "The website shows the new form within a few seconds." : "The form is paused: the website shows your notice within a few seconds.",
      });
    } catch (e) {
      setSaveError(describeSaveError(e, current.fields));
    } finally {
      setSaving(false);
    }
  }

  const preview = useMemo(() => (fields ? toPublic(fields, lang) : []), [fields, lang]);
  const previewSettings = current ? toPublicSettings(current.settings, lang, shownScreen) : null;
  const customCount = fields?.filter((f) => !isBuiltIn(f.key)).length ?? 0;
  const pausedLive = !!data && !data.settings.accepting;

  const tabs: { id: Pane | "preview"; label: string; dot: boolean }[] = [
    { id: "fields", label: `Fields${fields ? ` (${fields.length})` : ""}`, dot: fieldsDirty },
    { id: "settings", label: "Settings", dot: settingsDirty },
    { id: "preview", label: "Preview", dot: false },
  ];
  const activeTab = previewOnly ? "preview" : pane;

  return (
    <>
      <PageHeader
        title="Request form"
        description="Choose what the “Request a call” form on the website asks and what visitors read. Nothing changes on the website until you save."
        actions={
          <>
            {pane === "fields" && (
              <Button variant="ghost" size="sm" onClick={() => setConfirmReset(true)} disabled={!data}>
                <RotateCcw aria-hidden className="size-4" /> Original form
              </Button>
            )}
            <Button size="sm" onClick={() => void save()} loading={saving} disabled={!dirty}>
              Save changes
            </Button>
          </>
        }
      />

      {error ? (
        <Panel>
          <LoadError message={error.message} onRetry={reload} />
        </Panel>
      ) : !current || !fields ? (
        <div className="h-96 animate-pulse rounded-md bg-paper-2/50" aria-busy="true" />
      ) : (
        <>
          {pausedLive && (
            <div role="status" className="mb-5 flex flex-col gap-3 rounded-md border border-warn/30 bg-warn-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-start gap-2.5 text-[0.88rem] text-ink">
                <CirclePause aria-hidden className="mt-0.5 size-4 shrink-0 text-warn" />
                <span>
                  <span className="font-medium">The request form is paused.</span> Visitors see a notice instead of the form and can&apos;t send requests.
                </span>
              </p>
              {!readOnly && current.settings.accepting === false && (
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  onClick={() => {
                    changeSettings({ accepting: true });
                    setScreen("form");
                    setPane("settings");
                  }}
                >
                  Take requests again
                </Button>
              )}
            </div>
          )}

          <div role="tablist" aria-label="Request form" className="mb-4 grid w-full grid-cols-3 gap-1 bg-paper-2 p-1 lg:max-w-sm lg:grid-cols-2">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={activeTab === t.id}
                onClick={() => {
                  if (t.id === "preview") return setPreviewOnly(true);
                  setPane(t.id);
                  setPreviewOnly(false);
                }}
                className={cx(
                  "relative h-10 text-[0.88rem]",
                  t.id === "preview" && "lg:hidden",
                  activeTab === t.id ? "bg-card font-medium shadow-sm" : "text-muted hover:text-ink",
                )}
              >
                {t.label}
                {t.dot && <span className="ml-1.5 inline-block size-1.5 rounded-full bg-warn align-middle" aria-label="unsaved changes" />}
              </button>
            ))}
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            {/* ── Fields ── */}
            <div className={cx("min-w-0", (previewOnly || pane !== "fields") && "max-lg:hidden", pane !== "fields" && "lg:hidden")}>
              <Panel
                title="Fields"
                action={
                  !readOnly && (
                    <Button size="sm" variant="outline" onClick={() => setPicking(true)} disabled={fields.length >= MAX_FIELDS}>
                      <Plus aria-hidden className="size-4" /> Add field
                    </Button>
                  )
                }
              >
                <SortableList ids={fields.map((f) => f.key)} onMove={(from, to) => move(from, to)}>
                  <ol>
                    {fields.map((f, i) => (
                      <li key={f.key} className="border-b border-line last:border-0">
                        <SortableItem id={f.key}>
                          {(handle) => (
                            <FieldRow
                              field={f}
                              index={i}
                              count={fields.length}
                              handle={<DragHandleButton {...handle} label={`Drag to reorder ${f.labelKa}`} />}
                              onMove={move}
                              onToggle={() => patch(i, { visible: !f.visible })}
                              onEdit={() => setEditing({ field: f, index: i, key: Date.now() })}
                              onDelete={() => setToDelete(i)}
                            />
                          )}
                        </SortableItem>
                      </li>
                    ))}
                  </ol>
                </SortableList>
                {customCount === 0 && !readOnly && (
                  <button
                    type="button"
                    onClick={() => setPicking(true)}
                    className="m-4 flex w-[calc(100%-2rem)] items-center justify-center gap-2 border border-dashed border-line-strong px-4 py-5 text-[0.88rem] text-muted transition-colors hover:border-ink hover:text-ink"
                  >
                    <Plus aria-hidden className="size-4" /> Add your own question or a section
                  </button>
                )}
              </Panel>
              <p className="mt-3 text-[0.8rem] text-muted">
                <Lock aria-hidden className="mr-1 inline size-3.5 align-[-2px]" />
                Name and phone are always asked, so you can call back. The service&apos;s choices are your{" "}
                <Link href="/admin/services" className="underline underline-offset-2 hover:text-ink">
                  services
                </Link>
                . Standard fields can&apos;t be deleted, only hidden.
              </p>
            </div>

            {/* ── Settings ── */}
            <div className={cx("min-w-0", (previewOnly || pane !== "settings") && "max-lg:hidden", pane !== "settings" && "lg:hidden")}>
              <SettingsPane
                settings={current.settings}
                lang={lang}
                onLang={setLang}
                onChange={changeSettings}
                onScreen={setScreen}
                onDefaults={() => {
                  if (!data) return;
                  const d = data.defaults.settings;
                  const keys = (["closed", ...WORDING.map((w) => w.key)] as WordingKey[]).flatMap((key) => LANGS.map((l) => wkey(key, l.value)));
                  changeSettings(Object.fromEntries(keys.map((k) => [k, d[k]])) as Partial<AdminRequestSettings>);
                }}
              />
            </div>

            {/* ── Live preview ── */}
            <div className={cx("min-w-0 lg:sticky lg:top-24", !previewOnly && "max-lg:hidden")}>
              <Panel title="Preview" action={<LangSwitch value={lang} onChange={setLang} label="Preview language" />}>
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line bg-paper-2/60 px-5 py-2.5">
                  <p className="text-[0.8rem] text-muted">{dirty ? "Showing unsaved changes. " : ""}Nothing is sent from here.</p>
                  <div role="radiogroup" aria-label="Preview shows" className="inline-grid grid-cols-3 gap-0.5 bg-paper-2 p-0.5">
                    {(
                      [
                        ["form", "Form"],
                        ["sent", "Thank-you"],
                        ["paused", "Paused"],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={shownScreen === value}
                        onClick={() => setScreen(value)}
                        className={cx("h-7 px-2.5 text-[0.75rem]", shownScreen === value ? "bg-card font-semibold shadow-sm" : "text-muted hover:text-ink")}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                {/* The dialog as visitors see it: the website's dark card on the dimmed page. */}
                <div className="max-h-[calc(100dvh-14rem)] overflow-y-auto bg-[#0f0e0c] px-4 py-8 sm:px-8">
                  <I18nProvider locale={lang} resources={UI_RESOURCES[lang]}>
                    <div lang={lang} className="mx-auto w-full max-w-[30rem]">
                      <RequestCard settings={previewSettings} className="max-h-none">
                        <RequestForm
                          key={`${lang}-${services.length}`}
                          services={services}
                          fields={preview}
                          settings={previewSettings ?? undefined}
                          preview={{
                            sent: shownScreen === "sent",
                            onSubmit: () => {
                              setScreen("sent");
                              toast({ tone: "info", title: "The form is filled in correctly", body: "This is what visitors see after sending." });
                            },
                            onAgain: () => setScreen("form"),
                          }}
                        />
                      </RequestCard>
                    </div>
                  </I18nProvider>
                </div>
              </Panel>
            </div>
          </div>

          {/* Unsaved changes stay in view at the bottom of the screen. */}
          {dirty && !readOnly && (
            <div className="sticky bottom-4 z-20 mt-6 flex flex-col gap-3 rounded-md border border-line bg-card px-4 py-3 shadow-lg sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 text-[0.88rem]">
                <p className="font-medium">You have unsaved changes</p>
                {saveError ? (
                  <p role="alert" className="mt-0.5 text-[0.82rem] text-danger">
                    {saveError}
                  </p>
                ) : (
                  <p className="mt-0.5 text-[0.82rem] text-muted">The website keeps the current form until you save.</p>
                )}
              </div>
              <div className="flex shrink-0 gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDraft(null);
                    setSaveError(null);
                    setScreen(null);
                  }}
                >
                  Discard
                </Button>
                <Button size="sm" loading={saving} onClick={() => void save()}>
                  Save changes
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <TypePicker
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(type) => {
          setPicking(false);
          setEditing({ field: blankField(type), index: null, key: Date.now() });
        }}
      />
      {editing && (
        <FieldEditor
          key={editing.key}
          initial={editing.field}
          isNew={editing.index === null}
          onClose={() => setEditing(null)}
          onApply={(field) => {
            if (!fields) return;
            changeFields(editing.index === null ? [...fields, field] : fields.map((f, i) => (i === editing.index ? field : f)));
            setEditing(null);
          }}
        />
      )}
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        title={`Delete “${toDelete !== null ? (fields?.[toDelete]?.labelKa ?? "") : ""}”?`}
        description="It disappears from the form when you save. Requests that were already sent keep their answers."
        confirmLabel="Delete field"
        onConfirm={() => {
          if (fields && toDelete !== null) changeFields(fields.filter((_, i) => i !== toDelete));
          setToDelete(null);
        }}
      />
      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Start over with the original fields?"
        description="Your own fields are removed and the standard ones get their original wording. Settings stay as they are. Nothing changes on the website until you save."
        confirmLabel="Use the original fields"
        onConfirm={() => {
          if (data) changeFields(data.defaults.fields);
          setConfirmReset(false);
        }}
      />
    </>
  );
}

// ── Settings ───────────────────────────────────────────────────────────────────────────────────

type WordingKey = "closed" | "title" | "intro" | "submit" | "note" | "success";
const SUFFIX = { ka: "Ka", en: "En", ru: "Ru" } as const satisfies Record<Lang, string>;
/** The setting holding one wording in one language, e.g. submitEn. */
const wkey = (k: WordingKey, l: Lang) => `${k}${SUFFIX[l]}` as const;
type RequestCopy = (typeof UI_RESOURCES)["en"]["common"]["request"];
/** The form's own wording; `fallback` is what the website shows when it is left empty. */
const WORDING: { key: Exclude<WordingKey, "closed">; label: string; hint?: string; max: number; rows?: number; screen: Screen; fallback: (r: RequestCopy) => string }[] = [
  { key: "title", label: "Heading", max: 60, screen: "form", fallback: (r) => r.title },
  { key: "intro", label: "Intro under the heading", hint: "Optional, e.g. how soon you call back.", max: 300, rows: 2, screen: "form", fallback: () => "No intro" },
  { key: "submit", label: "Button", max: 40, screen: "form", fallback: (r) => r.send },
  { key: "note", label: "Note under the button", hint: "Optional, e.g. how you use their details.", max: 300, rows: 2, screen: "form", fallback: () => "No note" },
  { key: "success", label: "Thank-you message", hint: "{name} becomes the visitor's first name.", max: 300, rows: 3, screen: "sent", fallback: (r) => r.sent },
];

function SettingsPane({
  settings: s,
  lang,
  onLang,
  onChange,
  onScreen,
  onDefaults,
}: {
  settings: AdminRequestSettings;
  lang: Lang;
  onLang: (l: Lang) => void;
  onChange: (changes: Partial<AdminRequestSettings>) => void;
  onScreen: (screen: Screen) => void;
  onDefaults: () => void;
}) {
  const readOnly = useReadOnly();
  const copy = UI_RESOURCES[lang].common.request;
  const word = (k: WordingKey) => s[wkey(k, lang)];
  const setWord = (k: WordingKey, v: string) => onChange({ [wkey(k, lang)]: v.trim() ? v : null } as Partial<AdminRequestSettings>);
  /** Languages with any wording of their own (a dot on their switch). */
  const customised = new Set(LANGS.filter((l) => WORDING.some(({ key }) => s[wkey(key, l.value)])).map((l) => l.value));
  const anyWording = customised.size > 0;
  const closedMax = 400;

  return (
    <div className="grid min-w-0 gap-6">
      <Panel title="Taking requests" bodyClassName="grid gap-5 p-5">
        <Toggle
          checked={s.accepting}
          onChange={(accepting) => {
            onChange({ accepting });
            onScreen(accepting ? "form" : "paused");
          }}
          disabled={readOnly}
          label="Accept call requests from the website"
          description="Turn off to pause the form, e.g. over the holidays. Visitors then see a notice instead of the form, and nothing can be sent."
        />
        <div className={cx("grid gap-1.5 border-l-2 pl-4 transition-opacity", s.accepting ? "border-line opacity-70" : "border-warn")}>
          <LangLabel label="Notice while paused" lang={lang} onLang={onLang} customised={new Set(LANGS.filter((l) => s[wkey("closed", l.value)]).map((l) => l.value))} />
          <Textarea
            aria-label={`Notice while paused, ${LANGS.find((l) => l.value === lang)!.long}`}
            lang={lang}
            rows={3}
            maxLength={closedMax}
            value={word("closed") ?? ""}
            readOnly={readOnly}
            placeholder={copy.closed}
            onFocus={() => onScreen("paused")}
            onChange={(e) => setWord("closed", e.target.value)}
          />
          <p className="text-[0.8rem] text-muted">
            {word("closed") ? `${word("closed")!.length}/${closedMax}` : "Empty: the standard notice shown in grey is used."} Mention when you&apos;ll be back, or another way to reach you.
          </p>
        </div>
      </Panel>

      <Panel title="Email notifications" bodyClassName="p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2.5 text-[0.86rem] text-ink-soft">
            <BellRing aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
            <span>Who is emailed about each call request, and which other emails each address gets, is chosen in one place.</span>
          </p>
          <Link
            href="/admin/email-notifications"
            className="inline-flex h-9 shrink-0 items-center justify-center border border-line-strong px-3.5 text-[0.84rem] font-medium transition-colors hover:border-ink"
          >
            Email notifications
          </Link>
        </div>
      </Panel>

      <Panel
        title="Wording"
        action={
          anyWording &&
          !readOnly && (
            <Button size="sm" variant="ghost" onClick={onDefaults}>
              <RotateCcw aria-hidden className="size-4" /> Standard wording
            </Button>
          )
        }
        bodyClassName="grid gap-5 p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-xs text-[0.82rem] text-muted">Leave a box empty to keep the standard text, shown in grey. Each language is set on its own.</p>
          <LangSwitch value={lang} onChange={onLang} label="Wording language" customised={customised} />
        </div>
        {WORDING.map(({ key, label, hint, max, rows, screen, fallback }) => {
          const value = word(key) ?? "";
          const common = {
            lang,
            readOnly,
            maxLength: max,
            value,
            placeholder: fallback(copy),
            onFocus: () => onScreen(screen),
            onChange: (e: { target: { value: string } }) => setWord(key, e.target.value),
          };
          return (
            <Field key={key} label={label} hint={[hint, value ? `${value.length}/${max}` : "Standard text"].filter(Boolean).join(" · ")}>
              {(a) => (rows ? <Textarea {...a} {...common} rows={rows} /> : <Input {...a} {...common} />)}
            </Field>
          );
        })}
      </Panel>
    </div>
  );
}

/** KA / EN / RU, as radio buttons; a dot marks languages with wording of their own. */
function LangSwitch({ value, onChange, label, customised }: { value: Lang; onChange: (l: Lang) => void; label: string; customised?: Set<Lang> }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-grid shrink-0 grid-cols-3 gap-0.5 self-start bg-paper-2 p-0.5">
      {LANGS.map((l) => (
        <button
          key={l.value}
          type="button"
          role="radio"
          aria-checked={value === l.value}
          aria-label={customised?.has(l.value) ? `${l.long}, has its own wording` : l.long}
          title={l.long}
          onClick={() => onChange(l.value)}
          className={cx("relative h-7 px-2.5 text-[0.75rem] tracking-[0.04em]", value === l.value ? "bg-card font-semibold shadow-sm" : "text-muted hover:text-ink")}
        >
          {l.label}
          {customised?.has(l.value) && <span aria-hidden className="absolute top-1 right-1 size-1 rounded-full bg-ok" />}
        </button>
      ))}
    </div>
  );
}

/** A label with the language switch beside it, for a single text edited one language at a time. */
function LangLabel({ label, lang, onLang, customised }: { label: string; lang: Lang; onLang: (l: Lang) => void; customised: Set<Lang> }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[0.82rem] font-medium text-ink-soft">{label}</span>
      <LangSwitch value={lang} onChange={onLang} label={`${label}: language`} customised={customised} />
    </div>
  );
}

function FieldRow({
  field: f,
  index,
  count,
  handle,
  onMove,
  onToggle,
  onEdit,
  onDelete,
}: {
  field: AdminContactField;
  index: number;
  count: number;
  handle: ReactNode;
  onMove: (from: number, to: number) => void;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const builtIn = isBuiltIn(f.key);
  const locked = LOCKED.has(f.key);
  const section = f.type === "section";
  const Icon = TYPES[f.type].icon;
  const meta = section
    ? "Section heading"
    : [TYPES[f.type].label, f.required ? "Required" : "Optional", f.width === "full" ? "Full width" : "Half width", f.key === "service" ? "Your services" : CHOICE_TYPES.has(f.type) ? `${f.options.length} choice${f.options.length === 1 ? "" : "s"}` : ""]
        .filter(Boolean)
        .join(" · ");
  return (
    <div className={cx("flex items-center gap-2 px-2 py-2.5 sm:gap-3 sm:px-3", section ? "bg-paper-2/70" : "bg-card", !f.visible && "bg-paper/50")}>
      {handle}
      <span className={cx("grid size-9 shrink-0 place-items-center border border-line", section ? "bg-card" : "bg-paper-2/60", !f.visible && "opacity-50")}>
        <Icon aria-hidden className="size-4 text-ink-soft" />
      </span>
      <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left">
        <span className={cx("block truncate text-[0.92rem]", section ? "font-semibold" : "font-medium", !f.visible && "text-muted")}>
          {f.labelKa || <span className="text-muted italic">Untitled</span>}
          {f.required && !section && (
            <span aria-hidden className="ml-0.5 text-muted">
              *
            </span>
          )}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[0.78rem] text-muted">
          <span className="truncate">{meta}</span>
          {builtIn && <span className="rounded-full bg-paper-2 px-2 py-px text-[0.68rem]">Standard</span>}
          {!f.visible && <span className="rounded-full bg-paper-2 px-2 py-px text-[0.68rem]">Hidden</span>}
          {!f.labelEn && <span className="rounded-full bg-warn-soft px-2 py-px text-[0.68rem] text-warn">No English</span>}
          {!f.labelRu && <span className="rounded-full bg-warn-soft px-2 py-px text-[0.68rem] text-warn">No Russian</span>}
        </span>
      </button>
      <div className="flex shrink-0 items-center">
        <span className="max-sm:hidden">
          <IconButton label={`Move ${f.labelKa} up`} icon={ArrowUp} disabled={index === 0} onClick={() => onMove(index, index - 1)} />
        </span>
        <span className="max-sm:hidden">
          <IconButton label={`Move ${f.labelKa} down`} icon={ArrowDown} disabled={index === count - 1} onClick={() => onMove(index, index + 1)} />
        </span>
        <IconButton
          label={locked ? `${f.labelKa} is always shown` : f.visible ? `Hide ${f.labelKa}` : `Show ${f.labelKa}`}
          icon={f.visible ? Eye : EyeOff}
          disabled={locked}
          onClick={onToggle}
        />
        <IconButton viewSafe label={`Edit ${f.labelKa}`} icon={Pencil} onClick={onEdit} />
        {builtIn ? (
          <span className="grid size-9 place-items-center text-muted/60" title="Standard field: hide it instead of deleting">
            <Lock aria-hidden className="size-3.5" />
            <span className="sr-only">Standard field, can&apos;t be deleted</span>
          </span>
        ) : (
          <IconButton label={`Delete ${f.labelKa}`} icon={Trash2} tone="danger" onClick={onDelete} />
        )}
      </div>
    </div>
  );
}

function TypePicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (type: ContactFieldType) => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Add a field" description="Choose what kind of answer you need. You can change the wording right after." size="lg">
      <div className="grid gap-2 sm:grid-cols-2">
        {CUSTOM_TYPES.map((type) => {
          const { label, hint, icon: Icon } = TYPES[type];
          return (
            <button
              key={type}
              type="button"
              onClick={() => onPick(type)}
              className={cx(
                "group flex items-start gap-3 border border-line p-3.5 text-left transition-colors hover:border-ink focus-visible:border-ink",
                type === "section" && "sm:col-span-2 bg-paper-2/50",
              )}
            >
              <span className="grid size-10 shrink-0 place-items-center border border-line bg-paper-2/60 transition-colors group-hover:border-ink group-hover:bg-ink group-hover:text-paper">
                <Icon aria-hidden className="size-[1.15rem]" />
              </span>
              <span className="min-w-0">
                <span className="block text-[0.92rem] font-medium">{label}</span>
                <span className="mt-0.5 block text-[0.8rem] text-muted">{hint}</span>
              </span>
            </button>
          );
        })}
      </div>
    </Dialog>
  );
}

function FieldEditor({
  initial,
  isNew,
  onClose,
  onApply,
}: {
  initial: AdminContactField;
  isNew: boolean;
  onClose: () => void;
  onApply: (field: AdminContactField) => void;
}) {
  const readOnly = useReadOnly();
  const [f, setF] = useState(initial);
  const [show, setShow] = useState(false);
  const builtIn = isBuiltIn(f.key);
  const locked = LOCKED.has(f.key);
  const section = f.type === "section";
  const choice = CHOICE_TYPES.has(f.type);
  const errors = validateField(f);
  const err = (k: string) => (show ? errors[k] : undefined);
  const set = <K extends keyof AdminContactField>(k: K, v: AdminContactField[K]) => setF((x) => ({ ...x, [k]: v }));
  const text = (v: string) => (v.trim() ? v : null);

  function changeType(type: ContactFieldType) {
    setF((x) => ({
      ...x,
      type,
      required: type === "section" ? false : x.required,
      width: type === "section" ? "full" : x.width,
      // Choices carry over between the three choice types; other types start without.
      options: CHOICE_TYPES.has(type) ? (x.options.length ? x.options : [blankOption(), blankOption()]) : [],
    }));
  }

  function apply() {
    setShow(true);
    if (Object.keys(errors).length) return;
    onApply(f);
  }

  const labelName = section ? "Heading" : f.type === "checkbox" ? "Text beside the box" : "Label";
  const placeholderHint: Partial<Record<ContactFieldType, string>> = {
    select: "Shown before a choice is made, e.g. “Choose a service”.",
    textarea: "Example text in the empty box, e.g. a question that helps people write.",
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={isNew ? `New field: ${TYPES[f.type].label}` : `Edit ${builtIn ? `“${BUILT_IN[f.key]}”` : "field"}`}
      description={
        locked
          ? "A standard field. You can change its wording; it is always shown and required, because you call back on it."
          : builtIn
            ? "A standard field. You can change its wording, make it optional or hide it, but not delete it."
            : undefined
      }
      size="lg"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            {readOnly ? "Close" : "Cancel"}
          </Button>
          {!readOnly && (
            <Button size="sm" onClick={apply}>
              {isNew ? "Add to form" : "Apply"}
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-5">
        {!builtIn ? (
          <Field label="Type">
            {(a) => (
              <Select {...a} value={f.type} onChange={(e) => changeType(e.target.value as ContactFieldType)}>
                {CUSTOM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TYPES[t].label}: {TYPES[t].hint}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : (
          f.key === "service" && (
            <p className="border-l-2 border-gold bg-paper-2/60 px-3.5 py-2.5 text-[0.84rem] text-ink-soft">
              A dropdown of your visible services, in the visitor&apos;s language. Change the choices in{" "}
              <Link href="/admin/services" className="underline underline-offset-2 hover:text-ink">
                Admin › Services
              </Link>
              .
            </p>
          )
        )}

        <BiField
          label={labelName}
          required
          maxLength={120}
          ka={f.labelKa}
          en={f.labelEn ?? ""}
          ru={f.labelRu ?? ""}
          onKa={(v) => set("labelKa", v)}
          onEn={(v) => set("labelEn", text(v))}
          onRu={(v) => set("labelRu", text(v))}
          errorKa={err("labelKa")}
          errorEn={err("labelEn")}
          errorRu={err("labelRu")}
        />

        {PLACEHOLDER_TYPES.has(f.type) && (
          <BiField
            label="Placeholder"
            hint={placeholderHint[f.type] ?? "Optional example text shown in the empty box."}
            maxLength={150}
            ka={f.placeholderKa}
            en={f.placeholderEn ?? ""}
            ru={f.placeholderRu ?? ""}
            onKa={(v) => set("placeholderKa", v)}
            onEn={(v) => set("placeholderEn", text(v))}
            onRu={(v) => set("placeholderRu", text(v))}
            errorKa={err("placeholderKa")}
            errorEn={err("placeholderEn")}
            errorRu={err("placeholderRu")}
          />
        )}

        {choice && f.key !== "service" && (
          <OptionsEditor options={f.options} onChange={(options) => set("options", options)} error={err("options")} />
        )}

        <BiField
          label={section ? "Description" : "Help text"}
          hint={section ? "Optional. A sentence under the heading." : "Optional. Shown under the field."}
          multiline
          rows={2}
          maxLength={300}
          ka={f.helpKa}
          en={f.helpEn ?? ""}
          ru={f.helpRu ?? ""}
          onKa={(v) => set("helpKa", v)}
          onEn={(v) => set("helpEn", text(v))}
          onRu={(v) => set("helpRu", text(v))}
          errorKa={err("helpKa")}
          errorEn={err("helpEn")}
          errorRu={err("helpRu")}
        />

        <div className="grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
          {!section && (
            <Toggle
              checked={f.required}
              onChange={(v) => set("required", v)}
              disabled={locked}
              label="Required"
              description={locked ? "Always required." : f.type === "checkbox" ? "The box must be ticked to send." : "The form can't be sent without it."}
            />
          )}
          <Toggle
            checked={f.visible}
            onChange={(v) => set("visible", v)}
            disabled={locked}
            label="Shown on the website"
            description={locked ? "Always shown." : "Hidden fields keep their settings for later."}
          />
          {!section && (
            <Segmented
              label="Width"
              className="sm:col-span-2"
              value={f.width}
              onChange={(v) => set("width", v as AdminContactField["width"])}
              options={[
                { value: "half", label: "Half: two side by side on wider screens" },
                { value: "full", label: "Full width" },
              ]}
            />
          )}
        </div>
      </div>
    </Dialog>
  );
}

/** The choices of a dropdown, single choice or checkboxes field, in three languages. */
function OptionsEditor({ options, onChange, error }: { options: ContactFieldOption[]; onChange: (o: ContactFieldOption[]) => void; error?: string }) {
  const set = (i: number, changes: Partial<ContactFieldOption>) => onChange(options.map((o, j) => (j === i ? { ...o, ...changes } : o)));
  const orNull = (v: string) => (v.trim() ? v : null);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[0.82rem] font-medium text-ink-soft">
          Choices <span className="text-muted">*</span>
        </p>
        <span className="t-meta text-muted">
          {options.length}/{MAX_OPTIONS}
        </span>
      </div>
      <div className="mt-2 hidden grid-cols-[1.5rem_1fr_1fr_1fr_5.5rem] gap-2 px-3 text-[0.72rem] tracking-[0.04em] text-muted uppercase sm:grid">
        <span />
        <span>Georgian *</span>
        <span>English</span>
        <span>Russian</span>
        <span />
      </div>
      <ol className={cx("mt-1 divide-y divide-line border", error ? "border-danger" : "border-line")}>
        {options.map((o, i) => (
          <li key={o.id} className="grid grid-cols-[1.5rem_1fr_auto] items-center gap-2 p-2.5 sm:grid-cols-[1.5rem_1fr_1fr_1fr_5.5rem] sm:px-3">
            <span className="t-meta text-center text-muted tabular-nums">{i + 1}</span>
            <div className="col-span-1 grid gap-2 max-sm:col-start-2 sm:contents">
              <Input aria-label={`Choice ${i + 1}, Georgian`} placeholder="Georgian *" value={o.labelKa} maxLength={100} onChange={(e) => set(i, { labelKa: e.target.value })} className="h-9 text-[0.88rem]" />
              <Input aria-label={`Choice ${i + 1}, English`} placeholder="English" value={o.labelEn ?? ""} maxLength={100} onChange={(e) => set(i, { labelEn: orNull(e.target.value) })} className="h-9 text-[0.88rem]" />
              <Input aria-label={`Choice ${i + 1}, Russian`} placeholder="Russian" value={o.labelRu ?? ""} maxLength={100} onChange={(e) => set(i, { labelRu: orNull(e.target.value) })} className="h-9 text-[0.88rem]" />
            </div>
            <div className="flex items-center justify-end self-start max-sm:flex-col sm:self-center">
              <IconButton label={`Move choice ${i + 1} up`} icon={ArrowUp} disabled={i === 0} onClick={() => onChange(arrayMove(options, i, i - 1))} />
              <span className="max-sm:hidden">
                <IconButton label={`Move choice ${i + 1} down`} icon={ArrowDown} disabled={i === options.length - 1} onClick={() => onChange(arrayMove(options, i, i + 1))} />
              </span>
              <IconButton label={`Remove choice ${i + 1}`} icon={X} tone="danger" disabled={options.length <= 1} onClick={() => onChange(options.filter((_, j) => j !== i))} />
            </div>
          </li>
        ))}
      </ol>
      {error && (
        <p role="alert" className="mt-1.5 text-[0.8rem] text-danger">
          {error}
        </p>
      )}
      <Button type="button" variant="outline" size="sm" className="mt-3" disabled={options.length >= MAX_OPTIONS} onClick={() => onChange([...options, blankOption()])}>
        <Plus aria-hidden className="size-4" /> Add choice
      </Button>
    </div>
  );
}

/** A small set of mutually exclusive buttons (radio semantics). */
function Segmented({ label, value, options, onChange, className }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void; className?: string }) {
  return (
    <div className={className}>
      <p className="mb-1.5 text-[0.82rem] font-medium text-ink-soft" id={`seg-${label}`}>
        {label}
      </p>
      <div role="radiogroup" aria-labelledby={`seg-${label}`} className="grid gap-1 bg-paper-2 p-1 sm:inline-grid sm:grid-flow-col">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cx("min-h-9 px-3.5 text-[0.84rem]", value === o.value ? "bg-card font-medium shadow-sm" : "text-muted hover:text-ink")}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
