"use client";

// The company's other locations (branches, sites, showrooms) beside the main office: in Admin ›
// Settings › Map, the only place where they are added and deleted. Each one gets a marker on the map.
import { MapPin, Plus, Trash2 } from "lucide-react";
import { BiField } from "@/components/admin/BiField";
import { useT } from "@/components/admin/i18n";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import type { AdminLocation } from "@/lib/api";
import { readPoint } from "@/lib/map-places";
import type { Translate } from "@/i18n/admin";

export const LOCATIONS_MAX = 20;

/** While typing, the point is one text ("41.7151, 44.7471"). */
export type LocationDraft = Omit<AdminLocation, "latitude" | "longitude"> & { point: string };
export const toLocationDraft = ({ latitude, longitude, ...rest }: AdminLocation): LocationDraft => ({ ...rest, point: latitude === null || longitude === null ? "" : `${latitude}, ${longitude}` });
export function fromLocationDraft({ point, ...l }: LocationDraft): AdminLocation {
  const text = (v: string | null) => v?.trim() || null;
  const at = readPoint(point) ?? readPoint(l.mapUrl);
  return { ...l, nameKa: l.nameKa.trim(), nameEn: text(l.nameEn), nameRu: text(l.nameRu), addressKa: l.addressKa.trim(), addressEn: text(l.addressEn), addressRu: text(l.addressRu), mapUrl: l.mapUrl.trim(), latitude: at?.latitude ?? null, longitude: at?.longitude ?? null };
}

/** What is wrong with the list, by "<place in the list>.<field>". */
export function locationProblems(list: LocationDraft[], t: Translate): Record<string, string> {
  const e: Record<string, string> = {};
  list.forEach((l, i) => {
    if (!l.nameKa.trim()) e[`${i}.nameKa`] = t("The Georgian name is required.");
    if (l.mapUrl.trim() && !/^https?:\/\/[^\s/]+\.[^\s]+$/.test(l.mapUrl.trim())) e[`${i}.mapUrl`] = t("Enter a full link that starts with https://");
    if (l.point.trim() && !readPoint(l.point)) e[`${i}.point`] = t("Two numbers with a comma between them, e.g. 41.7151, 44.7471");
    // Without its exact point a place can't get its marker on the map; an address alone isn't enough.
    else if (fromLocationDraft(l).latitude === null) e[`${i}.point`] = t("The point on the map is required: the marker stands on it.");
  });
  return e;
}

export function LocationsFields({ value, onChange, errorFor }: { value: LocationDraft[]; onChange: (next: LocationDraft[]) => void; errorFor: (field: string) => string | undefined }) {
  const t = useT();
  const set = (id: string, patch: Partial<LocationDraft>) => onChange(value.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  return (
    <div className="grid gap-4">
      {value.map((l, i) => (
        <fieldset key={l.id} className="grid gap-4 rounded-md border border-line p-4">
          <legend className="flex items-center gap-1.5 px-1 text-[0.88rem] font-semibold">
            <MapPin aria-hidden className="size-4" /> {l.nameKa || t("Location {value}", { value: i + 1 })}
          </legend>
          <BiField label={t("Location name")} required maxLength={80} ka={l.nameKa} en={l.nameEn ?? ""} ru={l.nameRu ?? ""} onKa={(nameKa) => set(l.id, { nameKa })} onEn={(nameEn) => set(l.id, { nameEn })} onRu={(nameRu) => set(l.id, { nameRu })} errorKa={errorFor(`${i}.nameKa`)} errorEn={errorFor(`${i}.nameEn`)} errorRu={errorFor(`${i}.nameRu`)} />
          <BiField label={t("Location address")} maxLength={200} ka={l.addressKa} en={l.addressEn ?? ""} ru={l.addressRu ?? ""} onKa={(addressKa) => set(l.id, { addressKa })} onEn={(addressEn) => set(l.id, { addressEn })} onRu={(addressRu) => set(l.id, { addressRu })} errorKa={errorFor(`${i}.addressKa`)} errorEn={errorFor(`${i}.addressEn`)} errorRu={errorFor(`${i}.addressRu`)} />
          <Field label={t("Point on the map")} required error={errorFor(`${i}.point`) ?? errorFor(`${i}.latitude`)} hint={t("In Google Maps, right-click the place and click the numbers to copy them, then paste them here.")}>
            {(a) => <Input {...a} value={l.point} placeholder="41.7151, 44.7471" onChange={(e) => set(l.id, { point: e.target.value })} />}
          </Field>
          <Field label={t("Location's Google Maps link")} error={errorFor(`${i}.mapUrl`)} hint={t("Optional. Opens when a visitor asks for the way.")}>
            {(a) => (
              <Input
                {...a}
                type="url"
                value={l.mapUrl}
                placeholder="https://maps.app.goo.gl/…"
                onChange={(e) => {
                  // A long link says where it leads, so the point needn't be typed as well.
                  const at = l.point.trim() ? null : readPoint(e.target.value);
                  set(l.id, { mapUrl: e.target.value, ...(at ? { point: `${at.latitude}, ${at.longitude}` } : {}) });
                }}
              />
            )}
          </Field>
          <Button type="button" variant="ghost" size="sm" className="justify-self-start" onClick={() => onChange(value.filter((x) => x.id !== l.id))} aria-label={t("Delete the location {name}", { name: l.nameKa || String(i + 1) })}>
            <Trash2 aria-hidden className="size-4" /> {t("Delete")}
          </Button>
        </fieldset>
      ))}
      {value.length < LOCATIONS_MAX && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          onClick={() => onChange([...value, { id: crypto.randomUUID(), nameKa: "", nameEn: "", nameRu: "", addressKa: "", addressEn: "", addressRu: "", mapUrl: "", point: "" }])}
        >
          <Plus aria-hidden className="size-4" /> {t("Add a location")}
        </Button>
      )}
    </div>
  );
}
