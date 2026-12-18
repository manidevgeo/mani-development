"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ExternalLink, ImagePlus, Plus, Trash2, X } from "lucide-react";
import { ReadOnlyFieldset } from "@/components/admin/access";
import { BiField } from "@/components/admin/BiField";
import { ImagePicker } from "@/components/admin/ImagePicker";
import { SeoPanel, blankSeo, seoDraftFrom, seoInputFrom, validateSeo, type SeoDraft } from "@/components/admin/SeoPanel";
import { IconButton, PageHeader } from "@/components/admin/ui";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Field, Input, Select, Toggle } from "@/components/ui/Field";
import { Img } from "@/components/ui/Img";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import { api, errorsFrom, type AdminProject, type ApiImage, type ProjectCategory, type ProjectInput, type ProjectStatus } from "@/lib/api";
import { CATEGORY_LABEL, STATUS_LABEL, slugify } from "@/lib/format";
import { useT } from "@/components/admin/i18n";
import { type Translate } from "@/i18n/admin";

type SpecRow = { key: string; labelKa: string; labelEn: string; labelRu: string; valueKa: string; valueEn: string; valueRu: string };

type Draft = {
  slug: string;
  titleKa: string;
  titleEn: string;
  titleRu: string;
  summaryKa: string;
  summaryEn: string;
  summaryRu: string;
  descriptionKa: string;
  descriptionEn: string;
  descriptionRu: string;
  locationKa: string;
  locationEn: string;
  locationRu: string;
  cityKa: string;
  cityEn: string;
  cityRu: string;
  category: ProjectCategory;
  status: ProjectStatus;
  progress: number;
  startDate: string;
  estimatedCompletion: string;
  completionDate: string;
  featured: boolean;
  architect: string;
  isPublished: boolean;
  cover: ApiImage | null;
  gallery: ApiImage[];
  specs: SpecRow[];
  seo: SeoDraft;
};

type Errors = Record<string, string>;

let specCounter = 0;
const specKey = () => `spec-${++specCounter}`;

const blank = (): Draft => ({
  slug: "",
  titleKa: "",
  titleEn: "",
  titleRu: "",
  summaryKa: "",
  summaryEn: "",
  summaryRu: "",
  descriptionKa: "",
  descriptionEn: "",
  descriptionRu: "",
  locationKa: "",
  locationEn: "",
  locationRu: "",
  cityKa: "",
  cityEn: "",
  cityRu: "",
  category: "residential",
  status: "planning",
  progress: 0,
  startDate: "",
  estimatedCompletion: "",
  completionDate: "",
  featured: false,
  architect: "",
  isPublished: false,
  cover: null,
  gallery: [],
  specs: [],
  seo: blankSeo(),
});

function fromProject(p: AdminProject): Draft {
  return {
    slug: p.slug,
    titleKa: p.titleKa,
    titleEn: p.titleEn ?? "",
    titleRu: p.titleRu ?? "",
    summaryKa: p.summaryKa,
    summaryEn: p.summaryEn ?? "",
    summaryRu: p.summaryRu ?? "",
    descriptionKa: p.descriptionKa,
    descriptionEn: p.descriptionEn ?? "",
    descriptionRu: p.descriptionRu ?? "",
    locationKa: p.locationKa,
    locationEn: p.locationEn ?? "",
    locationRu: p.locationRu ?? "",
    cityKa: p.cityKa,
    cityEn: p.cityEn ?? "",
    cityRu: p.cityRu ?? "",
    category: p.category,
    status: p.status,
    progress: p.progress,
    startDate: p.startDate.slice(0, 10),
    estimatedCompletion: p.estimatedCompletion.slice(0, 10),
    completionDate: p.completionDate?.slice(0, 10) ?? "",
    featured: p.featured,
    architect: p.architect,
    isPublished: p.isPublished,
    cover: p.cover,
    gallery: p.gallery,
    specs: p.specs.map((s) => ({ key: specKey(), labelKa: s.labelKa, labelEn: s.labelEn ?? "", labelRu: s.labelRu ?? "", valueKa: s.valueKa, valueEn: s.valueEn ?? "", valueRu: s.valueRu ?? "" })),
    seo: seoDraftFrom(p.seo),
  };
}

const orNull = (v: string) => (v.trim() ? v.trim() : null);

function toInput(d: Draft): ProjectInput {
  return {
    slug: d.slug,
    titleKa: d.titleKa.trim(),
    titleEn: orNull(d.titleEn),
    titleRu: orNull(d.titleRu),
    summaryKa: d.summaryKa.trim(),
    summaryEn: orNull(d.summaryEn),
    summaryRu: orNull(d.summaryRu),
    descriptionKa: d.descriptionKa.trim(),
    descriptionEn: orNull(d.descriptionEn),
    descriptionRu: orNull(d.descriptionRu),
    locationKa: d.locationKa.trim(),
    locationEn: orNull(d.locationEn),
    locationRu: orNull(d.locationRu),
    cityKa: d.cityKa.trim(),
    cityEn: orNull(d.cityEn),
    cityRu: orNull(d.cityRu),
    category: d.category,
    status: d.status,
    progress: d.status === "completed" ? 100 : Math.round(d.progress),
    startDate: d.startDate,
    estimatedCompletion: d.estimatedCompletion,
    completionDate: d.completionDate || null,
    featured: d.featured,
    architect: d.architect.trim(),
    isPublished: d.isPublished,
    coverId: d.cover?.id ?? "",
    galleryIds: d.gallery.map((g) => g.id),
    specs: d.specs
      .filter((s) => s.labelKa.trim() || s.valueKa.trim())
      .map((s) => ({ labelKa: s.labelKa.trim(), labelEn: orNull(s.labelEn), labelRu: orNull(s.labelRu), valueKa: s.valueKa.trim(), valueEn: orNull(s.valueEn), valueRu: orNull(s.valueRu) })),
    seo: seoInputFrom(d.seo),
  };
}

/** Checks the browser can do before sending; the server checks everything again. */
function validate(d: Draft, t: Translate): Errors {
  const e: Errors = {};
  if (!d.titleKa.trim()) e.titleKa = t("Georgian title is required.");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(d.slug)) e.slug = t("Use lowercase Latin letters, numbers and single hyphens.");
  if (!d.summaryKa.trim()) e.summaryKa = t("Georgian summary is required.");
  if (!d.descriptionKa.trim()) e.descriptionKa = t("Georgian description is required.");
  if (!d.locationKa.trim()) e.locationKa = t("Georgian location is required.");
  if (!d.cityKa.trim()) e.cityKa = t("Georgian city is required.");
  if (!d.cover) e.coverId = t("Choose or upload a cover image.");
  if (!d.startDate) e.startDate = t("Start date is required.");
  if (!d.estimatedCompletion) e.estimatedCompletion = t("Estimated completion is required.");
  else if (d.startDate && d.estimatedCompletion < d.startDate) e.estimatedCompletion = t("Must be on or after the start date.");
  if (d.status === "completed" && !d.completionDate) e.completionDate = t("Completed projects need a completion date.");
  if (d.completionDate && d.startDate && d.completionDate < d.startDate) e.completionDate = t("Must be on or after the start date.");
  d.specs.forEach((s, i) => {
    if ((s.labelKa.trim() || s.valueKa.trim()) && !s.labelKa.trim()) e[`specs.${i}.labelKa`] = t("Label is required.");
    if ((s.labelKa.trim() || s.valueKa.trim()) && !s.valueKa.trim()) e[`specs.${i}.valueKa`] = t("Value is required.");
  });
  Object.assign(e, validateSeo(d.seo, t));
  return e;
}

export function ProjectForm({ projectId }: { projectId?: string }) {
  const t = useT();
  const router = useRouter();
  const toast = useToast();
  const isNew = !projectId;

  const { data: loaded, error: loadError, update: replaceLoaded } = useApiData<AdminProject>(projectId ? `/api/admin/projects/${projectId}` : null);
  const [draft, setDraft] = useState<Draft>(blank);
  const [baseline, setBaseline] = useState(() => JSON.stringify(blank()));
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState<"cover" | "gallery" | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Adopt the project once it has loaded (during render, so there's no flash of the empty form).
  const [adopted, setAdopted] = useState<AdminProject | undefined>(undefined);
  if (loaded && adopted !== loaded) {
    const d = fromProject(loaded);
    setAdopted(loaded);
    setDraft(d);
    setBaseline(JSON.stringify(d));
  }

  const clientErrors = validate(draft, t);
  const err = (k: string) => serverErrors[k] ?? (showErrors ? clientErrors[k] : undefined);
  const dirty = JSON.stringify(draft) !== baseline;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (projectId && loadError) {
    return (
      <div className="rounded-md border border-line bg-card p-10 text-center">
        <p className="font-medium">{loadError.status === 404 ? t("Project not found") : t("Could not load the project")}</p>
        <p className="mt-1 text-[0.88rem] text-muted">{loadError.status === 404 ? t("It may have been deleted.") : loadError.message}</p>
        <Link href="/admin/projects" className="mt-4 inline-block text-[0.88rem] underline">{t("Back to projects")}</Link>
      </div>
    );
  }
  if (projectId && !adopted) return <div className="h-96 animate-pulse rounded-md bg-paper-2" aria-busy="true" />;

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
    // Editing a field clears the server's complaint about it.
    const keys = k === "cover" ? ["coverId"] : k === "gallery" ? ["galleryIds"] : [k as string];
    if (keys.some((key) => serverErrors[key])) {
      setServerErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => !keys.includes(key))));
    }
  };

  /**
   * Progress and status move together: 100% is a completed project (with today's date as its
   * completion date, as the projects list does, unless one is set), and below 100% a completed
   * project is back under construction. The website never shows a finished house "under construction".
   */
  const setProgress = (progress: number) => {
    setDraft((d) => {
      if (progress === 100 && d.status !== "completed") {
        const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local
        const date = d.completionDate || (!d.startDate || today >= d.startDate ? today : "");
        return { ...d, progress, status: "completed", completionDate: date };
      }
      if (progress < 100 && d.status === "completed") return { ...d, progress, status: "in-progress" };
      return { ...d, progress };
    });
    if (serverErrors.progress || serverErrors.status || serverErrors.completionDate) {
      const linked = ["progress", "status", "completionDate"];
      setServerErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => !linked.includes(key))));
    }
  };

  const setTitleKa = (titleKa: string) =>
    setDraft((d) => ({ ...d, titleKa, slug: slugTouched ? d.slug : slugify(d.titleEn || titleKa) }));
  const setTitleEn = (titleEn: string) =>
    setDraft((d) => ({ ...d, titleEn, slug: slugTouched ? d.slug : slugify(titleEn || d.titleKa) }));
  const setTitleRu = (titleRu: string) => setDraft((d) => ({ ...d, titleRu }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setShowErrors(true);
    setServerErrors({});
    const count = Object.keys(clientErrors).length;
    if (count) {
      toast({ tone: "error", title: t("Check the highlighted fields"), body: t(count === 1 ? "{count} field needs attention." : "{count} fields need attention.", { count }) });
      return;
    }
    setSaving(true);
    try {
      const body = toInput(draft);
      const saved = isNew
        ? await api<AdminProject>("/api/admin/projects", { method: "POST", body })
        : await api<AdminProject>(`/api/admin/projects/${projectId}`, { method: "PUT", body });
      toast({
        tone: "success",
        title: isNew ? t("Project created") : t("Changes saved"),
        body: saved.isPublished ? t("{titleKa} is live on the website.", { titleKa: saved.titleKa }) : t("{titleKa} is saved as a draft.", { titleKa: saved.titleKa }),
      });
      if (isNew) {
        // A new project opens in its own editor, so the admin can go on with it.
        router.replace(`/admin/projects/${saved.id}/edit`);
      } else {
        // Stay on the project: the form takes the saved version (as the server stored it), so
        // "unsaved changes" clears and the next save starts from it.
        replaceLoaded(() => saved);
        setSaving(false);
      }
    } catch (error) {
      setSaving(false);
      const { fields, message } = errorsFrom(error);
      setServerErrors(fields);
      toast({ tone: "error", title: t("Could not save"), body: Object.keys(fields).length ? t("Check the highlighted fields.") : message });
    }
  }

  async function remove() {
    if (!projectId) return;
    try {
      await api(`/api/admin/projects/${projectId}`, { method: "DELETE" });
      toast({ tone: "success", title: t("Project deleted"), body: draft.titleKa });
      router.push("/admin/projects");
    } catch (error) {
      toast({ tone: "error", title: t("Could not delete"), body: error instanceof Error ? error.message : "" });
    }
  }

  const cancel = () => (dirty ? setConfirmLeave(true) : router.push("/admin/projects"));
  const otherServerErrors = Object.entries(serverErrors).filter(([k]) => !KNOWN_FIELDS.has(k) && !k.startsWith("specs.") && !k.startsWith("seo."));

  return (
    <form onSubmit={submit} noValidate>
      <ReadOnlyFieldset>
      <PageHeader
        title={isNew ? t("New project") : t("Edit {value}", { value: loaded?.titleKa ?? "" })}
        description={t("Public address: /projects/{value}{value2}", { value: draft.slug || "…", value2: draft.isPublished ? "" : t(" (draft: not shown on the website)") })}
        actions={
          <>
            {!isNew && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(true)} className="text-danger">
                <Trash2 aria-hidden className="size-4" />{" "}{t("Delete")}</Button>
            )}
            {!isNew && loaded?.isPublished && (
              // The saved address, not the one being typed: the page only exists there once saved.
              <a href={`/projects/${loaded.slug}`} target="_blank" rel="noopener" className={buttonClass("ghost", "sm")}>
                <ExternalLink aria-hidden className="size-4" />{" "}{t("View on website")}<span className="sr-only">{" "}{t("(new tab)")}</span>
              </a>
            )}
            <Button type="button" variant="outline" size="sm" onClick={cancel}>
              {dirty || isNew ? t("Cancel") : t("Back to projects")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {isNew ? t("Create project") : t("Save changes")}
            </Button>
          </>
        }
      />

      {otherServerErrors.length > 0 && (
        <div role="alert" className="mb-6 bg-danger-soft px-4 py-3 text-[0.88rem] text-danger">
          {otherServerErrors.map(([k, v]) => (
            <p key={k}>
              {k}: {v}
            </p>
          ))}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          <Section title={t("Basics")} description={t("Georgian is the main language. English and Russian are optional; empty English fields show the Georgian text, empty Russian fields the English (or Georgian) text.")}>
            <BiField label={t("Title")} required maxLength={120} ka={draft.titleKa} en={draft.titleEn} ru={draft.titleRu} onKa={setTitleKa} onEn={setTitleEn} onRu={setTitleRu} errorKa={err("titleKa")} errorEn={err("titleEn")} errorRu={err("titleRu")} />
            <div className="sm:col-span-2">
              <Field label={t("URL slug")} required error={err("slug")} hint={t("/projects/{value} · Latin letters, numbers and hyphens", { value: draft.slug || "your-project" })}>
                {(a) => (
                  <Input
                    {...a}
                    value={draft.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      set("slug", e.target.value.toLowerCase().replace(/\s+/g, "-"));
                    }}
                  />
                )}
              </Field>
            </div>
            <BiField label={t("Short description")} required maxLength={180} hint={t("Shown on project cards")} ka={draft.summaryKa} en={draft.summaryEn} ru={draft.summaryRu} onKa={(v) => set("summaryKa", v)} onEn={(v) => set("summaryEn", v)} onRu={(v) => set("summaryRu", v)} errorKa={err("summaryKa")} errorEn={err("summaryEn")} errorRu={err("summaryRu")} />
            <BiField label={t("Full description")} required multiline rows={7} hint={t("Separate paragraphs with a blank line.")} ka={draft.descriptionKa} en={draft.descriptionEn} ru={draft.descriptionRu} onKa={(v) => set("descriptionKa", v)} onEn={(v) => set("descriptionEn", v)} onRu={(v) => set("descriptionRu", v)} errorKa={err("descriptionKa")} errorEn={err("descriptionEn")} errorRu={err("descriptionRu")} />
          </Section>

          <Section title={t("Details")}>
            <BiField label={t("Location")} required maxLength={120} hint={t("e.g. Vake, Tbilisi")} ka={draft.locationKa} en={draft.locationEn} ru={draft.locationRu} onKa={(v) => set("locationKa", v)} onEn={(v) => set("locationEn", v)} onRu={(v) => set("locationRu", v)} errorKa={err("locationKa")} errorEn={err("locationEn")} errorRu={err("locationRu")} />
            <BiField label={t("City")} required maxLength={80} ka={draft.cityKa} en={draft.cityEn} ru={draft.cityRu} onKa={(v) => set("cityKa", v)} onEn={(v) => set("cityEn", v)} onRu={(v) => set("cityRu", v)} errorKa={err("cityKa")} errorEn={err("cityEn")} errorRu={err("cityRu")} />
            <Field label={t("Category")} error={err("category")}>
              {(a) => (
                <Select {...a} value={draft.category} onChange={(e) => set("category", e.target.value as ProjectCategory)}>
                  {(Object.keys(CATEGORY_LABEL) as ProjectCategory[]).map((c) => (
                    <option key={c} value={c}>
                      {t(CATEGORY_LABEL[c])}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={t("Status")} error={err("status")}>
              {(a) => (
                <Select
                  {...a}
                  value={draft.status}
                  onChange={(e) => {
                    const status = e.target.value as ProjectStatus;
                    setDraft((d) => ({ ...d, status, progress: status === "completed" ? 100 : d.progress }));
                  }}
                >
                  {(Object.keys(STATUS_LABEL) as ProjectStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {t(STATUS_LABEL[s])}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={t("Progress · {progress}%", { progress: draft.progress })} error={err("progress")} hint={t("100% marks the project completed.")}>
              {(a) => (
                <input
                  {...a}
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={draft.progress}
                  onChange={(e) => setProgress(Number(e.target.value))}
                  className="mt-3 w-full accent-(--accent)"
                />
              )}
            </Field>
            <Field label={t("Architect")} error={err("architect")}>
              {(a) => <Input {...a} value={draft.architect} onChange={(e) => set("architect", e.target.value)} />}
            </Field>
          </Section>

          <Section title={t("Schedule")}>
            <Field label={t("Start date")} required error={err("startDate")}>
              {(a) => <Input {...a} type="date" value={draft.startDate} onChange={(e) => set("startDate", e.target.value)} />}
            </Field>
            <Field label={t("Estimated completion")} required error={err("estimatedCompletion")}>
              {(a) => <Input {...a} type="date" value={draft.estimatedCompletion} onChange={(e) => set("estimatedCompletion", e.target.value)} />}
            </Field>
            <Field label={t("Completion date")} error={err("completionDate")} hint={t("Required once completed")}>
              {(a) => <Input {...a} type="date" value={draft.completionDate} onChange={(e) => set("completionDate", e.target.value)} />}
            </Field>
          </Section>

          <Section title={t("Images")}>
            <div className="sm:col-span-2">
              <p className="text-[0.82rem] font-medium text-ink-soft">{t("Cover image")}{" "}<span className="text-accent-fg">*</span>
              </p>
              <div className="mt-2 flex flex-wrap items-end gap-4">
                <div className="relative aspect-[4/3] w-48 overflow-hidden border border-line bg-paper-2">
                  {draft.cover ? <Img src={draft.cover.src} alt={t("Selected cover")} sizes="192px" /> : <span className="grid h-full place-items-center text-[0.8rem] text-muted">{t("No cover")}</span>}
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => setPicker("cover")}>
                  <ImagePlus aria-hidden className="size-4" /> {draft.cover ? t("Change cover") : t("Choose or upload cover")}
                </Button>
              </div>
              {err("coverId") && (
                <p role="alert" className="mt-1.5 text-[0.8rem] text-danger">
                  {err("coverId")}
                </p>
              )}
            </div>
            <div className="sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[0.82rem] font-medium text-ink-soft">{t("Gallery · {count} images", { count: draft.gallery.length })}</p>
                <Button type="button" variant="ghost" size="sm" onClick={() => setPicker("gallery")}>
                  <Plus aria-hidden className="size-4" />{" "}{t("Select or upload images")}</Button>
              </div>
              {err("galleryIds") && (
                <p role="alert" className="mt-1.5 text-[0.8rem] text-danger">
                  {err("galleryIds")}
                </p>
              )}
              {draft.gallery.length === 0 ? (
                <p className="mt-2 border border-dashed border-line-strong px-4 py-6 text-center text-[0.85rem] text-muted">{t("No gallery images. The project page will hide the gallery.")}</p>
              ) : (
                <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {draft.gallery.map((img, i) => (
                    <li key={img.id} className="group relative aspect-square overflow-hidden">
                      <Img src={img.src} alt={t("Gallery image {value}", { value: i + 1 })} sizes="140px" />
                      <div className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/60 to-transparent p-1 text-white">
                        <button type="button" aria-label={t("Move image {value} earlier", { value: i + 1 })} disabled={i === 0} onClick={() => set("gallery", move(draft.gallery, i, -1))} className="grid size-7 place-items-center rounded disabled:opacity-30">
                          <ArrowUp aria-hidden className="size-3.5 -rotate-90" />
                        </button>
                        <button type="button" aria-label={t("Remove image {value}", { value: i + 1 })} onClick={() => set("gallery", draft.gallery.filter((_, j) => j !== i))} className="grid size-7 place-items-center rounded">
                          <X aria-hidden className="size-3.5" />
                        </button>
                        <button type="button" aria-label={t("Move image {value} later", { value: i + 1 })} disabled={i === draft.gallery.length - 1} onClick={() => set("gallery", move(draft.gallery, i, 1))} className="grid size-7 place-items-center rounded disabled:opacity-30">
                          <ArrowDown aria-hidden className="size-3.5 -rotate-90" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Section>

          <Section title={t("Specifications")} description={t("Shown as a key facts list on the project page. Georgian label and value are required; English and Russian are optional.")}>
            <div className="min-w-0 space-y-3 sm:col-span-2">
              {draft.specs.map((s, i) => {
                const update = (patch: Partial<SpecRow>) => set("specs", draft.specs.map((x) => (x.key === s.key ? { ...x, ...patch } : x)));
                const rowError = err(`specs.${i}.labelKa`) ?? err(`specs.${i}.valueKa`) ?? err(`specs.${i}.labelEn`) ?? err(`specs.${i}.valueEn`) ?? err(`specs.${i}.labelRu`) ?? err(`specs.${i}.valueRu`);
                return (
                  <div key={s.key} className="border border-line p-3">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <SpecInput label={t("Specification {value} label (Georgian)", { value: i + 1 })} placeholder={t("Label · ქართ.")} value={s.labelKa} onChange={(v) => update({ labelKa: v })} lang="ka" />
                      <SpecInput label={t("Specification {value} value (Georgian)", { value: i + 1 })} placeholder={t("Value · ქართ.")} value={s.valueKa} onChange={(v) => update({ valueKa: v })} lang="ka" />
                      <SpecInput label={t("Specification {value} label (English)", { value: i + 1 })} placeholder={t("Label · English (optional)")} value={s.labelEn} onChange={(v) => update({ labelEn: v })} lang="en" />
                      <SpecInput label={t("Specification {value} value (English)", { value: i + 1 })} placeholder={t("Value · English (optional)")} value={s.valueEn} onChange={(v) => update({ valueEn: v })} lang="en" />
                      <SpecInput label={t("Specification {value} label (Russian)", { value: i + 1 })} placeholder={t("Label · рус.")} value={s.labelRu} onChange={(v) => update({ labelRu: v })} lang="ru" />
                      <SpecInput label={t("Specification {value} value (Russian)", { value: i + 1 })} placeholder={t("Value · рус.")} value={s.valueRu} onChange={(v) => update({ valueRu: v })} lang="ru" />
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      {rowError ? (
                        <p role="alert" className="text-[0.8rem] text-danger">
                          {rowError}
                        </p>
                      ) : (
                        <span />
                      )}
                      <IconButton label={t("Remove specification {value}", { value: i + 1 })} icon={Trash2} tone="danger" onClick={() => set("specs", draft.specs.filter((x) => x.key !== s.key))} />
                    </div>
                  </div>
                );
              })}
              <Button type="button" variant="ghost" size="sm" onClick={() => set("specs", [...draft.specs, { key: specKey(), labelKa: "", labelEn: "", labelRu: "", valueKa: "", valueEn: "", valueRu: "" }])}>
                <Plus aria-hidden className="size-4" />{" "}{t("Add specification")}</Button>
            </div>
          </Section>

          <SeoPanel
            value={draft.seo}
            onChange={(patch) => {
              set("seo", { ...draft.seo, ...patch });
              const keys = Object.keys(patch).map((k) => `seo.${k}`);
              if (keys.some((k) => serverErrors[k])) setServerErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !keys.includes(k))));
            }}
            error={err}
            fallbackTitle={draft.titleKa}
            fallbackDescription={draft.summaryKa}
            path={`/projects/${draft.slug || "…"}`}
          />
        </div>

        <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start">
          <div className="space-y-4 rounded-md border border-line bg-card p-5">
            <Toggle checked={draft.isPublished} onChange={(v) => set("isPublished", v)} label={t("Published")} description={t("Show this project on the website.")} />
            <Toggle checked={draft.featured} onChange={(v) => set("featured", v)} label={t("Featured")} description={t("Shown in Featured projects sections (Pages › add section › Featured projects): one large card and two beside it.")} />
          </div>
          {draft.cover && (
            <div className="rounded-md border border-line bg-card p-5">
              <p className="t-meta mb-3 text-muted">{t("Card preview")}</p>
              <div className="relative aspect-[4/3] overflow-hidden">
                <Img src={draft.cover.src} alt="" sizes="20rem" />
              </div>
              <p className="mt-3 font-display text-lg leading-tight">{draft.titleKa || t("Untitled project")}</p>
              <p className="mt-1 text-[0.82rem] text-muted">{draft.locationKa || t("Location")}</p>
            </div>
          )}
          {dirty && <p className="text-[0.8rem] text-warn">{t("You have unsaved changes.")}</p>}
        </aside>
      </div>

      <ImagePicker open={picker === "cover"} onClose={() => setPicker(null)} initial={draft.cover ? [draft.cover] : []} onSelect={([img]) => img && set("cover", img)} title={t("Choose a cover image")} />
      <ImagePicker open={picker === "gallery"} onClose={() => setPicker(null)} multiple initial={draft.gallery} onSelect={(imgs) => set("gallery", imgs)} title={t("Select gallery images")} />
      <ConfirmDialog
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        title={t("Discard unsaved changes?")}
        description={t("Your edits to this project will be lost.")}
        confirmLabel={t("Discard")}
        onConfirm={() => router.push("/admin/projects")}
      />
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={t("Delete \"{titleKa}\"?", { titleKa: loaded?.titleKa })}
        description={t("The project will be removed from the website and the admin. This cannot be undone.")}
        confirmLabel={t("Delete project")}
        onConfirm={() => {
          setConfirmDelete(false);
          void remove();
        }}
      />
      </ReadOnlyFieldset>
    </form>
  );
}

const KNOWN_FIELDS = new Set([
  "slug", "titleKa", "titleEn", "titleRu", "summaryKa", "summaryEn", "summaryRu", "descriptionKa", "descriptionEn", "descriptionRu", "locationKa", "locationEn", "locationRu",
  "cityKa", "cityEn", "cityRu", "category", "status", "progress", "startDate", "estimatedCompletion", "completionDate", "architect",
  "coverId", "galleryIds",
]);

function SpecInput({ label, placeholder, value, onChange, lang }: { label: string; placeholder: string; value: string; onChange: (v: string) => void; lang: string }) {
  return (
    <input
      aria-label={label}
      lang={lang}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 min-w-0 border border-line-strong bg-card px-3 text-[0.88rem] focus:border-ink focus:outline-none"
    />
  );
}

function move<T>(arr: T[], i: number, dir: -1 | 1) {
  const next = [...arr];
  [next[i], next[i + dir]] = [next[i + dir]!, next[i]!];
  return next;
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 rounded-md border border-line bg-card">
      <legend className="sr-only">{title}</legend>
      <div className="border-b border-line px-5 py-3.5">
        <h2 aria-hidden className="text-[0.95rem] font-semibold">
          {title}
        </h2>
        {description && <p className="mt-0.5 text-[0.82rem] text-muted">{description}</p>}
      </div>
      <div className="grid gap-5 p-5 sm:grid-cols-2 [&>*]:min-w-0">{children}</div>
    </fieldset>
  );
}
