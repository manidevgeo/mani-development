import { afterAll, beforeEach, describe, expect, inject, it } from "vitest";
import { createDatabase } from "../../../src/lib/db.js";
import { resetDb, sql } from "../../helpers/db.js";
import * as make from "../../helpers/fixtures.js";

/** The page_versions table: ownership, author link and integrity rules (test design I-36). */

const db = createDatabase(inject("databaseUrl"));
const prisma = db.prisma;
afterAll(() => db.disconnect());
beforeEach(() => resetDb());

const content = { format: 1 };
const insert = (pageId: string, seq: number, extra: Record<string, string> = {}) => {
  const columns = ["id", "page_id", "seq", "kind", "content", ...Object.keys(extra)];
  const values = [crypto.randomUUID(), pageId, seq, "save", JSON.stringify(content), ...Object.values(extra)];
  return sql(`INSERT INTO page_versions (${columns.map((c) => `"${c}"`).join(", ")}) VALUES (${values.map((_, i) => `$${i + 1}`).join(", ")})`, values);
};

describe("page_versions", () => {
  it("goes with its page when the page is deleted", async () => {
    const page = await make.page(prisma);
    await insert(page.id, 1);
    await insert(page.id, 2);

    await prisma.page.delete({ where: { id: page.id } });

    expect(await prisma.pageVersion.count()).toBe(0);
  });

  it("keeps the copied author name when the admin account is removed", async () => {
    const page = await make.page(prisma);
    const admin = await make.adminUser(prisma, { name: "Nino" });
    await prisma.pageVersion.create({ data: { pageId: page.id, seq: 1, kind: "save", content, authorId: admin.id, authorName: "Nino" } });

    await prisma.adminUser.delete({ where: { id: admin.id } });

    expect(await prisma.pageVersion.findFirstOrThrow()).toMatchObject({ authorId: null, authorName: "Nino" });
  });

  it("refuses a second entry with the same number for one page, but not for another page", async () => {
    const [a, b] = [await make.page(prisma), await make.page(prisma)];
    await insert(a.id, 1);

    await expect(insert(a.id, 1)).rejects.toThrow(/page_versions_page_id_seq_key/);
    await expect(insert(b.id, 1)).resolves.toBeDefined();
  });

  it("refuses an unknown restore source, a restore time without a listed version, and a listed version without its time", async () => {
    const page = await make.page(prisma);

    await expect(insert(page.id, 1, { restored_from: "elsewhere" })).rejects.toThrow(/restored_from_check/);
    await expect(insert(page.id, 2, { restored_from: "version" })).rejects.toThrow(/restored_from_at_check/);
    await expect(insert(page.id, 3, { restored_from: "earlier", restored_from_at: "2026-11-29T10:00:00Z" })).rejects.toThrow(/restored_from_at_check/);
    await expect(insert(page.id, 5, { restored_from: "version", restored_from_at: "2026-11-29T10:00:00Z" })).resolves.toBeDefined();
    await expect(insert(page.id, 6, { restored_from: "earlier" })).resolves.toBeDefined();
  });

  it("refuses a number below 1 and a restore label on a starting entry", async () => {
    const page = await make.page(prisma);

    await expect(insert(page.id, 0)).rejects.toThrow(/page_versions_seq_check/);
    await expect(
      sql(`INSERT INTO page_versions (id, page_id, seq, kind, content, restored_from) VALUES ($1, $2, 1, 'start', '{}', 'earlier')`, [crypto.randomUUID(), page.id]),
    ).rejects.toThrow(/restore_on_save_check/);
  });
});
