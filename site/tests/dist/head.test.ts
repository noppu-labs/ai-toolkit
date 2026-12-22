import { existsSync, readdirSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { ABOVE_THE_FOLD_FONTS } from "../../src/lib/font-files.ts";
import { SITE_NAME, THEME_COLORS } from "../../src/lib/head.ts";
import { HOME_HEAD } from "../../src/lib/pages.ts";
import { SITE_URL } from "../../src/lib/site.ts";
import { type OpenedPage, openPage } from "./browser.ts";

const DIST = new URL("../../dist/", import.meta.url);
const NO_FLASH = readFileSync(
  new URL("../../src/scripts/no-flash.js", import.meta.url),
  "utf8",
);
const LEGACY_REDIRECT = readFileSync(
  new URL("../../src/scripts/legacy-skills-redirect.js", import.meta.url),
  "utf8",
);

let opened: OpenedPage;

beforeAll(async () => {
  opened = await openPage("/", { javaScript: false });
});

afterAll(async () => {
  await opened.close();
});

/**
 * The attribute of the one element `selector` matches, or `null` at once when none does.
 * Two matches fail the test (Playwright's strict mode).
 */
async function attribute(
  selector: string,
  name: string,
): Promise<string | null> {
  const element = opened.page.locator(selector);
  return (await element.count()) === 0 ? null : element.getAttribute(name);
}

/** Each element of the page's head, in order, as far as the inline scripts are concerned. */
function headElements({
  page,
}: OpenedPage): Promise<
  { themeColor: boolean; inlineScript: boolean; text: string | undefined }[]
> {
  return page.locator("head > *").evaluateAll((elements) =>
    elements.map((element) => ({
      themeColor: element.matches('meta[name="theme-color"]'),
      inlineScript: element.matches(
        'script:not([src]):not([type="application/ld+json"])',
      ),
      text: element.textContent?.trim(),
    })),
  );
}

/** The text of each inline script in the page's head, in order. */
async function inlineScripts(
  target: OpenedPage,
): Promise<(string | undefined)[]> {
  const head = await headElements(target);

  return head
    .filter((element) => element.inlineScript)
    .map((element) => element.text);
}

/** The `@type` of each JSON-LD block in a built page's HTML. */
function jsonLdTypes(html: string): string[] {
  return [
    ...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs),
  ].map((match) => JSON.parse(match[1] ?? "{}")["@type"]);
}

/** The meta with this `property` or `name`. */
function meta(key: string): Promise<string | null> {
  return attribute(`meta[property="${key}"], meta[name="${key}"]`, "content");
}

describe("the home page's sharing tags", () => {
  it("carries the home page's title and description", async () => {
    expect(await opened.page.title()).toBe(HOME_HEAD.title);
    expect(await meta("og:title")).toBe(HOME_HEAD.title);
    expect(await meta("description")).toBe(HOME_HEAD.description);
    expect(await meta("og:description")).toBe(HOME_HEAD.description);
  });

  it("points the canonical link and og:url at the site root", async () => {
    expect(await attribute('link[rel="canonical"]', "href")).toBe(
      `${SITE_URL}/`,
    );
    expect(await meta("og:url")).toBe(`${SITE_URL}/`);
  });

  it("shares the 1200×630 social card", async () => {
    expect(await meta("og:image")).toBe(`${SITE_URL}/og-image.png`);
    expect(await meta("og:image:type")).toBe("image/png");
    expect(await meta("og:image:width")).toBe("1200");
    expect(await meta("og:image:height")).toBe("630");
    expect(await meta("og:image:alt")).toMatch(/\S/);
    expect(await meta("og:site_name")).toMatch(/AI Toolkit/);
  });

  it("gives X the large card and the image's alt text, leaving the rest to the Open Graph tags", async () => {
    expect(await meta("twitter:card")).toBe("summary_large_image");
    expect(await meta("twitter:image:alt")).toBe(await meta("og:image:alt"));
    const fallbacks = ["twitter:title", "twitter:description", "twitter:image"];
    expect(await Promise.all(fallbacks.map(meta))).toEqual([null, null, null]);
  });

  it("serves the social card from public/", async () => {
    const response = await fetch(new URL("/og-image.png", inject("baseUrl")));

    expect(response.ok).toBe(true);
    expect(response.headers.get("content-type")).toBe("image/png");
  });
});

describe("the home page's JSON-LD", () => {
  it("describes the site as a WebSite published by Noppu Labs", async () => {
    const scripts = await opened.page
      .locator('script[type="application/ld+json"]')
      .allTextContents();

    expect(scripts.map((text) => JSON.parse(text))).toEqual([
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "Noppu Labs AI Toolkit",
        url: "https://toolkit.noppu.com/",
        description: HOME_HEAD.description,
        publisher: {
          "@type": "Organization",
          "@id": "https://noppu.com/#organization",
          name: "Noppu Labs",
          url: "https://noppu.com/",
          sameAs: ["https://github.com/noppu-labs"],
        },
      },
    ]);
  });

  it("names the site as og:site_name does", async () => {
    expect(await meta("og:site_name")).toBe(SITE_NAME);
    expect(SITE_NAME).toBe("Noppu Labs AI Toolkit");
  });

  /** Each built page's path under `dist/`, with the `@type` of each of its JSON-LD blocks. */
  function builtPages(): { file: string; types: string[] }[] {
    return readdirSync(DIST, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".html"))
      .map((file) => ({
        file,
        types: jsonLdTypes(readFileSync(new URL(file, DIST), "utf8")),
      }));
  }

  it("is the only built page with a WebSite node", () => {
    const pages = builtPages();

    expect(pages.length).toBeGreaterThan(1);
    expect(
      pages
        .filter(({ types }) => types.includes("WebSite"))
        .map(({ file }) => file),
    ).toEqual(["index.html"]);
  });

  it("leaves plugin pages with only their own blocks", () => {
    const pluginPages = builtPages().filter(({ file }) =>
      /^(plugins|opencode)\/[^/]+\/index\.html$/.test(file),
    );

    expect(pluginPages.length).toBeGreaterThan(0);
    expect(
      pluginPages.filter(({ file }) => file.startsWith("opencode/")),
    ).toEqual([]);
    for (const { file, types } of pluginPages) {
      expect(types, file).toEqual(["BreadcrumbList", "SoftwareApplication"]);
    }
  });
});

describe("the home page's theme", () => {
  it("gives the browser chrome the light and the dark theme colour", async () => {
    const themeColors = await opened.page
      .locator('meta[name="theme-color"]')
      .evaluateAll((metas) =>
        metas.map((meta) => ({
          media: meta.getAttribute("media"),
          content: meta.getAttribute("content"),
        })),
      );

    expect(themeColors).toEqual([
      { media: "(prefers-color-scheme: light)", content: THEME_COLORS.light },
      { media: "(prefers-color-scheme: dark)", content: THEME_COLORS.dark },
    ]);
  });

  it("inlines the no-flash script, then the legacy link redirect, after the theme-color metas", async () => {
    const head = await headElements(opened);

    expect(await inlineScripts(opened)).toEqual([
      NO_FLASH.trim(),
      LEGACY_REDIRECT.trim(),
    ]);
    expect(head.findLastIndex((element) => element.themeColor)).toBeLessThan(
      head.findIndex((element) => element.inlineScript),
    );
  });

  it("inlines only the no-flash script on another page", async () => {
    const skills = await openPage("/skills", { javaScript: false });

    try {
      expect(await inlineScripts(skills)).toEqual([NO_FLASH.trim()]);
    } finally {
      await skills.close();
    }
  });
});

describe("the home page's font preloads", () => {
  /** The built stylesheets, which name each font file they load. */
  function stylesheets(): string[] {
    return readdirSync(new URL("_astro/", DIST))
      .filter((file) => file.endsWith(".css"))
      .map((file) => readFileSync(new URL(`_astro/${file}`, DIST), "utf8"));
  }

  it.each(ABOVE_THE_FOLD_FONTS)(
    "preloads the built %s, the file the stylesheet loads",
    async (font) => {
      const stem = font.replace(/\.woff2$/, "");
      const links = await opened.page
        .locator("link[rel=preload]")
        .evaluateAll((elements) =>
          elements.map((link) => ({
            href: link.getAttribute("href") ?? "",
            as: link.getAttribute("as"),
            type: link.getAttribute("type"),
            cors: link.hasAttribute("crossorigin"),
          })),
        );
      const preloads = links.filter((link) =>
        link.href.split("/").at(-1)?.startsWith(stem),
      );

      expect(preloads).toEqual([
        {
          href: expect.any(String),
          as: "font",
          type: "font/woff2",
          cors: true,
        },
      ]);
      const [{ href } = { href: "" }] = preloads;
      expect(existsSync(new URL(`.${href}`, DIST))).toBe(true);
      expect(stylesheets().some((sheet) => sheet.includes(href))).toBe(true);
    },
  );
});
