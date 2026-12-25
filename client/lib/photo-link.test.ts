// Run with `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nameOfFile, namePhotos, originalSrc, photoHref, photoSlug } from "./photo-link.ts";

describe("a photo's name in the address", () => {
  it("is its description, Georgian in Latin letters and other alphabets kept", () => {
    assert.equal(photoSlug("Villa in Vake, 2026"), "villa-in-vake-2026");
    assert.equal(photoSlug("სახლი ვაკეში"), "sakhli-vakeshi");
    assert.equal(photoSlug("Дом в Ваке"), "дом-в-ваке");
    assert.equal(photoSlug(" … "), "");
  });

  it("is given once: a second photo of the same name is numbered, the same photo isn't", () => {
    const named = namePhotos([{ src: "/a", label: "House" }, { src: "/b", label: "House" }, { src: "/a", label: "Again" }, { src: "/c", label: "" }]);
    assert.deepEqual(named.map((p) => [p.src, p.name]), [["/a", "house"], ["/b", "house-2"], ["/c", "photo"]]);
  });

  it("comes from the file only when the file has a real name", () => {
    assert.equal(nameOfFile("/images/villa-in-vake_2.jpg"), "villa in vake 2");
    assert.equal(nameOfFile("ვილა ვაკეში.png"), "ვილა ვაკეში");
    for (const file of ["IMG_2041.JPG", "DSC00012.jpg", "WhatsApp Image 2026-12-01.jpeg", "0193a1b2-7c3d-7000-8000-00000000000a.webp", "20261201_101010.jpg", "Screenshot 2026.png"]) assert.equal(nameOfFile(file), "", file);
  });
});

describe("the photo's own file", () => {
  it("is found behind resized copies", () => {
    assert.equal(originalSrc("/_next/image?url=%2Fimages%2Fsite-team.jpg&w=3840&q=70"), "/images/site-team.jpg");
    assert.equal(originalSrc("https://m.example/cdn-cgi/image/width=640,quality=75,format=auto/media/a.jpg"), "https://m.example/media/a.jpg");
    assert.equal(originalSrc("https://m.example/media/a.jpg"), "https://m.example/media/a.jpg");
  });
});

it("the address keeps everything else it has", () => {
  assert.equal(photoHref("https://x.ge/ka/about?subject=1#team", "villa"), "/ka/about?subject=1&photo=villa#team");
  assert.equal(photoHref("https://x.ge/ka/about?subject=1&photo=villa#team", null), "/ka/about?subject=1#team");
});
