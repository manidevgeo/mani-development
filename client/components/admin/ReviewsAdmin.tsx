"use client";

import { useState, type FormEvent } from "react";
import { Check, EyeOff, House, Star, Trash2 } from "lucide-react";
import { BiField } from "@/components/admin/BiField";
import { useCan } from "@/components/admin/access";
import { LoadError } from "@/components/admin/parts";
import { EmptyState, FilterTabs, PageHeader, Panel } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import { announceAdminChange, api, ApiError, errorMessage, REVIEWS_ON_HOME, type AdminReview, type ReviewList, type ReviewStatus } from "@/lib/api";
import { cx, formatDate } from "@/lib/format";
import { Translations, useTranslationDrafts } from "@/components/admin/Translations";
import { useT } from "@/components/admin/i18n";
import { msg } from "@/i18n/admin";
import enHome from "@/i18n/locales/en/home.json";
import kaHome from "@/i18n/locales/ka/home.json";
import ruHome from "@/i18n/locales/ru/home.json";

const LANGUAGE = { ka: msg("Georgian"), en: msg("English"), ru: msg("Russian") } as const;
const EMPTY: Record<ReviewStatus, { title: string; body: string }> = {
  pending: { title: msg("Nothing waiting"), body: msg("New reviews from visitors will show up here for you to approve.") },
  approved: { title: msg("No approved reviews"), body: msg("Approve a review, then pick it here to show it on the home page.") },
  rejected: { title: msg("No hidden reviews"), body: msg("Reviews you hide are kept here.") },
};

function RatingStars({ rating }: { rating: number }) {
  const t = useT();
  return (
    <span role="img" aria-label={t("{rating} out of 5 stars", { rating })} className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} aria-hidden className={cx("size-4", n <= rating ? "fill-accent text-accent-fg" : "text-line-strong")} />
      ))}
    </span>
  );
}

export function ReviewsAdmin() {
  const t = useT();
  const [status, setStatus] = useState<ReviewStatus>("pending");
  const list = useApiData<ReviewList>(`/api/admin/reviews?status=${status}`);
  const toast = useToast();
  const [toDelete, setToDelete] = useState<AdminReview | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const data = list.data;
  const rows = data?.items ?? [];
  const counts = data?.counts;

  const onHome = counts?.home ?? 0;
  const homeFull = onHome >= REVIEWS_ON_HOME;

  /** Approve or hide it (`status`), or put it on the home page or take it off (`onHome`). */
  async function change(r: AdminReview, body: { status: ReviewStatus } | { onHome: boolean }) {
    setBusy(r.id);
    try {
      await api<AdminReview>(`/api/admin/reviews/${r.id}`, { method: "PATCH", body });
      list.reload();
      announceAdminChange();
      const title =
        "onHome" in body
          ? body.onHome
            ? t("Shown on the home page")
            : t("Taken off the home page")
          : body.status === "approved"
            ? t("Review approved")
            : t("Review hidden");
      toast({ tone: "success", title, body: r.fullName });
    } catch (err) {
      toast({ tone: "error", title: t("Could not change"), body: errorMessage(err) });
      // Someone else may have changed or deleted it: show the list as it is now.
      list.reload();
    } finally {
      setBusy(null);
    }
  }

  async function remove(r: AdminReview) {
    setDeleting(true);
    try {
      await api(`/api/admin/reviews/${r.id}`, { method: "DELETE" });
      list.reload();
      announceAdminChange();
      toast({ tone: "success", title: t("Review deleted") });
      setToDelete(null);
    } catch (err) {
      toast({ tone: "error", title: t("Could not delete"), body: errorMessage(err) });
      if (err instanceof ApiError && err.status === 404) setToDelete(null);
      list.reload();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <PageHeader
        title={t("Reviews")}
        description={t("Approve visitors' reviews, then pick up to {max} of them for the home page. Changes appear on the website within a few minutes.", { max: REVIEWS_ON_HOME })}
      />
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line p-3">
          <FilterTabs
            label={t("Filter reviews")}
            value={status}
            onChange={setStatus}
            options={[
              { value: "pending", label: t("Waiting"), count: counts?.pending },
              { value: "approved", label: t("Approved"), count: counts?.approved },
              { value: "rejected", label: t("Hidden"), count: counts?.rejected },
            ]}
          />
          {counts && (
            <p className="flex items-center gap-1.5 px-1 text-[0.85rem] text-muted">
              <House aria-hidden className="size-4" />
              {t("On the home page: {count} of {max}", { count: onHome, max: REVIEWS_ON_HOME })}
            </p>
          )}
        </div>
        {list.error && !data ? (
          <LoadError message={list.error.message} onRetry={list.reload} />
        ) : !data ? (
          <div className="h-64 animate-pulse bg-paper-2/50" aria-busy="true" />
        ) : rows.length === 0 ? (
          <EmptyState icon={Star} title={t(EMPTY[status].title)} body={t(EMPTY[status].body)} />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium break-words">{r.fullName}</span>
                    <RatingStars rating={r.rating} />
                    {r.onHome && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[0.75rem] font-medium text-accent-ink">
                        <House aria-hidden className="size-3.5" />
                        {t("On the home page")}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-[0.92rem] break-words whitespace-pre-line">{r.text}</p>
                  <p className="t-meta mt-2 text-muted">
                    {t("{language}, sent", { language: t(LANGUAGE[r.locale]) })}{" "}{formatDate(r.createdAt, t)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {r.status === "approved" &&
                    (r.onHome ? (
                      <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => void change(r, { onHome: false })}>
                        <House aria-hidden className="size-4" />{" "}{t("Take off the home page")}</Button>
                    ) : (
                      <Button
                        size="sm"
                        disabled={busy === r.id || homeFull}
                        title={homeFull ? t("The home page already shows {max} reviews. Take one off first.", { max: REVIEWS_ON_HOME }) : undefined}
                        onClick={() => void change(r, { onHome: true })}
                      >
                        <House aria-hidden className="size-4" />{" "}{t("Show on the home page")}</Button>
                    ))}
                  {r.status !== "approved" && (
                    <Button size="sm" disabled={busy === r.id} onClick={() => void change(r, { status: "approved" })}>
                      <Check aria-hidden className="size-4" />{" "}{t("Approve")}</Button>
                  )}
                  {r.status !== "rejected" && (
                    <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => void change(r, { status: "rejected" })}>
                      <EyeOff aria-hidden className="size-4" />{" "}{t("Hide")}</Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setToDelete(r)} aria-label={t("Delete review by {fullName}", { fullName: r.fullName })}>
                    <Trash2 aria-hidden className="size-4" />{" "}{t("Delete")}</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={t("Delete this review?")}
        description={t("The review by {value} will be permanently removed.", { value: toDelete?.fullName ?? "" })}
        confirmLabel={t("Delete")}
        loading={deleting}
        onConfirm={() => toDelete && void remove(toDelete)}
      />
      <ThanksMessage />
    </>
  );
}

type Thanks = { titleKa: string; titleEn: string; titleRu: string; bodyKa: string; bodyEn: string; bodyRu: string };
const NO_THANKS: Thanks = { titleKa: "", titleEn: "", titleRu: "", bodyKa: "", bodyEn: "", bodyRu: "" };

/** The website's own words in each language: shown greyed in an empty box, and used while it stays empty. */
const BUILT_IN = {
  title: { ka: kaHome.reviews.form.thanksTitle, en: enHome.reviews.form.thanksTitle, ru: ruHome.reviews.form.thanksTitle },
  body: { ka: kaHome.reviews.form.thanksBody, en: enHome.reviews.form.thanksBody, ru: ruHome.reviews.form.thanksBody },
};

/**
 * What a visitor reads after sending a review, in each language. An empty box keeps the website's
 * own text in that language. Added languages translate it in Admin › Languages, like other texts.
 */
function ThanksMessage() {
  const t = useT();
  const drafts = useTranslationDrafts();
  const toast = useToast();
  const canEdit = useCan("reviews", "edit");
  const loaded = useApiData<Thanks>("/api/admin/reviews/message");
  // The edits; null = as saved.
  const [edited, setEdited] = useState<Thanks | null>(null);
  const [saving, setSaving] = useState(false);
  const saved = loaded.data;
  const draft = edited ?? saved ?? NO_THANKS;
  const dirty = !!saved && ((Object.keys(NO_THANKS) as (keyof Thanks)[]).some((k) => draft[k] !== saved[k]) || drafts.dirty);

  const set = (key: keyof Thanks) => (value: string) => setEdited({ ...draft, [key]: value });

  async function save(ev: FormEvent) {
    ev.preventDefault();
    setSaving(true);
    try {
      await drafts.save(draft);
      const next = await api<Thanks>("/api/admin/reviews/message", { method: "PUT", body: draft });
      loaded.update(() => next);
      setEdited(null);
      announceAdminChange();
      toast({ tone: "success", title: t("Message saved") });
    } catch (err) {
      toast({ tone: "error", title: t("Could not save"), body: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Translations drafts={drafts}>
    <Panel title={t("Message after sending a review")} className="mt-6">
      {loaded.error && !saved ? (
        <LoadError message={loaded.error.message} onRetry={loaded.reload} />
      ) : !saved ? (
        <div className="h-48 animate-pulse bg-paper-2/50" aria-busy="true" />
      ) : (
        <form onSubmit={(ev) => void save(ev)} className="grid gap-5 p-5">
          <p className="text-[0.85rem] text-muted">
            {t("Visitors see this after they send a review. Leave a language empty to keep the website's own text (shown in grey).")}
          </p>
          <fieldset disabled={!canEdit} className="grid min-w-0 gap-5">
            <BiField
              label={t("Title")}
              maxLength={80}
              ka={draft.titleKa}
              en={draft.titleEn}
              ru={draft.titleRu}
              onKa={set("titleKa")}
              onEn={set("titleEn")}
              onRu={set("titleRu")}
              placeholders={BUILT_IN.title}
              exact
            />
            <BiField
              label={t("Text")}
              multiline
              rows={3}
              maxLength={300}
              ka={draft.bodyKa}
              en={draft.bodyEn}
              ru={draft.bodyRu}
              onKa={set("bodyKa")}
              onEn={set("bodyEn")}
              onRu={set("bodyRu")}
              placeholders={BUILT_IN.body}
              exact
            />
          </fieldset>
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" loading={saving} disabled={!dirty || saving}>
                {t("Save message")}
              </Button>
              {dirty && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setEdited(null)}>
                  {t("Cancel")}
                </Button>
              )}
            </div>
          )}
        </form>
      )}
    </Panel>
    </Translations>
  );
}
