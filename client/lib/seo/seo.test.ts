// Run with `npm test`. The site address is read when the module loads, so it is set first and the
// modules are imported after it.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PublicSettings } from "../public-types.ts";

process.env.NEXT_PUBLIC_SITE_URL = "https://www.example.ge/";
delete process.env.SITE_NOINDEX;
delete process.env.VERCEL_ENV;
delete process.env.CONTEXT;

const { SITE_URL, absoluteUrl, addressLocales, buildMetadata, languageAlternates } = await import("./metadata.ts");
const { ORGANIZATION_ID, breadcrumbJsonLd, contractorJsonLd, serializeJsonLd, serviceJsonLd, websiteJsonLd } = await import("./jsonld.ts");
const { isNoindexDeployment } = await import("./indexing.ts");

// The settings the API sends when nothing is filled in (EMPTY_SETTINGS), with a name and address.
const settings: PublicSettings = {
  companyName: "MANI DEVELOPMENT",
  tagline: "",
  email: "",
  phone: "",
  address: "",
  hours: "",
  instagramUrl: "",
  linkedinUrl: "",
  facebookUrl: "",
  behanceUrl: "",
  whatsappNumber: "",
  messengerUsername: "",
  mapUrl: "",
  latitude: null,
  longitude: null,
  defaultSeoDescription: "",
  defaultOgImage: null,
  googleSiteVerification: "",
  gtmContainerId: "",
  logoOnLight: null,
  logoOnDark: null,
  headerLogoScale: 100,
  footerLogoScale: 100,
  reviewThanksTitle: "",
  reviewThanksBody: "",
};

describe("site address", () => {
  it("drops the trailing slash and builds absolute URLs", () => {
    assert.equal(SITE_URL, "https://www.example.ge");
    assert.equal(absoluteUrl("/"), "https://www.example.ge");
    assert.equal(absoluteUrl("/ka/projects"), "https://www.example.ge/ka/projects");
    assert.equal(absoluteUrl("https://cdn.example.com/a.jpg"), "https://cdn.example.com/a.jpg");
  });
});

describe("addressLocales", () => {
  it("lists all built-in languages when the feed doesn't know the address", () => {
    assert.deepEqual(addressLocales(undefined), ["en", "ka", "ru"]);
  });
  it("keeps only the built-in languages the feed lists, then the added ones", () => {
    assert.deepEqual(addressLocales(["ka", "xx"], ["de"]), ["ka", "de"]);
  });
  it("never lists a built-in language twice", () => {
    assert.deepEqual(addressLocales(["ka"], ["ka", "de"]), ["ka", "de"]);
  });
});

describe("languageAlternates", () => {
  it("maps each language to its own address, with Georgian as x-default", () => {
    assert.deepEqual(languageAlternates("/projects", ["en", "ka", "ru"]), {
      en: "/projects",
      ka: "/ka/projects",
      ru: "/ru/projects",
      "x-default": "/ka/projects",
    });
  });
  it("falls back to the first language for x-default when there is no Georgian version", () => {
    assert.deepEqual(languageAlternates("/", ["en"]), { en: "/", "x-default": "/" });
  });
});

describe("buildMetadata", () => {
  it("gives each language version a self-referencing canonical and reciprocal hreflang", () => {
    const en = buildMetadata({ locale: "en", path: "/about", settings, title: "About" });
    const ka = buildMetadata({ locale: "ka", path: "/about", settings, title: "About" });
    assert.equal(en.alternates?.canonical, "/about");
    assert.equal(ka.alternates?.canonical, "/ka/about");
    assert.deepEqual(en.alternates?.languages, ka.alternates?.languages);
    assert.equal(en.openGraph?.url, "/about");
  });

  it("points a language without its own version at one that exists", () => {
    const meta = buildMetadata({ locale: "en", path: "/projects/vake", settings, locales: ["ka"] });
    assert.equal(meta.alternates?.canonical, "/ka/projects/vake");
    assert.deepEqual(meta.alternates?.languages, { ka: "/ka/projects/vake", "x-default": "/ka/projects/vake" });
  });

  it("includes the languages the admin added", () => {
    const meta = buildMetadata({ locale: "de", path: "/", settings, added: ["de"] });
    assert.equal(meta.alternates?.canonical, "/de");
    assert.equal((meta.alternates?.languages as Record<string, string>).de, "/de");
  });

  it("adds the company to the share title, but not to an absolute title", () => {
    const page = buildMetadata({ locale: "en", path: "/about", settings, title: "About" });
    assert.equal(page.title, "About");
    assert.equal(page.openGraph?.title, "About — MANI DEVELOPMENT");
    const home = buildMetadata({ locale: "en", path: "/", settings, title: "MANI DEVELOPMENT — Houses", absoluteTitle: true });
    assert.deepEqual(home.title, { absolute: "MANI DEVELOPMENT — Houses" });
  });

  it("takes the page description, then the site's, then the fallback", () => {
    const fallback = "Fallback.";
    assert.equal(buildMetadata({ locale: "en", path: "/", settings, description: " Page. ", fallbackDescription: fallback }).description, "Page.");
    const withDefault = { ...settings, defaultSeoDescription: "Site." };
    assert.equal(buildMetadata({ locale: "en", path: "/", settings: withDefault, fallbackDescription: fallback }).description, "Site.");
    assert.equal(buildMetadata({ locale: "en", path: "/", settings, fallbackDescription: fallback }).description, fallback);
  });

  it("uses an absolute share image, the branded fallback when there is none", () => {
    const meta = buildMetadata({ locale: "en", path: "/", settings });
    const images = meta.openGraph?.images as { url: string; width: number; height: number }[];
    assert.deepEqual([images[0].url, images[0].width, images[0].height], ["https://www.example.ge/og-default.png", 1200, 630]);
  });

  it("is indexable by default and follows the page's robots fields", () => {
    assert.deepEqual(buildMetadata({ locale: "en", path: "/", settings }).robots, { index: true, follow: true });
    assert.deepEqual(buildMetadata({ locale: "en", path: "/x", settings, index: false }).robots, { index: false, follow: true });
  });

  it("adds Search Console verification only when set", () => {
    assert.equal(buildMetadata({ locale: "en", path: "/", settings }).verification, undefined);
    const verified = buildMetadata({ locale: "en", path: "/", settings: { ...settings, googleSiteVerification: "abc" } });
    assert.deepEqual(verified.verification, { google: "abc" });
  });
});

describe("isNoindexDeployment", () => {
  it("keeps production indexable", () => {
    assert.equal(isNoindexDeployment({}), false);
    assert.equal(isNoindexDeployment({ VERCEL_ENV: "production" }), false);
    assert.equal(isNoindexDeployment({ CONTEXT: "production" }), false);
    assert.equal(isNoindexDeployment({ SITE_NOINDEX: "0" }), false);
  });
  it("keeps staging and previews out of search results", () => {
    assert.equal(isNoindexDeployment({ SITE_NOINDEX: "1", VERCEL_ENV: "production" }), true);
    assert.equal(isNoindexDeployment({ VERCEL_ENV: "preview" }), true);
    assert.equal(isNoindexDeployment({ VERCEL_ENV: "development" }), true);
    assert.equal(isNoindexDeployment({ CONTEXT: "deploy-preview" }), true);
    assert.equal(isNoindexDeployment({ CONTEXT: "branch-deploy" }), true);
  });
});

describe("serviceJsonLd", () => {
  const service = { id: "1", slug: "permits", title: "Permits", summary: "Approvals", description: "", features: ["Filing"], image: null };
  const read = (s: PublicSettings) => JSON.parse(serializeJsonLd(serviceJsonLd(service, s, "ka")));

  it("describes the service at its own address, provided by the company", () => {
    const data = read({ ...settings, address: "Tbilisi" });
    assert.equal(data.url, "https://www.example.ge/ka/services/permits");
    assert.equal(data.description, "Approvals");
    assert.equal(data.provider["@id"], ORGANIZATION_ID);
    assert.equal("@context" in data.provider, false);
    assert.equal(data.hasOfferCatalog.itemListElement[0].itemOffered.name, "Filing");
  });

  it("names the company even without an address", () => {
    assert.equal(read(settings).provider.name, "MANI DEVELOPMENT");
  });
});

describe("serializeJsonLd", () => {
  it("can't close the script tag, and reads back unchanged", () => {
    const data = { name: "</script><script>alert(1)</script> <!-- & -->", n: 1 };
    const out = serializeJsonLd(data);
    assert.doesNotMatch(out, /[<>&]/);
    assert.deepEqual(JSON.parse(out), data);
  });
});

describe("structured data", () => {
  const full = {
    ...settings,
    address: "1 Example St, Tbilisi",
    phone: "+995 555 00 00 00",
    instagramUrl: "https://instagram.com/x",
    facebookUrl: "javascript:alert(1)",
    latitude: 41.7,
    longitude: 44.8,
  };

  it("describes the company only when it has an address", () => {
    assert.equal(contractorJsonLd(settings, "en"), null);
    const org = contractorJsonLd(full, "ka")!;
    assert.equal(org["@type"], "GeneralContractor");
    assert.equal(org["@id"], ORGANIZATION_ID);
    assert.equal(org.url, "https://www.example.ge/ka");
    assert.equal(org.telephone, "+995 555 00 00 00");
    assert.deepEqual(org.sameAs, ["https://instagram.com/x"]);
    assert.deepEqual(org.geo, { "@type": "GeoCoordinates", latitude: 41.7, longitude: 44.8 });
    assert.equal("email" in org, false);
  });

  it("links the website to the company only when the company is described", () => {
    assert.equal("publisher" in websiteJsonLd(settings, "en"), false);
    assert.deepEqual(websiteJsonLd(full, "ru").publisher, { "@id": ORGANIZATION_ID });
    assert.equal(websiteJsonLd(full, "ru").url, "https://www.example.ge/ru");
  });

  it("numbers breadcrumbs from 1 with absolute addresses in the page's language", () => {
    const crumbs = breadcrumbJsonLd(
      [
        { name: "Home", path: "/" },
        { name: "Projects", path: "/projects" },
      ],
      "ka",
    );
    assert.deepEqual(crumbs.itemListElement, [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.example.ge/ka" },
      { "@type": "ListItem", position: 2, name: "Projects", item: "https://www.example.ge/ka/projects" },
    ]);
  });
});
