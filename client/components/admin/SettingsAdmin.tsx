"use client";

import { useState, type FormEvent } from "react";
import { ImagePlus, RotateCcw, X } from "lucide-react";
import { ReadOnlyFieldset } from "@/components/admin/access";
import { BiField } from "@/components/admin/BiField";
import { ImagePicker } from "@/components/admin/ImagePicker";
import { LocationsFields, fromLocationDraft, locationProblems, toLocationDraft, type LocationDraft } from "@/components/admin/LocationsFields";
import { LoadError, ServerErrors, without } from "@/components/admin/parts";
import { PageHeader, Panel } from "@/components/admin/ui";
import { BrandLogo, type CustomLogo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Img } from "@/components/ui/Img";
import { useToast } from "@/components/ui/Toast";
import { useApiData } from "@/hooks/useApiData";
import { api, describeIssue, errorMessage, fieldErrorsFrom, orNull, type AdminSettings, type ApiImage, type SettingsInput } from "@/lib/api";
import { cx } from "@/lib/format";
import { readPoint } from "@/lib/map-places";
import { Translations, useTranslationDrafts } from "@/components/admin/Translations";
import { useT } from "@/components/admin/i18n";
import { type Translate } from "@/i18n/admin";

type Draft = {
  companyName: string;
  taglineKa: string;
  taglineEn: string;
  taglineRu: string;
  email: string;
  phone: string;
  addressKa: string;
  addressEn: string;
  addressRu: string;
  hoursKa: string;
  hoursEn: string;
  hoursRu: string;
  instagramUrl: string;
  linkedinUrl: string;
  facebookUrl: string;
  behanceUrl: string;
  whatsappNumber: string;
  messengerUsername: string;
  mapUrl: string;
  latitude: string;
  longitude: string;
  locations: LocationDraft[];
  defaultSeoDescriptionKa: string;
  defaultSeoDescriptionEn: string;
  defaultSeoDescriptionRu: string;
  defaultOgImage: ApiImage | null;
  googleSiteVerification: string;
  gtmContainerId: string;
  logoOnLight: ApiImage | null;
  logoOnDark: ApiImage | null;
  headerLogoScale: number;
  footerLogoScale: number;
};

const toDraft = (s: AdminSettings): Draft => ({
  companyName: s.companyName,
  taglineKa: s.taglineKa,
  taglineEn: s.taglineEn ?? "",
  taglineRu: s.taglineRu ?? "",
  email: s.email,
  phone: s.phone,
  addressKa: s.addressKa,
  addressEn: s.addressEn ?? "",
  addressRu: s.addressRu ?? "",
  hoursKa: s.hoursKa,
  hoursEn: s.hoursEn ?? "",
  hoursRu: s.hoursRu ?? "",
  instagramUrl: s.instagramUrl,
  linkedinUrl: s.linkedinUrl,
  facebookUrl: s.facebookUrl,
  behanceUrl: s.behanceUrl,
  whatsappNumber: s.whatsappNumber,
  messengerUsername: s.messengerUsername,
  mapUrl: s.mapUrl,
  latitude: s.latitude === null ? "" : String(s.latitude),
  longitude: s.longitude === null ? "" : String(s.longitude),
  locations: (s.locations ?? []).map(toLocationDraft),
  defaultSeoDescriptionKa: s.defaultSeoDescriptionKa,
  defaultSeoDescriptionEn: s.defaultSeoDescriptionEn ?? "",
  defaultSeoDescriptionRu: s.defaultSeoDescriptionRu ?? "",
  defaultOgImage: s.defaultOgImage,
  googleSiteVerification: s.googleSiteVerification,
  gtmContainerId: s.gtmContainerId,
  logoOnLight: s.logoOnLight,
  logoOnDark: s.logoOnDark,
  headerLogoScale: s.headerLogoScale,
  footerLogoScale: s.footerLogoScale,
});

const num = (v: string) => (v.trim() === "" ? null : Number(v.trim().replace(",", ".")));

const toInput = (d: Draft): SettingsInput => ({
  companyName: d.companyName.trim(),
  taglineKa: d.taglineKa.trim(),
  taglineEn: orNull(d.taglineEn),
  taglineRu: orNull(d.taglineRu),
  email: d.email.trim(),
  phone: d.phone.trim(),
  addressKa: d.addressKa.trim(),
  addressEn: orNull(d.addressEn),
  addressRu: orNull(d.addressRu),
  hoursKa: d.hoursKa.trim(),
  hoursEn: orNull(d.hoursEn),
  hoursRu: orNull(d.hoursRu),
  instagramUrl: d.instagramUrl.trim(),
  linkedinUrl: d.linkedinUrl.trim(),
  facebookUrl: d.facebookUrl.trim(),
  behanceUrl: d.behanceUrl.trim(),
  // People paste "+995 555 12 34 56"; the API wants digits only.
  whatsappNumber: d.whatsappNumber.replace(/[\s+()-]/g, ""),
  messengerUsername: d.messengerUsername.trim(),
  mapUrl: d.mapUrl.trim(),
  latitude: num(d.latitude),
  longitude: num(d.longitude),
  locations: d.locations.map(fromLocationDraft),
  defaultSeoDescriptionKa: d.defaultSeoDescriptionKa.trim(),
  defaultSeoDescriptionEn: orNull(d.defaultSeoDescriptionEn),
  defaultSeoDescriptionRu: orNull(d.defaultSeoDescriptionRu),
  defaultOgImageId: d.defaultOgImage?.id ?? null,
  googleSiteVerification: d.googleSiteVerification.trim(),
  gtmContainerId: d.gtmContainerId.trim(),
  logoOnLightId: d.logoOnLight?.id ?? null,
  logoOnDarkId: d.logoOnDark?.id ?? null,
  headerLogoScale: d.headerLogoScale,
  footerLogoScale: d.footerLogoScale,
});

/** The logo size range, in percent of the standard size (the API's LOGO_SCALE). */
const LOGO_SCALE = { min: 60, max: 150, step: 5 } as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_RE = /^https?:\/\/[^\s/]+\.[^\s]+$/;

function validate(d: Draft, t: Translate): Record<string, string> {
  const e: Record<string, string> = {};
  const i = toInput(d);
  if (i.companyName.length < 2) e.companyName = t("Company name is required.");
  else if (i.companyName.length > 24) e.companyName = t("At most 24 characters, so it fits the header.");
  if (i.taglineKa.length > 40) e.taglineKa = t("At most 40 characters.");
  if ((i.taglineEn ?? "").length > 40) e.taglineEn = t("At most 40 characters.");
  if ((i.taglineRu ?? "").length > 40) e.taglineRu = t("At most 40 characters.");
  if (!EMAIL.test(i.email)) e.email = t("Enter a valid email address.");
  if (!/^[\d\s+()-]+$/.test(i.phone) || i.phone.replace(/\D/g, "").length < 7) e.phone = describeIssue({ code: "invalid_phone" });
  if (i.addressKa.length < 5) e.addressKa = t("Address is required (5+ characters).");
  for (const k of ["instagramUrl", "linkedinUrl", "facebookUrl", "behanceUrl"] as const) if (i[k] && !URL_RE.test(i[k])) e[k] = describeIssue({ code: "invalid_url" });
  if (i.whatsappNumber && !/^\d{8,15}$/.test(i.whatsappNumber)) e.whatsappNumber = describeIssue({ code: "invalid_whatsapp" });
  if (i.messengerUsername && !/^[A-Za-z0-9.]+$/.test(i.messengerUsername)) e.messengerUsername = describeIssue({ code: "invalid_username" });
  if (i.latitude !== null && !(Number.isFinite(i.latitude) && i.latitude >= -90 && i.latitude <= 90)) e.latitude = t("A number from -90 to 90.");
  if (i.longitude !== null && !(Number.isFinite(i.longitude) && i.longitude >= -180 && i.longitude <= 180)) e.longitude = t("A number from -180 to 180.");
  if ((i.latitude === null) !== (i.longitude === null)) e[i.latitude === null ? "latitude" : "longitude"] = t("Fill in both, or leave both empty.");
  for (const [k, problem] of Object.entries(locationProblems(d.locations, t))) e[`locations.${k}`] = problem;
  if (i.defaultSeoDescriptionKa.length > 300) e.defaultSeoDescriptionKa = t("At most 300 characters.");
  if ((i.defaultSeoDescriptionEn ?? "").length > 300) e.defaultSeoDescriptionEn = t("At most 300 characters.");
  if ((i.defaultSeoDescriptionRu ?? "").length > 300) e.defaultSeoDescriptionRu = t("At most 300 characters.");
  if (i.googleSiteVerification && !/^[A-Za-z0-9_-]+$/.test(i.googleSiteVerification)) e.googleSiteVerification = describeIssue({ code: "invalid_token" });
  if (i.gtmContainerId && !/^GTM-[A-Z0-9]+$/.test(i.gtmContainerId)) e.gtmContainerId = describeIssue({ code: "invalid_gtm_id" });
  return e;
}

const KNOWN = new Set<string>([
  "companyName", "taglineKa", "taglineEn", "taglineRu", "email", "phone", "addressKa", "addressEn", "addressRu", "hoursKa", "hoursEn", "hoursRu",
  "instagramUrl", "linkedinUrl", "facebookUrl", "behanceUrl", "whatsappNumber", "messengerUsername", "mapUrl", "latitude", "longitude",
  "defaultSeoDescriptionKa", "defaultSeoDescriptionEn", "defaultSeoDescriptionRu", "defaultOgImageId", "googleSiteVerification", "gtmContainerId",
  "logoOnLightId", "logoOnDarkId", "headerLogoScale", "footerLogoScale",
]);

export function SettingsAdmin() {
  const t = useT();
  const { data, error, reload, update } = useApiData<AdminSettings>("/api/admin/settings");

  return (
    <>
      {error ? (
        <>
          <PageHeader title={t("Settings")} />
          <Panel>
            <LoadError message={error.message} onRetry={reload} />
          </Panel>
        </>
      ) : !data ? (
        <>
          <PageHeader title={t("Settings")} description={t("Company details shown across the public website.")} />
          <div className="h-96 animate-pulse rounded-md bg-paper-2/50" aria-busy="true" />
        </>
      ) : (
        <SettingsForm key={data.updatedAt} saved={data} onSaved={(s) => update(() => s)} />
      )}
    </>
  );
}

function SettingsForm({ saved, onSaved }: { saved: AdminSettings; onSaved: (s: AdminSettings) => void }) {
  const t = useT();
  const drafts = useTranslationDrafts();
  const toast = useToast();
  const [base] = useState(() => toDraft(saved));
  const [d, setD] = useState<Draft>(base);
  const [show, setShow] = useState(false);
  const [server, setServer] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Which image the media picker is choosing, if it is open.
  const [picker, setPicker] = useState<"defaultOgImage" | "logoOnLight" | "logoOnDark" | null>(null);

  const local = validate(d, t);
  const err = (k: string) => (show ? local[k] : undefined) ?? server[k] ?? (k === "defaultOgImage" || k === "logoOnLight" || k === "logoOnDark" ? server[`${k}Id`] : undefined);
  const logos: CustomLogo = { onLight: d.logoOnLight, onDark: d.logoOnDark };
  const dirty = JSON.stringify(d) !== JSON.stringify(base) || drafts.dirty;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    // Both numbers pasted at once, as Google Maps copies them, or a long link that says where it leads.
    const at = typeof v === "string" && (k === "latitude" || (k === "mapUrl" && !d.latitude.trim() && !d.longitude.trim())) ? readPoint(v) : null;
    setD((x) => ({ ...x, [k]: v, ...(at ? { latitude: String(at.latitude), longitude: String(at.longitude) } : {}) }));
    setServer((s) => without(s, k));
  };

  async function save(ev: FormEvent) {
    ev.preventDefault();
    setShow(true);
    if (Object.keys(local).length) {
      toast({ tone: "error", title: t("Check the highlighted fields") });
      return;
    }
    setSaving(true);
    setGeneral(null);
    try {
      const body = toInput(d);
      await drafts.save(body);
      const next = await api<AdminSettings>("/api/admin/settings", { method: "PUT", body });
      toast({ tone: "success", title: t("Settings saved"), body: t("The website now uses these details.") });
      onSaved(next);
    } catch (e) {
      setServer(fieldErrorsFrom(e));
      setGeneral(errorMessage(e));
      toast({ tone: "error", title: t("Could not save"), body: errorMessage(e) });
      setSaving(false);
    }
  }

  const text = (k: keyof Draft, label: string, extra: { required?: boolean; hint?: string; placeholder?: string; type?: string; className?: string } = {}) => (
    <Field label={t(label)} required={extra.required} error={err(k)} hint={extra.hint} className={extra.className}>
      {(a) => <Input {...a} type={extra.type ?? "text"} placeholder={extra.placeholder} value={d[k] as string} onChange={(ev) => set(k, ev.target.value)} />}
    </Field>
  );

  return (
    <Translations drafts={drafts}>
    <form onSubmit={save} noValidate>
      <ReadOnlyFieldset>
      <PageHeader
        title={t("Settings")}
        description={t("Company details shown across the public website.")}
        actions={
          <>
            <Button type="button" variant="outline" size="sm" disabled={!dirty || saving} onClick={() => { setD(base); drafts.discard(); }}>{t("Discard")}</Button>
            <Button type="submit" size="sm" loading={saving} disabled={!dirty}>{t("Save changes")}</Button>
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-6">
          {general && <ServerErrors message={general} fields={server} known={KNOWN} />}
          <Panel title={t("Brand")} bodyClassName="grid gap-5 p-5 sm:grid-cols-2">
            {text("companyName", "Company name", { required: true, hint: `${d.companyName.length}/24` })}
            <BiField label={t("Tagline")} maxLength={40} hint={t("Kept for later: the current design does not show it. The big gold line of the home page is edited under Pages › Home.")} ka={d.taglineKa} en={d.taglineEn} ru={d.taglineRu} onKa={(v) => set("taglineKa", v)} onEn={(v) => set("taglineEn", v)} onRu={(v) => set("taglineRu", v)} errorKa={err("taglineKa")} errorEn={err("taglineEn")} errorRu={err("taglineRu")} />
          </Panel>

          <Panel title={t("Logo")} bodyClassName="grid gap-6 p-5 sm:grid-cols-2">
            <p className="text-[0.85rem] text-muted sm:col-span-2">{t("The official MANI DEVELOPMENT logo is used until you choose your own. For your own, use PNG files with a transparent background, at least 600 px wide. The website’s header and menu are dark, so they show the logo for dark backgrounds (with one file only, that file).")}</p>
            {(
              [
                { key: "logoOnLight", label: t("Logo for light backgrounds"), hint: t("Dark artwork. Not shown by the current design (every logo spot is dark); kept for later."), bg: "bg-[#bdb8ad]", tone: "black" },
                { key: "logoOnDark", label: t("Logo for dark backgrounds"), hint: t("Light or gold artwork: the website's dark header, its phone menu and the “page not found” screen."), bg: "bg-[#1f1e1b]", tone: "gold" },
              ] as const
            ).map((slot) => (
              <div key={slot.key}>
                <p className="text-[0.82rem] font-medium text-ink-soft">{slot.label}</p>
                {/* Two lines tall, so the two previews line up side by side. */}
                <p className="mt-0.5 text-[0.8rem] text-muted sm:min-h-[2.6em]">{slot.hint}</p>
                <div className={cx("mt-2 flex h-20 items-center border border-line px-4", slot.bg)}>
                  <BrandLogo tone={slot.tone} logos={logos} className="[--logo-h:1.9rem]" />
                </div>
                <p className="mt-1.5 text-[0.78rem] text-muted">{d[slot.key] ? t("Your own file") : d[slot.key === "logoOnLight" ? "logoOnDark" : "logoOnLight"] ? t("Uses your other file") : t("Official logo")}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setPicker(slot.key)}>
                    <ImagePlus aria-hidden className="size-4" /> {d[slot.key] ? t("Change") : t("Choose your own")}
                  </Button>
                  {d[slot.key] && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => set(slot.key, null)}>
                      <X aria-hidden className="size-4" />{" "}{t("Remove")}</Button>
                  )}
                </div>
                {err(slot.key) && (
                  <p role="alert" className="mt-1.5 text-[0.8rem] text-danger">
                    {err(slot.key)}
                  </p>
                )}
              </div>
            ))}
            {/* The footer of the current design has no logo, so only the header size is offered; the
                footer size is kept as it is. */}
            {(
              [
                { key: "headerLogoScale", label: t("Size in the header") },
              ] as const
            ).map((slot) => (
              <Field key={slot.key} label={`${slot.label}: ${d[slot.key]}%`} error={err(slot.key)} hint={t("From {min}% to {max}%. 100% is the standard size.", { min: LOGO_SCALE.min, max: LOGO_SCALE.max })}>
                {(a) => (
                  <div className="mt-2 flex items-center gap-3">
                    <input
                      {...a}
                      type="range"
                      min={LOGO_SCALE.min}
                      max={LOGO_SCALE.max}
                      step={LOGO_SCALE.step}
                      value={d[slot.key]}
                      onChange={(e) => set(slot.key, Number(e.target.value))}
                      className="w-full accent-(--accent)"
                    />
                    <Button type="button" variant="ghost" size="sm" disabled={d[slot.key] === 100} onClick={() => set(slot.key, 100)} aria-label={t("{label}: back to 100%", { label: slot.label })} title={t("Back to 100%")}>
                      <RotateCcw aria-hidden className="size-4" />
                    </Button>
                  </div>
                )}
              </Field>
            ))}
          </Panel>

          <Panel title={t("Contact")} bodyClassName="grid gap-5 p-5 sm:grid-cols-2">
            {text("email", "Email", { required: true, type: "email", hint: t("Contact form messages are sent here.") })}
            {text("phone", "Phone", { required: true, type: "tel" })}
            <BiField label={t("Address")} required maxLength={200} ka={d.addressKa} en={d.addressEn} ru={d.addressRu} onKa={(v) => set("addressKa", v)} onEn={(v) => set("addressEn", v)} onRu={(v) => set("addressRu", v)} errorKa={err("addressKa")} errorEn={err("addressEn")} errorRu={err("addressRu")} />
            <BiField label={t("Opening hours")} maxLength={100} ka={d.hoursKa} en={d.hoursEn} ru={d.hoursRu} onKa={(v) => set("hoursKa", v)} onEn={(v) => set("hoursEn", v)} onRu={(v) => set("hoursRu", v)} errorKa={err("hoursKa")} errorEn={err("hoursEn")} errorRu={err("hoursRu")} />
          </Panel>

          <Panel title={t("Chat buttons")} bodyClassName="grid gap-5 p-5 sm:grid-cols-2">
            {text("whatsappNumber", "WhatsApp number", { hint: t("With country code, digits only, e.g. 995555123456. Empty = no WhatsApp button."), placeholder: "995555123456", type: "tel" })}
            {text("messengerUsername", "Messenger username", { hint: t("The name in messenger.com/t/…, e.g. manidevelopment1. Empty = no Messenger button."), placeholder: t("manidevelopment1") })}
          </Panel>

          <Panel title={t("Map")} bodyClassName="grid gap-5 p-5 sm:grid-cols-2">
            {text("mapUrl", "Google Maps link", { hint: t("In Google Maps: Share → Copy link. Empty = no map link."), placeholder: t("https://maps.app.goo.gl/…"), type: "url", className: "sm:col-span-2" })}
            {(!d.latitude.trim() || !d.longitude.trim()) && d.locations.length > 0 && (
              <p role="note" className="rounded-md border border-gold bg-gold/10 px-4 py-3 text-[0.88rem] sm:col-span-2">
                {t("The main office has no point yet, so it gets no marker on the map beside the other locations. In Google Maps, right-click your office, click the numbers to copy them, and paste them under Latitude.")}
              </p>
            )}
            {text("latitude", "Latitude", { hint: t("Optional, for the map pin, e.g. 41.7151"), placeholder: "41.7151", type: "text" })}
            {text("longitude", "Longitude", { hint: t("Optional, e.g. 44.7871"), placeholder: "44.7871", type: "text" })}
            <div className="sm:col-span-2">
              <p className="text-[0.88rem] font-medium">{t("More locations")}</p>
              <p className="mt-0.5 mb-3 text-[0.8rem] text-muted">{t("Each one gets a black marker with the logo, beside the main office.")}</p>
              <LocationsFields value={d.locations} onChange={(v) => set("locations", v)} errorFor={(k) => err(`locations.${k}`)} />
            </div>
          </Panel>

          <Panel title={t("Social links")} bodyClassName="grid gap-5 p-5 sm:grid-cols-2">
            {text("facebookUrl", "Facebook", { type: "url", placeholder: t("https://") })}
            {text("instagramUrl", "Instagram", { type: "url", placeholder: t("https://") })}
            {text("linkedinUrl", "LinkedIn", { type: "url", placeholder: t("https://") })}
            {text("behanceUrl", "Behance", { type: "url", placeholder: t("https://") })}
          </Panel>

          <Panel title={t("Search engines and sharing")} bodyClassName="grid gap-5 p-5 sm:grid-cols-2">
            <BiField
              label={t("Default description")}
              multiline
              rows={3}
              maxLength={300}
              hint={t("Used when a page has no description of its own")}
              ka={d.defaultSeoDescriptionKa}
              en={d.defaultSeoDescriptionEn}
              ru={d.defaultSeoDescriptionRu}
              onKa={(v) => set("defaultSeoDescriptionKa", v)}
              onEn={(v) => set("defaultSeoDescriptionEn", v)}
              onRu={(v) => set("defaultSeoDescriptionRu", v)}
              errorKa={err("defaultSeoDescriptionKa")}
              errorEn={err("defaultSeoDescriptionEn")}
              errorRu={err("defaultSeoDescriptionRu")}
            />
            <div className="sm:col-span-2">
              <p className="text-[0.82rem] font-medium text-ink-soft">{t("Default share image")}</p>
              <p className="mt-0.5 text-[0.8rem] text-muted">{t("Shown when a link to the site is shared and the page has no image of its own. Best at 1200×630.")}</p>
              <div className="mt-2 flex flex-wrap items-end gap-3">
                <div className="relative aspect-[1200/630] w-48 overflow-hidden border border-line bg-paper-2">
                  {d.defaultOgImage && <Img src={d.defaultOgImage.src} alt={t("Default share image")} sizes="192px" />}
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => setPicker("defaultOgImage")}>
                  <ImagePlus aria-hidden className="size-4" /> {d.defaultOgImage ? t("Change") : t("Choose image")}
                </Button>
                {d.defaultOgImage && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => set("defaultOgImage", null)}>
                    <X aria-hidden className="size-4" />{" "}{t("Remove")}</Button>
                )}
              </div>
              {err("defaultOgImage") && (
                <p role="alert" className="mt-1.5 text-[0.8rem] text-danger">
                  {err("defaultOgImage")}
                </p>
              )}
            </div>
            {text("googleSiteVerification", "Google verification code", { hint: t("From Google Search Console (HTML tag method): only the content value.") })}
            {text("gtmContainerId", "Google Tag Manager ID", { hint: t("Looks like GTM-XXXXXXX. Empty = no Tag Manager."), placeholder: t("GTM-") })}
          </Panel>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start">
          <div className="rounded-md border border-line bg-card p-5">
            <p className="t-meta text-muted">{t("Logo preview")}</p>
            {/* The logo as the website shows it, at the size chosen in the Logo panel (unsaved changes
                included): gold on the dark header bar over the concrete, at its phone and computer heights.
                The company name and tagline above do not change the logo. */}
            <div className="mt-4 grid gap-3">
              <div>
                <p className="mb-1.5 text-[0.78rem] text-muted">{t("Header, computer · {headerLogoScale}%", { headerLogoScale: d.headerLogoScale })}</p>
                <div className="flex h-[4.25rem] items-center overflow-hidden rounded-[6px] bg-[#bdb8ad]">
                  <div className="flex h-full w-full items-center bg-[rgb(40_40_38/0.82)] px-4">
                    <BrandLogo tone="gold" logos={logos} scale={d.headerLogoScale} className="[--logo-h:2.375rem]" />
                  </div>
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-[0.78rem] text-muted">{t("Header, phone · {headerLogoScale}%", { headerLogoScale: d.headerLogoScale })}</p>
                <div className="flex h-[4.25rem] w-[min(100%,20rem)] items-center overflow-hidden rounded-[6px] bg-[rgb(20_19_15)] px-4">
                  <BrandLogo tone="gold" logos={logos} scale={d.headerLogoScale} className="[--logo-h:2rem]" />
                </div>
              </div>
            </div>
          </div>
          {dirty && <p className="text-[0.8rem] text-warn">{t("Unsaved changes. The website still shows the previous details.")}</p>}
        </aside>
      </div>
      <ImagePicker
        open={picker !== null}
        onClose={() => setPicker(null)}
        initial={picker && d[picker] ? [d[picker]] : []}
        onSelect={([img]) => img && picker && set(picker, img)}
        title={picker === "defaultOgImage" ? t("Choose a share image") : picker === "logoOnDark" ? t("Choose the logo for dark backgrounds") : t("Choose the logo for light backgrounds")}
      />
      </ReadOnlyFieldset>
    </form>
    </Translations>
  );
}
