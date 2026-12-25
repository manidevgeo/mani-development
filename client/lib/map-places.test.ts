// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mapPlaces, placeHref, pointOnMap, readPoint, viewOf, viewSrc, type Pinned } from "./map-places.ts";

const at = (id: string, latitude: number, longitude: number): Pinned => ({ id, name: id, address: "", mapUrl: "", latitude, longitude });
const size = { width: 600, height: 360 };
const tbilisi = at("t", 41.7151, 44.7471);
const batumi = at("b", 41.6168, 41.6367);

describe("the map's view", () => {
  it("centers on one place, at street level", () => {
    const view = viewOf([tbilisi], size)!;
    assert.equal(view.zoom, 16);
    const point = pointOnMap(tbilisi, view, size);
    assert.ok(Math.abs(point.left - 300) < 0.01 && Math.abs(point.top - 180) < 0.01);
  });

  it("holds every place, as close as it can", () => {
    const view = viewOf([tbilisi, batumi], size)!;
    for (const place of [tbilisi, batumi]) {
      const { left, top } = pointOnMap(place, view, size);
      assert.ok(left >= 40 && left <= 560 && top >= 56 && top <= 340, `${place.id}: ${left}, ${top}`);
    }
    const span = (zoom: number) => pointOnMap(tbilisi, { ...view, zoom }, size).left - pointOnMap(batumi, { ...view, zoom }, size).left;
    assert.ok(span(view.zoom + 1) > 504);
  });

  it("has none without a place, and asks Google for no marker of its own", () => {
    assert.equal(viewOf([], size), null);
    assert.equal(viewSrc({ latitude: 41.7151, longitude: 44.7471, zoom: 16 }, "ka"), "https://maps.google.com/maps?ll=41.7151,44.7471&z=16&hl=ka&output=embed");
  });
});

describe("the places", () => {
  it("are the main office and the locations that can be found on a map", () => {
    const settings = { address: "Tbilisi", mapUrl: "", latitude: null, longitude: null, locations: [batumi, { ...batumi, id: "x", latitude: null, longitude: null }] };
    assert.deepEqual(mapPlaces(settings, "Main office").map((p) => p.id), ["main", "b"]);
    // An older API sends no locations.
    assert.equal(mapPlaces({ ...settings, address: " ", locations: undefined }, "Main office").length, 0);
  });

  it("lead to their own link, else to a search for the point or address", () => {
    assert.equal(placeHref({ ...batumi, mapUrl: "https://maps.app.goo.gl/a" }), "https://maps.app.goo.gl/a");
    assert.match(placeHref({ ...batumi, mapUrl: "javascript:alert(1)" }), /query=41\.6168%2C41\.6367$/);
  });
});

describe("readPoint", () => {
  it("reads copied numbers and long links; the pin of a link before the middle of its map", () => {
    assert.deepEqual(readPoint("41.7151, 44.7471"), { latitude: 41.7151, longitude: 44.7471 });
    assert.deepEqual(readPoint("https://www.google.com/maps/place/X/@41.70,44.70,15z/data=!3m1!3d41.7151!4d44.7471"), { latitude: 41.7151, longitude: 44.7471 });
    assert.deepEqual(readPoint("https://maps.google.com/?q=41.7151,44.7471"), { latitude: 41.7151, longitude: 44.7471 });
  });
  it("knows nothing about short links, words and impossible points", () => {
    for (const text of ["https://maps.app.goo.gl/abc", "Tbilisi", "", "141.7, 44.7", "41.7"]) assert.equal(readPoint(text), null, text);
  });
});
