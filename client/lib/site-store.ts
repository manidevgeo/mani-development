// The live editor's state for everything outside the page's own sections: services, people, slides,
// testimonials, menu labels, company details, the website's fixed texts, and the look of single
// texts and containers (components/site-edit/SiteEdit.tsx names them by key). It loads the admin's
// own records, keeps what is changed, and saves only that. Records are read again just before saving,
// so a change made meanwhile in the admin panel stays. Pure (the API is handed in), so `npm test` can load it.
import { cleanElementStyle, patchElement, type ElementStyle, type ElementStylePatch, type ElementStyles } from "./style.ts";
import type { ApiImage } from "./api.ts";
import { inOrder, moveItem } from "./card-order.ts";
import { baseText, type BaseLocale, type BuiltInTexts, type TranslationDrafts } from "./translation-drafts.ts";

type Rec = Record<string, unknown>;
type Request = <T>(path: string, options?: { method?: "PUT" | "PATCH"; body?: unknown }) => Promise<T>;
type Area = "services" | "team" | "slider" | "testimonials" | "navigation" | "settings";

const SUFFIX: Record<BaseLocale, "Ka" | "En" | "Ru"> = { ka: "Ka", en: "En", ru: "Ru" };
const LOCALES: BaseLocale[] = ["ka", "en", "ru"];
const three = (...stems: string[]) => stems.flatMap((stem) => LOCALES.map((l) => stem + SUFFIX[l]));

/** The admin's lists: where they are and what a save sends (the rest of a record is read only). */
const LISTS: Record<string, { area: Area; url: string; input: string[] }> = {
  service: { area: "services", url: "/api/admin/services", input: ["slug", ...three("title", "summary", "description", "features"), "imageId", "visible"] },
  team: { area: "team", url: "/api/admin/team", input: [...three("name", "role", "bio"), "photoId", "visible"] },
  slide: { area: "slider", url: "/api/admin/slides", input: ["imageId", ...three("heading", "text", "ctaLabel"), "ctaUrl", "isPublished"] },
  testimonial: { area: "testimonials", url: "/api/admin/testimonials", input: [...three("quote", "author", "role"), "projectId", "published"] },
  nav: { area: "navigation", url: "/api/admin/navigation", input: ["location", ...three("label"), "pageId", "url", "newTab", "visible"] },
};
const SETTINGS_URL = "/api/admin/settings";
/** What the settings answer has besides the fields a save sends. */
const SETTINGS_EXTRA = new Set(["defaultOgImage", "logoOnLight", "logoOnDark", "updatedAt"]);

/** Photos the site shows from the admin's records: the field a save sends, and the photo itself beside it. */
const IMAGES: Record<string, { id: string; image: string }> = {
  "team.photo": { id: "photoId", image: "photo" },
  "slide.image": { id: "imageId", image: "image" },
  // The one file every place of the website draws (they are all dark).
  "settings.logo": { id: "logoOnDarkId", image: "logoOnDark" },
};

/** The API's limits (server/src/modules/site). */
const MAX: Record<string, number> = {
  "service.title": 80, "service.summary": 200, "service.description": 2000, "service.features": 100,
  "team.name": 100, "team.role": 100, "team.bio": 600,
  "slide.heading": 120, "slide.text": 300, "slide.ctaLabel": 40,
  "testimonial.quote": 400, "testimonial.author": 100, "testimonial.role": 100,
  "nav.label": 40, "settings.phone": 40, "settings.email": 254, "settings.address": 200, "location.name": 80, "location.address": 200,
};
const UI_MAX = 1000;
const NONE: Record<string, string> = {};

type Look = { texts: Record<BaseLocale, Record<string, string>>; styles: ElementStyles };
/** The language on the page: a built-in one, or an added one with the language it starts from. */
export type ShownLanguage = { code: string; name: string; added: BaseLocale | null };
export type SiteField = { value: string; /** What visitors see while it is empty. */ fallback: string; editable: boolean; maxLength: number };
export type SaveProblem = { key: string; error: unknown };

type Place = { kind: string; record: string; stem: string; item: number | null; /** One of the company's places, kept in the settings. */ location?: string };
function placeOf(key: string): Place | null {
  const [kind = "", a = "", b = "", c] = key.split(".");
  if (kind === "location" && a && b) return { kind, record: "settings", stem: b, item: null, location: a };
  if (kind === "settings") return { kind, record: "settings", stem: a, item: null };
  if (!(kind in LISTS) || !a || !b) return null;
  return { kind, record: `${kind}.${a}`, stem: b, item: c === undefined ? null : Number(c) };
}

const lines = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
const records = (v: unknown) => (Array.isArray(v) ? (v as Rec[]) : []);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const pick = (rec: Rec, keys: string[]) => Object.fromEntries(keys.filter((k) => k in rec).map((k) => [k, rec[k]]));

/** The record was deleted in the admin panel while its text was edited here. */
export class GoneError extends Error {}

export class SiteStore {
  private readonly request: Request;
  private readonly can: (area: Area, level: "view" | "edit") => boolean;
  private readonly drafts: TranslationDrafts;
  /** The website's own wording, by language and "namespace:key". */
  private readonly wording: Record<BaseLocale, Record<string, string>>;
  private version = 0;
  private readonly listeners = new Set<() => void>();

  private saved = new Map<string, Rec>();
  private current = new Map<string, Rec>();
  /** The ids of a list in the order the website draws them, once it was changed here. */
  private orders = new Map<string, string[]>();
  /** The order last saved here: the page was drawn with the one before it. */
  private shownOrders = new Map<string, string[]>();
  private savedLook: Look | null = null;
  private look: Look | null = null;
  /** The added languages' fixed texts, by language code. */
  private savedUi = new Map<string, Record<string, string>>();
  private ui = new Map<string, Record<string, string>>();
  language: ShownLanguage;

  constructor(options: { request: Request; can: (area: Area, level: "view" | "edit") => boolean; drafts: TranslationDrafts; wording: Record<BaseLocale, Record<string, string>>; language: ShownLanguage }) {
    this.request = options.request;
    this.can = options.can;
    this.drafts = options.drafts;
    this.wording = options.wording;
    this.language = options.language;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getVersion = () => this.version;
  private changed() {
    this.version++;
    this.listeners.forEach((l) => l());
  }

  show(language: ShownLanguage) {
    this.language = language;
    this.changed();
  }

  // ─── Loading ───

  /** Reads what this admin may see. A list that can't be read simply stays as the page shows it. */
  async load() {
    const get = async <T,>(area: Area, url: string): Promise<T | null> => {
      if (!this.can(area, "view")) return null;
      try {
        return await this.request<T>(url);
      } catch {
        return null;
      }
    };
    const [look, languages, settings, ...lists] = await Promise.all([
      // Everyone who edits pages may read the looks, whatever their settings access.
      this.request<Look>("/api/admin/site-look").catch(() => null),
      get<{ items: { code: string; uiStrings: Record<string, string> }[] }>("settings", "/api/admin/languages"),
      get<Rec>("settings", SETTINGS_URL),
      ...Object.keys(LISTS).map((kind) => this.list(kind, get)),
    ]);
    if (look) this.savedLook = this.look = look;
    for (const l of languages?.items ?? []) this.savedUi.set(l.code, l.uiStrings);
    this.ui = new Map(this.savedUi);
    if (settings) this.saved.set("settings", settings);
    Object.keys(LISTS).forEach((kind, i) => lists[i]!.forEach((rec) => this.saved.set(`${kind}.${str(rec.id)}`, rec)));
    this.current = new Map(this.saved);
    this.changed();
  }

  private async list(kind: string, get: <T>(area: Area, url: string) => Promise<T | null>): Promise<Rec[]> {
    const { area, url } = LISTS[kind]!;
    const data = await get<Rec>(area, url);
    return Object.values(data ?? {}).filter(Array.isArray).flat() as Rec[];
  }

  // ─── Texts ───

  private textsAt(rec: Rec, { stem, item }: Place): BuiltInTexts<string> {
    const at = (l: BaseLocale) => {
      const v = rec[stem + SUFFIX[l]];
      return item === null ? str(v) : (lines(v)[item] ?? "");
    };
    return { ka: at("ka"), en: at("en"), ru: at("ru") };
  }

  read(key: string): SiteField | null {
    const { code, added } = this.language;
    const locale = added ?? (code as BaseLocale);
    if (key.startsWith("ui.")) {
      const id = key.slice(3);
      if (!this.look) return null;
      const own = this.wording[locale][id] ?? "";
      const base = this.look.texts[locale][id]?.trim() || own;
      const editable = this.can("settings", "edit") && (!added || this.ui.has(code));
      if (added) return { value: this.ui.get(code)?.[id] ?? "", fallback: base, editable, maxLength: UI_MAX };
      return { value: this.look.texts[locale][id] ?? own, fallback: own, editable, maxLength: UI_MAX };
    }
    const place = placeOf(key);
    const rec = place && this.recordOf(place);
    if (!place || !rec) return null;
    const rest = { editable: this.can(this.areaOf(place.kind), "edit"), maxLength: MAX[`${place.kind}.${place.stem}`] ?? UI_MAX };
    // A phone number or an email address is the same in every language.
    if (!(`${place.stem}Ka` in rec)) return { value: str(rec[place.stem]), fallback: "", ...rest };
    const texts = this.textsAt(rec, place);
    const base = baseText(locale, texts) ?? "";
    if (!added) return { value: texts[locale], fallback: base, ...rest };
    return { value: (base ? (this.drafts.get(code, base) as string | null) : null) ?? "", fallback: base, ...rest };
  }

  /** The record a text is in: a list's, the settings, or one of the locations inside the settings. */
  private recordOf(place: Place): Rec | undefined {
    const rec = this.current.get(place.record);
    return place.location === undefined ? rec : records(rec?.locations).find((l) => l.id === place.location);
  }

  private areaOf = (kind: string): Area => (kind === "settings" || kind === "location" ? "settings" : LISTS[kind]!.area);

  /** `false`: it can't be kept (nothing to translate yet). */
  write(key: string, text: string): boolean {
    const field = this.read(key);
    if (!field?.editable) return false;
    if (text === field.value) return true;
    const { code, added } = this.language;
    if (key.startsWith("ui.")) {
      const id = key.slice(3);
      if (added) this.ui.set(code, { ...this.ui.get(code), [id]: text });
      else {
        const l = code as BaseLocale;
        const look = this.look!;
        this.look = { ...look, texts: { ...look.texts, [l]: { ...look.texts[l], [id]: text } } };
      }
      this.changed();
      return true;
    }
    const place = placeOf(key)!;
    const rec = this.recordOf(place)!;
    const name = place.stem + (`${place.stem}Ka` in rec ? SUFFIX[code as BaseLocale] ?? "" : "");
    if (added && `${place.stem}Ka` in rec) {
      if (!field.fallback) return false;
      this.drafts.set(code, field.fallback, text.trim() ? text : null);
      this.changed();
      return true;
    }
    let value: unknown = text;
    if (place.item !== null) {
      // A language without a list of its own shows another one's: its first own line starts from that.
      const own = lines(rec[name]);
      const shown = own.length ? own : LOCALES.map((l) => lines(rec[place.stem + SUFFIX[l]])).find((x) => x.length) ?? [];
      if (place.item >= shown.length) return false;
      value = shown.map((line, i) => (i === place.item ? text : line));
    }
    const next = { ...rec, [name]: value };
    if (place.location === undefined) this.current.set(place.record, next);
    else this.putLocations(records(this.current.get(place.record)!.locations).map((l) => (l === rec ? next : l)));
    // Rewording a text keeps its translations.
    const before = this.textsAt(rec, place);
    const after = this.textsAt(next, place);
    for (const l of this.drafts.languages) {
      const from = baseText(l.baseLocale, before);
      const to = baseText(l.baseLocale, after);
      if (from !== null && to !== null && from !== to) this.drafts.rename(l.code, from, to);
    }
    this.changed();
    return true;
  }

  /** The admin's rewordings of the website's fixed texts for the language shown, and an added language's own. */
  wordingIn(): { reworded: Record<string, string>; own: Record<string, string> } {
    const { code, added } = this.language;
    return { reworded: this.look?.texts[added ?? (code as BaseLocale)] ?? NONE, own: (added && this.ui.get(code)) || NONE };
  }

  // ─── Locations ───

  /** The company's other places; null while they aren't known or this admin can't change them. */
  locations(): Rec[] | null {
    const settings = this.can("settings", "edit") ? this.current.get("settings") : undefined;
    return settings ? records(settings.locations) : null;
  }
  private putLocations(locations: Rec[]) {
    this.current.set("settings", { ...this.current.get("settings")!, locations });
  }

  // ─── Photos ───

  private imageAt(key: string) {
    const place = placeOf(key);
    const fields = place && IMAGES[`${place.kind}.${place.stem}`];
    const rec = place && this.current.get(place.record);
    return place && fields && rec ? { ...place, fields, rec } : null;
  }
  /** The photo as edited; undefined while it isn't known (the page keeps its own). */
  image = (key: string): ApiImage | null | undefined => {
    const at = this.imageAt(key);
    return at ? ((at.rec[at.fields.image] as ApiImage | null | undefined) ?? null) : undefined;
  };
  canImage(key: string): boolean {
    const at = this.imageAt(key);
    return !!at && this.can(this.areaOf(at.kind), "edit");
  }
  setImage(key: string, image: ApiImage) {
    const at = this.imageAt(key);
    if (!at || !this.canImage(key)) return;
    this.current.set(at.record, { ...at.rec, [at.fields.id]: image.id, [at.fields.image]: image });
    this.changed();
  }

  // ─── The order of cards ───

  private idsOf = (kind: string) => [...this.saved.keys()].filter((id) => id.startsWith(`${kind}.`)).map((id) => id.slice(kind.length + 1));
  /** As changed here; undefined = as the page shows them. */
  orderOf = (kind: string): string[] | undefined => this.orders.get(kind) ?? this.shownOrders.get(kind);
  /** "service.<id>.card" → its list, if this admin may reorder that. */
  private cardAt(key: string) {
    const [, kind, id] = /^(service|team)\.([^.]+)\.card$/.exec(key) ?? [];
    return kind && id && this.saved.has(`${kind}.${id}`) && this.can(this.areaOf(kind), "edit") ? { kind, id } : null;
  }
  /** The list a card stands in; null when it can't be moved. */
  listOf = (key: string): string | null => this.cardAt(key)?.kind ?? null;
  /** Moves a card to where another one of its list stands. */
  moveCard(key: string, to: string) {
    const [card, place] = [this.cardAt(key), this.cardAt(to)];
    if (!card || !place || card.kind !== place.kind) return;
    const saved = this.idsOf(card.kind);
    const now = this.orders.get(card.kind) ?? saved;
    const next = moveItem(now, now.indexOf(card.id), now.indexOf(place.id));
    if (next.join() === saved.join()) this.orders.delete(card.kind);
    else this.orders.set(card.kind, next);
    this.changed();
  }

  // ─── Looks ───

  get canStyle() {
    return this.look !== null && this.can("settings", "edit");
  }
  styleOf = (key: string): ElementStyle | undefined => this.look?.styles[key];
  setStyle(key: string, patch: ElementStylePatch) {
    if (!this.look || !this.canStyle) return;
    this.look = { ...this.look, styles: patchElement(this.look.styles, key, patch) ?? {} };
    this.changed();
  }

  // ─── Saving ───

  /** Every translatable text, for the translations: which to load, and which may be saved. */
  texts(): unknown {
    return [...this.current.values(), ...records(this.current.get("settings")?.locations)].map((rec) => Object.fromEntries(Object.entries(rec).filter(([k]) => /(Ka|En|Ru)$/.test(k))));
  }

  /** The fields of a record that changed; a list line left empty goes back to what it was (lines are removed in the admin panel). */
  private changesOf(id: string): Rec {
    const was = this.saved.get(id)!;
    const now = this.current.get(id)!;
    if (was === now) return {};
    const out: Rec = {};
    for (const [k, v] of Object.entries(now)) {
      if (k === "locations") {
        const list = records(v).map((l) => Object.fromEntries(Object.entries(l).map(([f, x]) => [f, typeof x !== "string" ? x : x.trim() || (/(En|Ru)$/.test(f) ? null : "")])));
        if (JSON.stringify(list) !== JSON.stringify(was[k] ?? [])) out[k] = list;
        continue;
      }
      const value = Array.isArray(v) ? v.map((line, i) => (str(line).trim() || lines(was[k])[i]) ?? "").filter(Boolean) : typeof v === "string" ? v.trim() : v;
      const before = typeof was[k] === "string" ? (was[k] as string).trim() : was[k];
      if (JSON.stringify(value) !== JSON.stringify(before) && !(value === "" && before === null)) out[k] = value;
    }
    return out;
  }

  private changedRecords = () => [...this.current.keys()].filter((id) => Object.keys(this.changesOf(id)).length);

  private lookChanges() {
    const texts: Partial<Record<BaseLocale, Record<string, string | null>>> = {};
    const styles: Record<string, ElementStyle | null> = {};
    if (!this.look || !this.savedLook || this.look === this.savedLook) return { texts, styles };
    for (const l of LOCALES) {
      for (const [id, text] of Object.entries(this.look.texts[l])) {
        const own = text.trim() && text.trim() !== this.wording[l][id] ? text.trim() : null;
        if (own !== (this.savedLook.texts[l][id] ?? null)) (texts[l] ??= {})[id] = own;
      }
    }
    for (const key of new Set([...Object.keys(this.look.styles), ...Object.keys(this.savedLook.styles)])) {
      const now = cleanElementStyle(this.look.styles[key]) ?? null;
      if (JSON.stringify(now) !== JSON.stringify(this.savedLook.styles[key] ?? null)) styles[key] = now;
    }
    return { texts, styles };
  }

  private uiChanges(code: string): Record<string, string> {
    const was = this.savedUi.get(code) ?? {};
    const now = this.ui.get(code) ?? {};
    return now === was ? {} : Object.fromEntries(Object.entries(now).map(([k, v]) => [k, v.trim()]).filter(([k, v]) => v !== (was[k!] ?? "")));
  }

  get dirty(): boolean {
    const { texts, styles } = this.lookChanges();
    return this.orders.size > 0 || this.changedRecords().length > 0 || Object.keys(texts).length > 0 || Object.keys(styles).length > 0 || [...this.ui.keys()].some((code) => Object.keys(this.uiChanges(code)).length > 0);
  }

  /**
   * Saves what changed. Each record is its own request: one that is refused stays changed and is
   * answered with its error, and the others are kept.
   */
  async save(): Promise<SaveProblem[]> {
    const problems: SaveProblem[] = [];
    const attempt = async (key: string, work: () => Promise<void>) => {
      try {
        await work();
      } catch (error) {
        problems.push({ key, error });
      }
    };

    const { texts, styles } = this.lookChanges();
    if (Object.keys(texts).length || Object.keys(styles).length) {
      const sent = this.look;
      await attempt("look", async () => {
        const next = await this.request<Look>("/api/admin/site-look", { method: "PATCH", body: { ...(Object.keys(texts).length ? { texts } : {}), ...(Object.keys(styles).length ? { styles } : {}) } });
        this.savedLook = next;
        // Something changed while saving stays, unsaved.
        if (this.look === sent) this.look = next;
      });
    }

    for (const code of this.ui.keys()) {
      const changes = this.uiChanges(code);
      if (!Object.keys(changes).length) continue;
      const sent = this.ui.get(code);
      await attempt(`language.${code}`, async () => {
        const { items } = await this.request<{ items: { code: string; uiStrings: Record<string, string> }[] }>("/api/admin/languages");
        const fresh = items.find((l) => l.code === code)?.uiStrings ?? {};
        const uiStrings = Object.fromEntries(Object.entries({ ...fresh, ...changes }).filter(([, v]) => v));
        await this.request(`/api/admin/languages/${code}`, { method: "PATCH", body: { uiStrings } });
        this.savedUi.set(code, uiStrings);
        if (this.ui.get(code) === sent) this.ui.set(code, uiStrings);
      });
    }

    const lists = new Map<string, Promise<Rec[]>>();
    for (const id of this.changedRecords()) {
      const sent = this.current.get(id)!;
      const changes = this.changesOf(id);
      await attempt(id, async () => {
        const next = await this.saveRecord(id, changes, lists);
        this.saved.set(id, next);
        if (this.current.get(id) === sent) this.current.set(id, next);
      });
    }
    for (const [kind, wanted] of [...this.orders]) {
      await attempt(kind, async () => {
        // The API takes the whole list, as it is by now.
        const { url } = LISTS[kind]!;
        const fresh = await this.list(kind, (_area, path) => this.request(path));
        const ids = inOrder(fresh.map((rec) => str(rec.id)), wanted);
        await this.request(`${url}/order`, { method: "PUT", body: { ids } });
        const records = ids.map((id) => [`${kind}.${id}`, this.saved.get(`${kind}.${id}`)] as const);
        for (const [id] of records) this.saved.delete(id);
        for (const [id, rec] of records) if (rec) this.saved.set(id, rec);
        if (this.orders.get(kind) === wanted) this.orders.delete(kind);
        this.shownOrders.set(kind, ids);
      });
    }
    this.changed();
    return problems;
  }

  private async saveRecord(id: string, changes: Rec, lists: Map<string, Promise<Rec[]>>): Promise<Rec> {
    // An emptied English or Russian text means "show the fallback".
    const clean = Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, v === "" && /(En|Ru)$/.test(k) ? null : v]));
    if (id === "settings") {
      const fresh = await this.request<Rec>(SETTINGS_URL);
      const body = Object.fromEntries(Object.entries({ ...fresh, ...clean }).filter(([k]) => !SETTINGS_EXTRA.has(k)));
      return this.request<Rec>(SETTINGS_URL, { method: "PUT", body });
    }
    const [kind = "", rid = ""] = id.split(".");
    const { url, input } = LISTS[kind]!;
    if (!lists.has(kind)) lists.set(kind, this.list(kind, (_area, path) => this.request(path)));
    const fresh = (await lists.get(kind)!).find((rec) => rec.id === rid);
    // Deleted meanwhile in the admin panel: saving it again must not bring it back.
    if (!fresh) {
      this.saved.delete(id);
      this.current.delete(id);
      throw new GoneError();
    }
    return this.request<Rec>(`${url}/${rid}`, { method: "PUT", body: { ...pick(fresh, input), ...pick(clean, input) } });
  }
}
