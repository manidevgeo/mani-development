import { randomUUID } from "node:crypto";

/**
 * Test data factories: unique values on every call, with overrides. Built on node:crypto
 * instead of a faker dependency; the site's fields need short, valid, unique values only.
 */

const unique = () => randomUUID().slice(0, 8);

export const heading = (textKa: string, textEn = textKa) => ({ type: "heading", level: 2, textKa, textEn });

/** A published custom page with a heading section, shown in neither menu unless asked. */
export function customPage(overrides: Record<string, unknown> = {}) {
  const id = unique();
  return {
    slug: `e2e-${id}`,
    titleKa: `ტესტი ${id}`,
    titleEn: `E2E page ${id}`,
    introKa: "",
    isPublished: true,
    blocks: [heading(`სათაური ${id}`, `Heading ${id}`)],
    ...overrides,
  };
}

/** A label nobody else uses, so a test finds its own change on the page. */
export const marker = (what: string) => `E2E ${what} ${unique()}`;
