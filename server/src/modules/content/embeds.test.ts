import { describe, expect, it } from "vitest";
import { embedSrc, parseVideoUrl, videoEmbedSrc } from "./embeds.js";

const yt = { provider: "youtube", id: "dQw4w9WgXcQ" };

describe("parseVideoUrl", () => {
  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s",
    "https://youtu.be/dQw4w9WgXcQ",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    "https://www.youtube.com/embed/dQw4w9WgXcQ",
    "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
  ])("reads the YouTube video in %s", (url) => {
    expect(parseVideoUrl(url)).toEqual(yt);
  });

  it("reads a Vimeo video", () => {
    expect(parseVideoUrl("https://vimeo.com/123456789")).toEqual({ provider: "vimeo", id: "123456789" });
    expect(parseVideoUrl("https://player.vimeo.com/video/123456789")).toEqual({ provider: "vimeo", id: "123456789" });
  });

  it.each([
    "https://www.youtube.com/@channel",
    "https://evil.test/watch?v=dQw4w9WgXcQ",
    "http://youtu.be/dQw4w9WgXcQ",
    "javascript:alert(1)",
    "not a link",
    "https://vimeo.com/channels/staffpicks",
  ])("refuses %s", (url) => {
    expect(parseVideoUrl(url)).toBeNull();
  });
});

describe("embed addresses", () => {
  it("builds privacy-friendly player addresses", () => {
    expect(videoEmbedSrc(yt as never)).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(videoEmbedSrc({ provider: "vimeo", id: "123" })).toBe("https://player.vimeo.com/video/123?dnt=1");
  });

  it("accepts a Google Maps embed address as it is", () => {
    expect(embedSrc("https://www.google.com/maps/embed?pb=abc")).toBe("https://www.google.com/maps/embed?pb=abc");
  });

  it("turns a video link into its player address", () => {
    expect(embedSrc("https://youtu.be/dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  });

  it.each(["https://www.google.com/search?q=x", "http://www.google.com/maps/embed?pb=abc", "https://maps.evil.test/maps/embed"])("refuses %s", (url) => {
    expect(embedSrc(url)).toBeNull();
  });
});
