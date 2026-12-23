"use client";

import { useEffect, useState, type ReactNode } from "react";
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
import { languageName, Translations, useDrafts, useTranslationDrafts, useTranslationRows } from "@/components/admin/Translations";
import { TextWith, useT } from "@/components/admin/i18n";
import { dirOf } from "@/i18n/config";
import { withOverrides, withPluralForms, type UIResources } from "@/i18n/resources";
import { baseText, type TranslationDrafts } from "@/lib/translation-drafts";
import { msg, type Translate } from "@/i18n/admin";

/**
 * Admin › Inquiries › Request form: what the website's "Request a call" dialog asks (Fields) and how
 * it behaves (Settings: taking requests or paused, and its wording). Changes are made on a draft
 * beside a live preview of the real dialog, and go live together with Save (PUT
 * /api/admin/request-form; the API checks the same rules as here, modules/inquiries/request-form.ts).
 * Who is emailed about requests is chosen in Admin › Email notifications.
 */

type Lang = "ka" | "en" | "ru";
/** A built-in language, or the code of one added to the website (Hebrew). */
type AnyLang = Lang | (string & {});
type AdminContactField = AdminFormField;

const TYPES: Record<ContactFieldType, { label: string; hint: string; icon: LucideIcon }> = {
  text: { label: msg("Short answer"), hint: msg("One line, e.g. the plot's address"), icon: Type },
  textarea: { label: msg("Paragraph"), hint: msg("Several lines of free text"), icon: AlignLeft },
  email: { label: msg("Email"), hint: msg("Checked to look like an email address"), icon: Mail },
  number: { label: msg("Number"), hint: msg("e.g. plot size or number of floors"), icon: Hash },
  phone: { label: msg("Phone number"), hint: msg("e.g. a second number to call"), icon: Phone },
  date: { label: msg("Date"), hint: msg("e.g. a good day to call"), icon: CalendarDays },
  select: { label: msg("Dropdown"), hint: msg("Pick one from a compact list"), icon: ListCollapse },
  radio: { label: msg("Single choice"), hint: msg("Pick one; every choice is visible"), icon: CircleDot },
  checkboxes: { label: msg("Checkboxes"), hint: msg("Pick any number of choices"), icon: ListChecks },
  checkbox: { label: msg("Yes/no box"), hint: msg("One tick box, e.g. consent to be called"), icon: SquareCheck },
  section: { label: msg("Section"), hint: msg("A heading that groups the fields below it"), icon: Heading },
};
const CUSTOM_TYPES: ContactFieldType[] = ["text", "textarea", "email", "phone", "number", "date", "select", "radio", "checkboxes", "checkbox", "section"];
const CHOICE_TYPES = new Set<ContactFieldType>(["select", "radio", "checkboxes"]);
const PLACEHOLDER_TYPES = new Set<ContactFieldType>(["text", "textarea", "number", "phone", "select", "email"]);
const BUILT_IN: Record<string, string> = { name: msg("Name"), phone: msg("Phone number"), service: msg("Service") };
/** Name and phone are always asked: the company calls back. */
const LOCKED = new Set(["name", "phone"]);
const MAX_FIELDS = 20;
const MAX_OPTIONS = 20;
const LANGS: { value: Lang; label: string; long: string }[] = [
  { value: "ka", label: "KA", long: msg("Georgian") },
  { value: "en", label: "EN", long: msg("English") },
  { value: "ru", label: "RU", long: msg("Russian") },
];

const isBuiltIn = (key: string) => key in BUILT_IN;
const isBuiltInLang = (lang: AnyLang): lang is Lang => LANGS.some((l) => l.value === lang);
/** The built-in language an added one starts from. */
const baseLang = (lang: AnyLang, drafts: TranslationDrafts | null): Lang => (isBuiltInLang(lang) ? lang : (drafts?.languages.find((l) => l.code === lang)?.baseLocale ?? "en"));
/** One text as the website shows it in `lang`: with the built-in languages' fallbacks, or translated. */
function pickText(ka: string, en: string | null, ru: string | null, lang: AnyLang, drafts: TranslationDrafts): string {
  if (isBuiltInLang(lang)) return lang === "ru" && ru ? ru : lang !== "ka" && en ? en : ka;
  const base = baseText(baseLang(lang, drafts), { ka, en: en ?? "", ru: ru ?? "" });
  return base === null ? "" : ((drafts.get(lang, base) as string | null) ?? base);
}
/** Every language's switch: the built-in three, then the added ones. */
function useLangOptions(): { value: AnyLang; label: string; long: string }[] {
  const t = useT();
  const drafts = useDrafts();
  return [...LANGS.map((l) => ({ ...l, long: t(l.long) })), ...(drafts?.languages ?? []).map((l) => ({ value: l.code, label: l.shortLabel, long: languageName(l, t) }))];
}
const randomId = (prefix: string) => `${prefix}${Math.random().toString(36).slice(2, 10)}`;

/** The draft as the website would show it in one language (the API's toPublicRequestFields). */
function toPublic(fields: AdminContactField[], lang: AnyLang, drafts: TranslationDrafts): PublicRequestField[] {
  return fields
    .filter((f) => f.visible)
    .map((f) => ({
      key: f.key,
      type: f.type,
      label: pickText(f.labelKa, f.labelEn, f.labelRu, lang, drafts),
      placeholder: pickText(f.placeholderKa, f.placeholderEn, f.placeholderRu, lang, drafts),
      help: pickText(f.helpKa, f.helpEn, f.helpRu, lang, drafts),
      required: f.required,
      width: f.width,
      options: f.options.map((o) => ({ id: o.id, label: pickText(o.labelKa, o.labelEn, o.labelRu, lang, drafts) })),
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
function validateField(f: AdminContactField, t: Translate): Record<string, string> {
  const e: Record<string, string> = {};
  const over = (v: string | null, max: number) => (v ?? "").trim().length > max;
  if (!f.labelKa.trim()) e.labelKa = f.type === "section" ? t("Add a heading.") : t("Add a label.");
  for (const [k, max] of [["labelKa", 120], ["labelEn", 120], ["labelRu", 120], ["placeholderKa", 150], ["placeholderEn", 150], ["placeholderRu", 150], ["helpKa", 300], ["helpEn", 300], ["helpRu", 300]] as const) {
    if (!e[k] && over(f[k], max)) e[k] = t("At most {max} characters.", { max });
  }
  if (CHOICE_TYPES.has(f.type) && f.key !== "service") {
    if (f.options.length === 0) e.options = t("Add at least one choice.");
    else if (f.options.some((o) => !o.labelKa.trim())) e.options = t("Every choice needs its Georgian text.");
    else if (f.options.some((o) => over(o.labelKa, 100) || over(o.labelEn, 100) || over(o.labelRu, 100))) e.options = t("Each choice: at most 100 characters.");
  }
  return e;
}

/** The API's codes for a refused save, in words (paths like "fields.3.options" or "settings.submitEn"). */
const CODE_TEXT: Record<string, string> = {
  duplicate_key: msg("two fields share the same key"),
  type_not_allowed: msg("this type isn't allowed for this field"),
  always_required: msg("name and phone must stay visible and required"),
  options_required: msg("it needs at least one choice"),
  duplicate_option: msg("two choices share the same id"),
  too_small: msg("a text is missing"),
  too_big: msg("a text is too long"),
};
const SETTING_NAME: Record<string, string> = {
  closed: msg("Paused notice"),
  title: msg("Heading"),
  intro: msg("Intro"),
  submit: msg("Button text"),
  note: msg("Note under the button"),
  success: msg("Thank-you message"),
};
function describeSaveError(error: unknown, fields: AdminContactField[], t: Translate): string {
  const details = (error as { fieldErrors?: Record<string, { code: string }[]> }).fieldErrors ?? {};
  const lines = Object.entries(details).map(([path, issues]) => {
    const [root, second] = path.split(".");
    const what = issues.map((i) => t(CODE_TEXT[i.code] ?? i.code.replace(/_/g, " "))).join(", ");
    if (root === "settings" && second) {
      const name = t(SETTING_NAME[second.replace(/(Ka|En|Ru)$/, "")] ?? second);
      return `${name}: ${what}`;
    }
    const index = Number(second);
    const field = Number.isInteger(index) ? fields[index] : undefined;
    return field ? `“${field.labelKa || t(TYPES[field.type].label)}”: ${what}` : what;
  });
  return [errorMessage(error), ...lines].join(" · ");
}

type Draft = { fields: AdminContactField[]; settings: AdminRequestSettings };
type Pane = "fields" | "settings";
type Screen = "form" | "sent" | "paused";

/** The wording the website shows in one language: exactly that language, or its own default (the API's toPublicRequestSettings). */
function toPublicSettings(s: AdminRequestSettings, lang: AnyLang, screen: Screen, drafts: TranslationDrafts): PublicRequestSettings {
  const w = (k: WordingKey) => wordingIn(s, k, lang, drafts) || s[wkey(k, baseLang(lang, drafts))] || "";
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

/** The website's own interface texts in the preview's language; an added language's are loaded. */
function usePreviewResources(lang: AnyLang, base: Lang): UIResources {
  const [added, setAdded] = useState<Record<string, UIResources>>({});
  const missing = !isBuiltInLang(lang) && !added[lang];
  useEffect(() => {
    if (!missing) return;
    let live = true;
    api<{ uiStrings: Record<string, string> }>(`/api/public/languages/${lang}`).then(
      (l) => live && setAdded((a) => ({ ...a, [lang]: withPluralForms(withOverrides(UI_RESOURCES[base], l.uiStrings), lang) })),
      () => {}, // the base language's texts stay
    );
    return () => {
      live = false;
    };
  }, [missing, lang, base]);
  return added[lang] ?? UI_RESOURCES[base];
}

/** The visible services in one language: the service question's choices in the preview. */
function usePreviewServices(lang: AnyLang): RequestService[] {
  const [services, setServices] = useState<Partial<Record<string, RequestService[]>>>({});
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
  const t = useT();
  const drafts = useTranslationDrafts();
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
  const dirty = fieldsDirty || settingsDirty || drafts.dirty;
  const [editing, setEditing] = useState<{ field: AdminContactField; index: number | null; key: number } | null>(null);
  const [picking, setPicking] = useState(false);
  const [toDelete, setToDelete] = useState<number | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lang, setLang] = useState<AnyLang>("ka");
  const [pane, setPane] = useState<Pane>("fields");
  /** Small screens show the editor or the preview; large screens show both. */
  const [previewOnly, setPreviewOnly] = useState(false);
  /** What the preview shows; starts on the notice when the form is paused. */
  const [screen, setScreen] = useState<Screen | null>(null);
  const shownScreen: Screen = screen ?? (current && !current.settings.accepting ? "paused" : "form");
  const services = usePreviewServices(lang);
  const resources = usePreviewResources(lang, baseLang(lang, drafts));
  // Every text's translations at once: the switches and the preview show them all.
  const languageCount = drafts.languages.length;
  useEffect(() => {
    if (data && languageCount) drafts.loadAll({ fields: data.fields, settings: data.settings }).catch(() => {});
  }, [data, drafts, languageCount]);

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
      await drafts.save(current);
      const result = await api<AdminRequestForm>("/api/admin/request-form", { method: "PUT", body: current });
      update(() => result);
      setDraft(null);
      toast({
        tone: "success",
        title: t("Request form saved"),
        body: result.settings.accepting ? t("The website shows the new form within a few seconds.") : t("The form is paused: the website shows your notice within a few seconds."),
      });
    } catch (e) {
      setSaveError(describeSaveError(e, current.fields, t));
    } finally {
      setSaving(false);
    }
  }

  const preview = fields ? toPublic(fields, lang, drafts) : [];
  const previewSettings = current ? toPublicSettings(current.settings, lang, shownScreen, drafts) : null;
  const customCount = fields?.filter((f) => !isBuiltIn(f.key)).length ?? 0;
  const pausedLive = !!data && !data.settings.accepting;

  const tabs: { id: Pane | "preview"; label: string; dot: boolean }[] = [
    { id: "fields", label: fields ? t("Fields ({count})", { count: fields.length }) : t("Fields"), dot: fieldsDirty },
    { id: "settings", label: t("Settings"), dot: settingsDirty },
    { id: "preview", label: t("Preview"), dot: false },
  ];
  const activeTab = previewOnly ? "preview" : pane;

  return (
    <Translations drafts={drafts}>
      <PageHeader
        title={t("Request form")}
        description={t("Choose what the “Request a call” form on the website asks and what visitors read. Nothing changes on the website until you save.")}
        actions={
          <>
            {pane === "fields" && (
              <Button variant="ghost" size="sm" onClick={() => setConfirmReset(true)} disabled={!data}>
                <RotateCcw aria-hidden className="size-4" />{" "}{t("Original form")}</Button>
            )}
            <Button size="sm" onClick={() => void save()} loading={saving} disabled={!dirty}>{t("Save changes")}</Button>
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
                  <span className="font-medium">{t("The request form is paused.")}</span>{" "}{t("Visitors see a notice instead of the form and can't send requests.")}</span>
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
                >{t("Take requests again")}</Button>
              )}
            </div>
          )}

          <div role="tablist" aria-label={t("Request form")} className="mb-4 grid w-full grid-cols-3 gap-1 bg-paper-2 p-1 lg:max-w-sm lg:grid-cols-2">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => {
                  if (tab.id === "preview") return setPreviewOnly(true);
                  setPane(tab.id);
                  setPreviewOnly(false);
                }}
                className={cx(
                  "relative h-10 text-[0.88rem]",
                  tab.id === "preview" && "lg:hidden",
                  activeTab === tab.id ? "bg-card font-medium shadow-sm" : "text-muted hover:text-ink",
                )}
              >
                {tab.label}
                {tab.dot && <span className="ml-1.5 inline-block size-1.5 rounded-full bg-warn align-middle" aria-label={t("unsaved changes")} />}
              </button>
            ))}
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            {/* ── Fields ── */}
            <div className={cx("min-w-0", (previewOnly || pane !== "fields") && "max-lg:hidden", pane !== "fields" && "lg:hidden")}>
              <Panel
                title={t("Fields")}
                action={
                  !readOnly && (
                    <Button size="sm" variant="outline" onClick={() => setPicking(true)} disabled={fields.length >= MAX_FIELDS}>
                      <Plus aria-hidden className="size-4" />{" "}{t("Add field")}</Button>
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
                              handle={<DragHandleButton {...handle} label={t("Drag to reorder {labelKa}", { labelKa: f.labelKa })} />}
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
                    <Plus aria-hidden className="size-4" />{" "}{t("Add your own question or a section")}</button>
                )}
              </Panel>
              <p className="mt-3 text-[0.8rem] text-muted">
                <Lock aria-hidden className="mr-1 inline size-3.5 align-[-2px]" />
                <TextWith
                  text={t("Name and phone are always asked, so you can call back. The service's choices are your {services}. Standard fields can't be deleted, only hidden.")}
                  values={{ services: <Link href="/admin/services" className="underline underline-offset-2 hover:text-ink">{t("services")}</Link> }}
                />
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
              <Panel title={t("Preview")} action={<LangSwitch value={lang} onChange={setLang} label={t("Preview language")} />}>
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line bg-paper-2/60 px-5 py-2.5">
                  <p className="text-[0.8rem] text-muted">{dirty ? t("Showing unsaved changes. Nothing is sent from here.") : t("Nothing is sent from here.")}</p>
                  <div role="radiogroup" aria-label={t("Preview shows")} className="inline-grid grid-cols-3 gap-0.5 bg-paper-2 p-0.5">
                    {(
                      [
                        ["form", msg("Form")],
                        ["sent", msg("Thank-you")],
                        ["paused", msg("Paused")],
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
                        {t(label)}
                      </button>
                    ))}
                  </div>
                </div>
                {/* The dialog as visitors see it: the website's dark card on the dimmed page. */}
                <div className="max-h-[calc(100dvh-14rem)] overflow-y-auto bg-[#0f0e0c] px-4 py-8 sm:px-8">
                  <I18nProvider locale={lang} resources={resources}>
                    <div lang={lang} dir={dirOf(lang)} className="mx-auto w-full max-w-[30rem]">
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
                              toast({ tone: "info", title: t("The form is filled in correctly"), body: t("This is what visitors see after sending.") });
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
                <p className="font-medium">{t("You have unsaved changes")}</p>
                {saveError ? (
                  <p role="alert" className="mt-0.5 text-[0.82rem] text-danger">
                    {saveError}
                  </p>
                ) : (
                  <p className="mt-0.5 text-[0.82rem] text-muted">{t("The website keeps the current form until you save.")}</p>
                )}
              </div>
              <div className="flex shrink-0 gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDraft(null);
                    drafts.discard();
                    setSaveError(null);
                    setScreen(null);
                  }}
                >{t("Discard")}</Button>
                <Button size="sm" loading={saving} onClick={() => void save()}>{t("Save changes")}</Button>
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
        title={t("Delete “{value}”?", { value: toDelete !== null ? (fields?.[toDelete]?.labelKa ?? "") : "" })}
        description={t("It disappears from the form when you save. Requests that were already sent keep their answers.")}
        confirmLabel={t("Delete field")}
        onConfirm={() => {
          if (fields && toDelete !== null) changeFields(fields.filter((_, i) => i !== toDelete));
          setToDelete(null);
        }}
      />
      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title={t("Start over with the original fields?")}
        description={t("Your own fields are removed and the standard ones get their original wording. Settings stay as they are. Nothing changes on the website until you save.")}
        confirmLabel={t("Use the original fields")}
        onConfirm={() => {
          if (data) changeFields(data.defaults.fields);
          setConfirmReset(false);
        }}
      />
    </Translations>
  );
}

// ── Settings ───────────────────────────────────────────────────────────────────────────────────

type WordingKey = "closed" | "title" | "intro" | "submit" | "note" | "success";
const SUFFIX = { ka: "Ka", en: "En", ru: "Ru" } as const satisfies Record<Lang, string>;
/** The setting holding one wording in one language, e.g. submitEn. */
const wkey = (k: WordingKey, l: Lang) => `${k}${SUFFIX[l]}` as const;
/** One wording in one language: its own text, or "" (an added language translates its base's). */
function wordingIn(s: AdminRequestSettings, k: WordingKey, lang: AnyLang, drafts: TranslationDrafts | null): string {
  if (isBuiltInLang(lang)) return s[wkey(k, lang)] ?? "";
  const base = s[wkey(k, baseLang(lang, drafts))];
  return base?.trim() ? ((drafts?.get(lang, base) as string | null) ?? "") : "";
}
type RequestCopy = (typeof UI_RESOURCES)["en"]["common"]["request"];
/** The form's own wording; `fallback` is what the website shows when it is left empty. */
const WORDING: { key: Exclude<WordingKey, "closed">; label: string; hint?: string; max: number; rows?: number; screen: Screen; fallback: (r: RequestCopy) => string }[] = [
  { key: "title", label: msg("Heading"), max: 60, screen: "form", fallback: (r) => r.title },
  { key: "intro", label: msg("Intro under the heading"), hint: msg("Optional, e.g. how soon you call back."), max: 300, rows: 2, screen: "form", fallback: () => msg("No intro") },
  { key: "submit", label: msg("Button"), max: 40, screen: "form", fallback: (r) => r.send },
  { key: "note", label: msg("Note under the button"), hint: msg("Optional, e.g. how you use their details."), max: 300, rows: 2, screen: "form", fallback: () => msg("No note") },
  { key: "success", label: msg("Thank-you message"), hint: msg("{name} becomes the visitor's first name."), max: 300, rows: 3, screen: "sent", fallback: (r) => r.sent },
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
  lang: AnyLang;
  onLang: (l: AnyLang) => void;
  onChange: (changes: Partial<AdminRequestSettings>) => void;
  onScreen: (screen: Screen) => void;
  onDefaults: () => void;
}) {
  const t = useT();
  const readOnly = useReadOnly();
  const drafts = useDrafts();
  const options = useLangOptions();
  const base = baseLang(lang, drafts);
  const copy = UI_RESOURCES[base].common.request;
  const word = (k: WordingKey) => wordingIn(s, k, lang, drafts);
  const setWord = (k: WordingKey, v: string) => {
    const before = s[wkey(k, base)];
    if (!isBuiltInLang(lang)) return before?.trim() ? drafts?.set(lang, before, v) : undefined;
    // A reworded text keeps its translations.
    if (before?.trim() && v.trim()) for (const l of drafts?.languages ?? []) if (l.baseLocale === lang) drafts?.rename(l.code, before, v);
    onChange({ [wkey(k, lang)]: v.trim() ? v : null } as Partial<AdminRequestSettings>);
  };
  /** An added language translates its base language's wording: without one there is nothing to write. */
  const locked = (k: WordingKey) => !isBuiltInLang(lang) && !s[wkey(k, base)]?.trim();
  /** Languages with any wording of their own (a dot on their switch). */
  const customised = new Set(options.filter((l) => WORDING.some(({ key }) => wordingIn(s, key, l.value, drafts))).map((l) => l.value));
  const anyWording = customised.size > 0;
  const closedMax = 400;

  return (
    <div className="grid min-w-0 gap-6">
      <Panel title={t("Taking requests")} bodyClassName="grid gap-5 p-5">
        <Toggle
          checked={s.accepting}
          onChange={(accepting) => {
            onChange({ accepting });
            onScreen(accepting ? "form" : "paused");
          }}
          disabled={readOnly}
          label={t("Accept call requests from the website")}
          description={t("Turn off to pause the form, e.g. over the holidays. Visitors then see a notice instead of the form, and nothing can be sent.")}
        />
        <div className={cx("grid gap-1.5 border-l-2 pl-4 transition-opacity", s.accepting ? "border-line opacity-70" : "border-warn")}>
          <LangLabel label={t("Notice while paused")} lang={lang} onLang={onLang} customised={new Set(options.filter((l) => wordingIn(s, "closed", l.value, drafts)).map((l) => l.value))} />
          <Textarea
            aria-label={t("Notice while paused, {long}", { long: options.find((l) => l.value === lang)?.long ?? lang })}
            lang={lang}
            dir={dirOf(lang)}
            disabled={locked("closed")}
            rows={3}
            maxLength={closedMax}
            value={word("closed")}
            readOnly={readOnly}
            placeholder={copy.closed}
            onFocus={() => onScreen("paused")}
            onChange={(e) => setWord("closed", e.target.value)}
          />
          <p className="text-[0.8rem] text-muted">
            {word("closed") ? `${word("closed").length}/${closedMax}` : t("Empty: the standard notice shown in grey is used.")}{" "}{t("Mention when you'll be back, or another way to reach you.")}</p>
        </div>
      </Panel>

      <Panel title={t("Email notifications")} bodyClassName="p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2.5 text-[0.86rem] text-ink-soft">
            <BellRing aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
            <span>{t("Who is emailed about each call request, and which other emails each address gets, is chosen in one place.")}</span>
          </p>
          <Link
            href="/admin/email-notifications"
            className="inline-flex h-9 shrink-0 items-center justify-center border border-line-strong px-3.5 text-[0.84rem] font-medium transition-colors hover:border-ink"
          >{t("Email notifications")}</Link>
        </div>
      </Panel>

      <Panel
        title={t("Wording")}
        action={
          anyWording &&
          !readOnly && (
            <Button size="sm" variant="ghost" onClick={onDefaults}>
              <RotateCcw aria-hidden className="size-4" />{" "}{t("Standard wording")}</Button>
          )
        }
        bodyClassName="grid gap-5 p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-xs text-[0.82rem] text-muted">{t("Leave a box empty to keep the standard text, shown in grey. Each language is set on its own.")}{!isBuiltInLang(lang) && <>{" "}{t("This language translates your own wording: write it in English first.")}</>}</p>
          <LangSwitch value={lang} onChange={onLang} label={t("Wording language")} customised={customised} />
        </div>
        {WORDING.map(({ key, label, hint, max, rows, screen, fallback }) => {
          const value = word(key);
          const common = {
            lang,
            dir: dirOf(lang),
            disabled: locked(key),
            readOnly,
            maxLength: max,
            value,
            placeholder: t(fallback(copy)),
            onFocus: () => onScreen(screen),
            onChange: (e: { target: { value: string } }) => setWord(key, e.target.value),
          };
          return (
            <Field key={key} label={t(label)} hint={[hint && t(hint), value ? `${value.length}/${max}` : t("Standard text")].filter(Boolean).join(" · ")}>
              {(a) => (rows ? <Textarea {...a} {...common} rows={rows} /> : <Input {...a} {...common} />)}
            </Field>
          );
        })}
      </Panel>
    </div>
  );
}

/** KA / EN / RU, as radio buttons; a dot marks languages with wording of their own. */
function LangSwitch({ value, onChange, label, customised }: { value: AnyLang; onChange: (l: AnyLang) => void; label: string; customised?: Set<AnyLang> }) {
  const t = useT();
  const options = useLangOptions();
  return (
    <div role="radiogroup" aria-label={label} className="inline-grid shrink-0 grid-flow-col gap-0.5 self-start bg-paper-2 p-0.5">
      {options.map((l) => (
        <button
          key={l.value}
          type="button"
          role="radio"
          aria-checked={value === l.value}
          aria-label={customised?.has(l.value) ? t("{long}, has its own wording", { long: l.long }) : l.long}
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
function LangLabel({ label, lang, onLang, customised }: { label: string; lang: AnyLang; onLang: (l: AnyLang) => void; customised: Set<AnyLang> }) {
  const t = useT();
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[0.82rem] font-medium text-ink-soft">{label}</span>
      <LangSwitch value={lang} onChange={onLang} label={t("{label}: language", { label })} customised={customised} />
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
  const t = useT();
  const builtIn = isBuiltIn(f.key);
  const locked = LOCKED.has(f.key);
  const section = f.type === "section";
  const Icon = TYPES[f.type].icon;
  const meta = section
    ? t("Section heading")
    : [t(TYPES[f.type].label), f.required ? t("Required") : t("Optional"), f.width === "full" ? t("Full width") : t("Half width"), f.key === "service" ? t("Your services") : CHOICE_TYPES.has(f.type) ? t(f.options.length === 1 ? "{count} choice" : "{count} choices", { count: f.options.length }) : ""]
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
          {f.labelKa || <span className="text-muted italic">{t("Untitled")}</span>}
          {f.required && !section && (
            <span aria-hidden className="ml-0.5 text-muted">
              *
            </span>
          )}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[0.78rem] text-muted">
          <span className="truncate">{meta}</span>
          {builtIn && <span className="rounded-full bg-paper-2 px-2 py-px text-[0.68rem]">{t("Standard")}</span>}
          {!f.visible && <span className="rounded-full bg-paper-2 px-2 py-px text-[0.68rem]">{t("Hidden")}</span>}
          {!f.labelEn && <span className="rounded-full bg-warn-soft px-2 py-px text-[0.68rem] text-warn">{t("No English")}</span>}
          {!f.labelRu && <span className="rounded-full bg-warn-soft px-2 py-px text-[0.68rem] text-warn">{t("No Russian")}</span>}
        </span>
      </button>
      <div className="flex shrink-0 items-center">
        <span className="max-sm:hidden">
          <IconButton label={t("Move {labelKa} up", { labelKa: f.labelKa })} icon={ArrowUp} disabled={index === 0} onClick={() => onMove(index, index - 1)} />
        </span>
        <span className="max-sm:hidden">
          <IconButton label={t("Move {labelKa} down", { labelKa: f.labelKa })} icon={ArrowDown} disabled={index === count - 1} onClick={() => onMove(index, index + 1)} />
        </span>
        <IconButton
          label={locked ? t("{labelKa} is always shown", { labelKa: f.labelKa }) : f.visible ? t("Hide {labelKa}", { labelKa: f.labelKa }) : t("Show {labelKa}", { labelKa: f.labelKa })}
          icon={f.visible ? Eye : EyeOff}
          disabled={locked}
          onClick={onToggle}
        />
        <IconButton viewSafe label={t("Edit {labelKa}", { labelKa: f.labelKa })} icon={Pencil} onClick={onEdit} />
        {builtIn ? (
          <span className="grid size-9 place-items-center text-muted/60" title={t("Standard field: hide it instead of deleting")}>
            <Lock aria-hidden className="size-3.5" />
            <span className="sr-only">{t("Standard field, can't be deleted")}</span>
          </span>
        ) : (
          <IconButton label={t("Delete {labelKa}", { labelKa: f.labelKa })} icon={Trash2} tone="danger" onClick={onDelete} />
        )}
      </div>
    </div>
  );
}

function TypePicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (type: ContactFieldType) => void }) {
  const t = useT();
  return (
    <Dialog open={open} onClose={onClose} title={t("Add a field")} description={t("Choose what kind of answer you need. You can change the wording right after.")} size="lg">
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
                <span className="block text-[0.92rem] font-medium">{t(label)}</span>
                <span className="mt-0.5 block text-[0.8rem] text-muted">{t(hint)}</span>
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
  const t = useT();
  const readOnly = useReadOnly();
  const [f, setF] = useState(initial);
  const drafts = useDrafts();
  /** Cancelling also takes back the translations written here. */
  const [undoTranslations] = useState(() => drafts?.snapshot());
  const cancel = () => {
    undoTranslations?.();
    onClose();
  };
  const [show, setShow] = useState(false);
  const builtIn = isBuiltIn(f.key);
  const locked = LOCKED.has(f.key);
  const section = f.type === "section";
  const choice = CHOICE_TYPES.has(f.type);
  const errors = validateField(f, t);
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

  const labelName = section ? t("Heading") : f.type === "checkbox" ? t("Text beside the box") : t("Label");
  const placeholderHint: Partial<Record<ContactFieldType, string>> = {
    select: t("Shown before a choice is made, e.g. “Choose a service”."),
    textarea: t("Example text in the empty box, e.g. a question that helps people write."),
  };

  return (
    <Dialog
      open
      onClose={cancel}
      title={isNew ? t("New field: {label}", { label: t(TYPES[f.type].label) }) : builtIn ? t("Edit “{name}”", { name: t(BUILT_IN[f.key]!) }) : t("Edit field")}
      description={
        locked
          ? t("A standard field. You can change its wording; it is always shown and required, because you call back on it.")
          : builtIn
            ? t("A standard field. You can change its wording, make it optional or hide it, but not delete it.")
            : undefined
      }
      size="lg"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={cancel}>
            {readOnly ? t("Close") : t("Cancel")}
          </Button>
          {!readOnly && (
            <Button size="sm" onClick={apply}>
              {isNew ? t("Add to form") : t("Apply")}
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-5">
        {!builtIn ? (
          <Field label={t("Type")}>
            {(a) => (
              <Select {...a} value={f.type} onChange={(e) => changeType(e.target.value as ContactFieldType)}>
                {CUSTOM_TYPES.map((customType) => (
                  <option key={customType} value={customType}>
                    {t(TYPES[customType].label)}: {t(TYPES[customType].hint)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : (
          f.key === "service" && (
            <p className="border-l-2 border-gold bg-paper-2/60 px-3.5 py-2.5 text-[0.84rem] text-ink-soft"><TextWith
                text={t("A dropdown of your visible services, in the visitor's language. Change the choices in {services}.")}
                values={{ services: <Link href="/admin/services" className="underline underline-offset-2 hover:text-ink">{t("Admin › Services")}</Link> }}
              />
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
            label={t("Placeholder")}
            hint={placeholderHint[f.type] ?? t("Optional example text shown in the empty box.")}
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
          label={section ? t("Description") : t("Help text")}
          hint={section ? t("Optional. A sentence under the heading.") : t("Optional. Shown under the field.")}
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
              label={t("Required")}
              description={locked ? t("Always required.") : f.type === "checkbox" ? t("The box must be ticked to send.") : t("The form can't be sent without it.")}
            />
          )}
          <Toggle
            checked={f.visible}
            onChange={(v) => set("visible", v)}
            disabled={locked}
            label={t("Shown on the website")}
            description={locked ? t("Always shown.") : t("Hidden fields keep their settings for later.")}
          />
          {!section && (
            <Segmented
              label={t("Width")}
              className="sm:col-span-2"
              value={f.width}
              onChange={(v) => set("width", v as AdminContactField["width"])}
              options={[
                { value: "half", label: t("Half: two side by side on wider screens") },
                { value: "full", label: t("Full width") },
              ]}
            />
          )}
        </div>
      </div>
    </Dialog>
  );
}

/** The choices of a dropdown, single choice or checkboxes field, in every language. */
function OptionsEditor({ options, onChange, error }: { options: ContactFieldOption[]; onChange: (o: ContactFieldOption[]) => void; error?: string }) {
  const t = useT();
  const set = (i: number, changes: Partial<ContactFieldOption>) => onChange(options.map((o, j) => (j === i ? { ...o, ...changes } : o)));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[0.82rem] font-medium text-ink-soft">{t("Choices")}{" "}<span className="text-muted">*</span>
        </p>
        <span className="t-meta text-muted">
          {options.length}/{MAX_OPTIONS}
        </span>
      </div>
      <ol className={cx("mt-2 divide-y divide-line border", error ? "border-danger" : "border-line")}>
        {options.map((o, i) => (
          <li key={o.id} className="grid grid-cols-[1.5rem_1fr_auto] items-center gap-2 p-2.5 sm:px-3">
            <span className="t-meta text-center text-muted tabular-nums">{i + 1}</span>
            <OptionTexts option={o} index={i} onChange={(changes) => set(i, changes)} />
            <div className="flex flex-col items-center justify-end self-start sm:flex-row sm:self-center">
              <IconButton label={t("Move choice {value} up", { value: i + 1 })} icon={ArrowUp} disabled={i === 0} onClick={() => onChange(arrayMove(options, i, i - 1))} />
              <span className="max-sm:hidden">
                <IconButton label={t("Move choice {value} down", { value: i + 1 })} icon={ArrowDown} disabled={i === options.length - 1} onClick={() => onChange(arrayMove(options, i, i + 1))} />
              </span>
              <IconButton label={t("Remove choice {value}", { value: i + 1 })} icon={X} tone="danger" disabled={options.length <= 1} onClick={() => onChange(options.filter((_, j) => j !== i))} />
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
        <Plus aria-hidden className="size-4" />{" "}{t("Add choice")}</Button>
    </div>
  );
}

/** One choice's text in every language, two side by side where there is room. */
function OptionTexts({ option: o, index, onChange }: { option: ContactFieldOption; index: number; onChange: (changes: Partial<ContactFieldOption>) => void }) {
  const t = useT();
  const { rows, changing } = useTranslationRows({ ka: o.labelKa, en: o.labelEn ?? "", ru: o.labelRu ?? "" });
  const orNull = (v: string) => (v.trim() ? v : null);
  const box = { maxLength: 100, className: "h-9 text-[0.88rem]" };
  const value = index + 1;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Input {...box} lang="ka" aria-label={t("Choice {value}, Georgian", { value })} placeholder={t("Georgian *")} value={o.labelKa} onChange={(e) => { changing("ka", e.target.value); onChange({ labelKa: e.target.value }); }} />
      <Input {...box} lang="en" aria-label={t("Choice {value}, English", { value })} placeholder={t("English")} value={o.labelEn ?? ""} onChange={(e) => { changing("en", e.target.value); onChange({ labelEn: orNull(e.target.value) }); }} />
      <Input {...box} lang="ru" aria-label={t("Choice {value}, Russian", { value })} placeholder={t("Russian")} value={o.labelRu ?? ""} onChange={(e) => { changing("ru", e.target.value); onChange({ labelRu: orNull(e.target.value) }); }} />
      {rows.map((r) => (
        <Input
          key={r.language.code}
          {...box}
          lang={r.language.code}
          dir={dirOf(r.language.code)}
          aria-label={t("Choice {value}, {language}", { value, language: r.name })}
          placeholder={r.locked ? `${r.name} · ${r.locked}` : r.name}
          disabled={r.locked !== null}
          value={r.value ?? ""}
          onChange={(e) => r.onChange(e.target.value)}
        />
      ))}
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
