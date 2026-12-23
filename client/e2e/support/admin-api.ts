import { request, type APIRequestContext } from "@playwright/test";
import { AUTH_FILE, E2E } from "./env";

/**
 * Admin API calls for test setup and checks: pure HTTP, no browser. Signed in with the admin's
 * saved session (auth.setup.ts); every write carries the website's Origin, as the API requires.
 */

export type AdminBlock = Record<string, unknown> & { type: string };
export type AdminPage = Record<string, unknown> & {
  id: string;
  slug: string;
  kind: "system" | "custom";
  isPublished: boolean;
  titleKa: string;
  titleEn: string | null;
  headlineEn: string | null;
  blocks: AdminBlock[];
  style: Record<string, unknown>;
  seo: Record<string, unknown>;
  menu: Record<string, unknown>;
};
export type VersionItem = { id: string; seq: number; kind: "start" | "save"; createdAt: string; authorName: string | null; restoredFrom: null | { kind: string; at?: string } };
export type NavLink = { label: string; href: string; newTab: boolean };

const TEXT_KEYS = ["titleKa", "titleEn", "titleRu", "introKa", "introEn", "introRu", "eyebrowKa", "eyebrowEn", "eyebrowRu", "headlineKa", "headlineEn", "headlineRu"] as const;

/** A section as the editors send it: no id and no photo previews. */
export function blockInput(block: AdminBlock): AdminBlock {
  const withoutPreview = (item: Record<string, unknown>) => {
    const copy = { ...item };
    delete copy.image;
    return copy;
  };
  const rest: Record<string, unknown> = { ...block };
  delete rest.id;
  delete rest.image;
  delete rest.images;
  if (Array.isArray(rest.items)) rest.items = (rest.items as Record<string, unknown>[]).map(withoutPreview);
  if (Array.isArray(rest.columns)) {
    rest.columns = (rest.columns as { items: Record<string, unknown>[] }[]).map((column) => ({ items: column.items.map(withoutPreview) }));
  }
  return rest as AdminBlock;
}

/** The save body of a page, as the live editor sends it (no menu; SEO only when given). */
export function pageBody(page: AdminPage, changes: Record<string, unknown> = {}) {
  const texts = Object.fromEntries(TEXT_KEYS.map((key) => [key, page[key] ?? null]));
  return { slug: page.slug, ...texts, isPublished: page.isPublished, blocks: page.blocks.map(blockInput), style: page.style, ...changes };
}

export class AdminApi {
  private constructor(private readonly ctx: APIRequestContext) {}

  static async create() {
    const ctx = await request.newContext({ baseURL: E2E.apiURL, storageState: AUTH_FILE, extraHTTPHeaders: { Origin: E2E.baseURL } });
    return new AdminApi(ctx);
  }

  dispose() {
    return this.ctx.dispose();
  }

  private async json<T>(response: Awaited<ReturnType<APIRequestContext["get"]>>, what: string): Promise<T> {
    if (!response.ok()) throw new Error(`${what} failed: ${response.status()} ${await response.text()}`);
    return (response.status() === 204 ? undefined : await response.json()) as T;
  }

  async pages(): Promise<{ id: string; kind: string; systemKey: string | null; slug: string }[]> {
    return (await this.json<{ items: { id: string; kind: string; systemKey: string | null; slug: string }[] }>(await this.ctx.get("/api/admin/pages"), "list pages")).items;
  }

  async builtIn(key: "home" | "about" | "services" | "projects" | "contact") {
    const found = (await this.pages()).find((p) => p.systemKey === key);
    if (!found) throw new Error(`no built-in page ${key}`);
    return this.page(found.id);
  }

  page(id: string) {
    return this.ctx.get(`/api/admin/pages/${id}`).then((r) => this.json<AdminPage>(r, "read page"));
  }

  save(id: string, body: Record<string, unknown>) {
    return this.ctx.put(`/api/admin/pages/${id}`, { data: body }).then((r) => this.json<AdminPage>(r, "save page"));
  }

  create(body: Record<string, unknown>) {
    return this.ctx.post("/api/admin/pages", { data: body }).then((r) => this.json<AdminPage>(r, "create page"));
  }

  remove(id: string) {
    return this.ctx.delete(`/api/admin/pages/${id}`).then((r) => this.json<void>(r, "delete page"));
  }

  versions(id: string) {
    return this.ctx.get(`/api/admin/pages/${id}/versions`).then((r) => this.json<{ items: VersionItem[]; hasOriginal: boolean }>(r, "list versions"));
  }

  original(id: string) {
    return this.ctx.get(`/api/admin/pages/${id}/original`).then((r) => this.json<{ content: Record<string, unknown> & { blocks: AdminBlock[] } }>(r, "read original"));
  }

  /** Uploads a small generated PNG through the real upload flow; returns its id and file name. */
  async uploadPng(filename: string): Promise<{ id: string; filename: string }> {
    // 1×1 gold pixel.
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN4sWzZfwAIVgOrB8D9fQAAAABJRU5ErkJggg==", "base64");
    const started = await this.json<{ id: string; uploadUrl: string }>(
      await this.ctx.post("/api/admin/media/uploads", { data: { filename, mimeType: "image/png", bytes: png.length, altKa: "E2E" } }),
      "start upload",
    );
    await this.json<void>(await this.ctx.post(new URL(started.uploadUrl).pathname, { data: png, headers: { "Content-Type": "image/png" } }), "upload file");
    await this.json(await this.ctx.post(`/api/admin/media/${started.id}/complete`, { data: { width: 1, height: 1 } }), "complete upload");
    return { id: started.id, filename };
  }

  /** Hebrew as the live website has it: added over English, with its ready-made texts, switched on. */
  async addHebrew() {
    const { items } = await this.json<{ items: { code: string }[] }>(await this.ctx.get("/api/admin/languages"), "list languages");
    if (items.some((l) => l.code === "he")) return;
    await this.json(await this.ctx.post("/api/admin/languages", { data: { code: "he", nativeName: "עברית", shortLabel: "HE", baseLocale: "en", enabled: true } }), "add Hebrew");
    await this.json(await this.ctx.post("/api/admin/languages/he/scan"), "find Hebrew's texts");
  }

  deleteMedia(id: string) {
    return this.ctx.delete(`/api/admin/media/${id}`).then((r) => this.json<void>(r, "delete photo"));
  }

  /** What a signed-out visitor's menus show (public API, never cached). */
  async navigation(): Promise<{ header: NavLink[]; footer: NavLink[] }> {
    const ctx = await request.newContext({ baseURL: E2E.apiURL });
    try {
      return await (await ctx.get("/api/public/navigation?locale=en")).json();
    } finally {
      await ctx.dispose();
    }
  }
}
