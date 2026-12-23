import type { RichTextDoc } from "./api";

/**
 * The added languages (Hebrew…) in the admin's editors: one form's translations while it is edited.
 *
 * Georgian, English and Russian are columns of the content itself. An added language's text belongs to
 * the text it translates, in the language's base language (server/src/modules/languages): the Hebrew
 * of "Consultation" is saved once and shown wherever that text stands. So a form holds no Hebrew of its
 * own; it asks here for the translation of each text it shows, and sends what the admin wrote with `save`.
 *
 * Changing the base text would leave its translation behind under the old text. `rename` carries it
 * over to the new one, so correcting a typo in the English keeps the Hebrew.
 */

export type BaseLocale = "ka" | "en" | "ru";
export type EditorLanguage = { code: string; nativeName: string; shortLabel: string; baseLocale: BaseLocale };
/** A plain or a formatted text. */
export type TextValue = string | RichTextDoc;
export type LookupItem = { fixed: boolean; texts: Record<string, TextValue | null> };
export type TranslationItem = { code: string; source: TextValue; text: TextValue | null };

export type TranslationApi = {
  languages: () => Promise<EditorLanguage[]>;
  lookup: (sources: TextValue[]) => Promise<LookupItem[]>;
  save: (items: TranslationItem[]) => Promise<void>;
};

/** One text in the built-in languages. */
export type BuiltInTexts<T> = Record<BaseLocale, T>;

const isDoc = (v: unknown): v is RichTextDoc => typeof v === "object" && v !== null && (v as RichTextDoc).type === "doc" && Array.isArray((v as RichTextDoc).content);

function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => [k, sorted(v)]));
  }
  return value;
}

/** What a text is known by: itself, or a formatted text's content. */
const keyOf = (source: TextValue) => (typeof source === "string" ? source.trim() : `doc:${JSON.stringify(sorted(source))}`);
const isBlank = (v: TextValue | null | undefined) => v === null || v === undefined || (typeof v === "string" && !v.trim());
const same = (a: TextValue | null | undefined, b: TextValue | null | undefined) => (isBlank(a) ? isBlank(b) : !isBlank(b) && keyOf(a!) === keyOf(b!));

/**
 * The text an added language starts from, as the website picks it: its base language, else English,
 * else Georgian. `exact`: texts that have no such fallback (an empty one shows the website's own).
 */
export function baseText<T extends TextValue | null>(base: BaseLocale, texts: BuiltInTexts<T>, exact = false): T | null {
  const order: BaseLocale[] = exact ? [base] : base === "ru" ? ["ru", "en", "ka"] : base === "en" ? ["en", "ka"] : ["ka"];
  for (const locale of order) if (!isBlank(texts[locale])) return texts[locale];
  return null;
}

/** The lines of a "one item per line" text that hold something: each is a text of its own. */
const itemsOf = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

/** Every text in a form's request body. */
export function sourcesIn(body: unknown, found = new Map<string, TextValue>()): Map<string, TextValue> {
  if (typeof body === "string") {
    if (body.trim()) found.set(keyOf(body), body.trim());
  } else if (isDoc(body)) found.set(keyOf(body), body);
  else if (Array.isArray(body)) body.forEach((v) => sourcesIn(v, found));
  else if (body && typeof body === "object") Object.values(body).forEach((v) => sourcesIn(v, found));
  return found;
}

/** Code and key in one, for the maps below. */
const at = (code: string, key: string) => `${code} ${key}`;

/** Texts asked for while typing wait this long, so a word is looked up once, not letter by letter. */
const TYPING_MS = 350;
const CHUNK = 500;

export class TranslationDrafts {
  languages: EditorLanguage[] = [];
  private readonly api: TranslationApi;
  private version = 0;
  private readonly listeners = new Set<() => void>();
  /** What the server has, by text: undefined = not asked yet. */
  private readonly known = new Map<string, LookupItem>();
  /** Written in this form and not saved. */
  private readonly typed = new Map<string, TextValue | null>();
  /** A text's translation from before its base text was changed. */
  private readonly carried = new Map<string, TextValue>();
  /** "One item per line" translations as typed, by the whole base text. */
  private readonly lists = new Map<string, { source: string; text: string }>();
  private readonly waiting = new Map<string, { source: TextValue; users: number }>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(api: TranslationApi) {
    this.api = api;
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

  /** Reads which languages the website has. Without an answer the form shows the built-in ones only. */
  async start() {
    try {
      this.languages = await this.api.languages();
      this.changed();
    } catch {
      /* the form works without them */
    }
  }

  // ─── Reading ───

  /** Asks for a text's translations (each line's, for a list). Call the answer when it is no longer shown. */
  request(source: TextValue, lines = false): () => void {
    const sources: TextValue[] = lines && typeof source === "string" ? itemsOf(source) : [source];
    const keys = sources.filter((s) => !isBlank(s) && !this.known.has(keyOf(s))).map((s) => {
      const key = keyOf(s);
      const entry = this.waiting.get(key) ?? { source: s, users: 0 };
      entry.users++;
      this.waiting.set(key, entry);
      return key;
    });
    if (keys.length && !this.timer) this.timer = setTimeout(() => void this.flush(), this.known.size ? TYPING_MS : 0);
    return () => {
      for (const key of keys) {
        const entry = this.waiting.get(key);
        if (entry && --entry.users <= 0) this.waiting.delete(key);
      }
    };
  }

  private async flush() {
    this.timer = null;
    const sources = [...this.waiting.values()].map((e) => e.source);
    this.waiting.clear();
    // A failure shows the text as not translated; `save` asks again before it would overwrite anything.
    await this.load(sources).catch(() => {});
  }

  private async load(sources: TextValue[]) {
    const missing = sources.filter((s) => !this.known.has(keyOf(s)));
    for (let i = 0; i < missing.length; i += CHUNK) {
      const chunk = missing.slice(i, i + CHUNK);
      const items = await this.api.lookup(chunk);
      chunk.forEach((s, n) => items[n] && this.known.set(keyOf(s), items[n]));
    }
    if (missing.length) this.changed();
  }

  /** Loads the translations of every text in `body` at once (before a whole page switches to a language). */
  loadAll = (body: unknown) => this.load([...sourcesIn(body).values()]);

  /** A number, a link or a code: the website shows it the same in every language. */
  isFixed = (source: TextValue) => this.known.get(keyOf(source))?.fixed ?? false;
  isLoaded = (source: TextValue) => this.known.has(keyOf(source));

  get(code: string, source: TextValue): TextValue | null {
    const key = keyOf(source);
    const id = at(code, key);
    if (this.typed.has(id)) return this.typed.get(id)!;
    return this.known.get(key)?.texts[code] ?? this.carried.get(id) ?? null;
  }

  /** A "one item per line" text's translation, each line beside its item. */
  getLines(code: string, source: string): string {
    const typed = this.lists.get(at(code, source));
    return typed ? typed.text : itemsOf(source).map((item) => (this.get(code, item) as string | null) ?? "").join("\n").trimEnd();
  }

  // ─── Writing ───

  set(code: string, source: TextValue, value: TextValue | null) {
    this.typed.set(at(code, keyOf(source)), value);
    this.changed();
  }

  setLines(code: string, source: string, text: string) {
    this.lists.set(at(code, source), { source, text });
    this.changed();
  }

  /** The base text changed from `from` to `to`: its translation goes with it. */
  rename(code: string, from: TextValue, to: TextValue) {
    if (keyOf(from) === keyOf(to)) return;
    const old = at(code, keyOf(from));
    // Through the carried one first: passing over a text that has its own translation loses nothing.
    const value = this.typed.has(old) ? this.typed.get(old) : (this.carried.get(old) ?? this.get(code, from));
    if (isBlank(value)) return;
    this.carried.set(at(code, keyOf(to)), value!);
    this.changed();
  }

  /** The same for a "one item per line" text: lines that stayed keep theirs, a reworded one takes its place's. */
  renameLines(code: string, from: string, to: string) {
    const before = itemsOf(from);
    const after = itemsOf(to);
    const old = this.getLines(code, from).split("\n");
    if (from === to || !old.some((l) => l.trim())) return;
    const text = after
      .map((item, i) => {
        const stayed = before.indexOf(item);
        if (stayed >= 0) return old[stayed] ?? "";
        const own = this.get(code, item) as string | null;
        return own ?? (before.length === after.length ? (old[i] ?? "") : "");
      })
      .join("\n")
      .trimEnd();
    this.lists.set(at(code, to), { source: to, text });
    this.changed();
  }

  /** What was written, text by text, with each list taken apart into its lines. */
  private written(): Map<string, TextValue | null> {
    const all = new Map(this.typed);
    for (const [id, { source, text }] of this.lists) {
      const code = id.slice(0, id.indexOf(" "));
      const lines = text.split("\n").map((l) => l.trim());
      itemsOf(source).forEach((item, i) => all.set(at(code, item), lines[i] || null));
    }
    return all;
  }

  /** Whether something was written that isn't saved. (A carried translation means the form itself changed.) */
  get dirty(): boolean {
    for (const [id, value] of this.written()) {
      const space = id.indexOf(" ");
      if (!same(value, this.known.get(id.slice(space + 1))?.texts[id.slice(0, space)])) return true;
    }
    return false;
  }

  /**
   * Saves the translations of the texts in `body`, the form's own request: call it before sending that,
   * so the website never shows the new texts without them. What belongs to texts no longer in the form is dropped.
   */
  async save(body: unknown): Promise<void> {
    if (!this.typed.size && !this.lists.size && !this.carried.size) return;
    const written = this.written();
    const sent = [new Map(this.typed), new Map(this.lists), new Map(this.carried)] as const;
    const sources = sourcesIn(body);
    // A carried translation never replaces one the new text already has: be sure to know them all.
    await this.load([...sources].filter(([key]) => this.languages.some((l) => this.carried.has(at(l.code, key)))).map(([, s]) => s));
    const items: TranslationItem[] = [];
    for (const { code } of this.languages) {
      for (const [key, source] of sources) {
        const id = at(code, key);
        const saved = this.known.get(key)?.texts[code] ?? null;
        const value = written.has(id) ? written.get(id)! : (saved ?? this.carried.get(id) ?? null);
        if (!same(value, saved)) items.push({ code, source, text: isBlank(value) ? null : value });
      }
    }
    for (let i = 0; i < items.length; i += CHUNK) await this.api.save(items.slice(i, i + CHUNK));
    for (const { code, source, text } of items) {
      const key = keyOf(source);
      const item = this.known.get(key) ?? { fixed: false, texts: {} };
      this.known.set(key, { ...item, texts: { ...item.texts, [code]: text } });
    }
    // Something written while saving stays, unsaved.
    [this.typed, this.lists, this.carried].forEach((now: Map<string, unknown>, i) => sent[i]!.forEach((value, id) => now.get(id) === value && now.delete(id)));
    this.changed();
  }

  /** What is written now, to go back to when a dialog inside the form is cancelled. */
  snapshot(): () => void {
    const [typed, lists, carried] = [new Map(this.typed), new Map(this.lists), new Map(this.carried)];
    return () => {
      this.discard();
      typed.forEach((v, k) => this.typed.set(k, v));
      lists.forEach((v, k) => this.lists.set(k, v));
      carried.forEach((v, k) => this.carried.set(k, v));
      this.changed();
    };
  }

  /** Forgets what was written and not saved. */
  discard() {
    this.typed.clear();
    this.lists.clear();
    this.carried.clear();
    this.changed();
  }
}
