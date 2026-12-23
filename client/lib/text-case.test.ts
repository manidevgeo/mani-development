import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { slugify } from "./format.ts";
import { hasCase, toCase } from "./text-case.ts";

describe("text case", () => {
  it("writes Georgian in Mtavruli capitals and back", () => {
    assert.equal(toCase("ჩვენი სერვისები", "upper", "ka"), "ᲩᲕᲔᲜᲘ ᲡᲔᲠᲕᲘᲡᲔᲑᲘ");
    assert.equal(toCase("ᲩᲕᲔᲜᲘ ᲡᲔᲠᲕᲘᲡᲔᲑᲘ", "lower", "ka"), "ჩვენი სერვისები");
    assert.equal(toCase("ჩვენი სერვისები", "capitalize", "ka"), "Ჩვენი Სერვისები");
  });
  it("capitalizes each word and keeps names as written", () => {
    assert.equal(toCase("write to us on WhatsApp, don't wait", "capitalize", "en"), "Write To Us On WhatsApp, Don't Wait");
    assert.equal(toCase("НАШИ УСЛУГИ", "capitalize", "ru"), "Наши Услуги");
    assert.equal(toCase("(300 mm) roof-slab", "capitalize", "en"), "(300 Mm) Roof-Slab");
  });
  it("continues a word begun in another part of the text", () => {
    assert.equal(toCase("llo there", "capitalize", "en", { before: "e", allCaps: false }), "llo There");
  });
  it("knows texts without capitals", () => {
    assert.equal(hasCase("כל השירותים"), false);
    assert.equal(hasCase("15+"), false);
    assert.equal(hasCase("სახლი"), true);
  });
  it("gives a title the same address in any style", () => {
    assert.equal(slugify(toCase("სახლი ვაკეში", "upper", "ka")), slugify("სახლი ვაკეში"));
  });
});
