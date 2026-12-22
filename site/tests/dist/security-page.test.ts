import { describe, expect, it } from "vitest";
import { canonicalUrl } from "../../src/lib/head.ts";
import { SECURITY_HEAD } from "../../src/lib/pages.ts";
import {
  GENERIC_VERIFY_COMMAND,
  securityRows,
} from "../../src/lib/security.ts";
import { pluginSecurityPath, SECURITY_PATH } from "../../src/lib/site.ts";
import { openPage, pastTheRightEdge, trackPages } from "./browser.ts";
import { distSitePlugins } from "./site-model.ts";

const PLUGINS = distSitePlugins();
const ROWS = securityRows(PLUGINS);

const { open, track } = trackPages();

function componentName(url: string | null): string {
  return (url ?? "").split("/").pop()?.split(".")[0] ?? "";
}

describe("/security before any script runs", () => {
  it("is served with the head SECURITY_HEAD names", async () => {
    const { page, response } = track(
      await openPage(SECURITY_PATH, { javaScript: false }),
    );

    expect(response?.status()).toBe(200);
    expect(await page.title()).toBe(SECURITY_HEAD.title);
    expect(
      await page.locator('meta[name="description"]').getAttribute("content"),
    ).toBe(SECURITY_HEAD.description);
    expect(
      await page.locator('link[rel="canonical"]').getAttribute("href"),
    ).toBe(canonicalUrl(SECURITY_PATH));
  });

  it("has one h1, and describes its breadcrumb as JSON-LD", async () => {
    const { page } = track(
      await openPage(SECURITY_PATH, { javaScript: false }),
    );
    const scripts = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();

    expect(await page.locator("h1").allTextContents()).toEqual([
      "The standard every project meets.",
    ]);
    expect(scripts).toHaveLength(1);
    expect(JSON.parse(scripts[0] ?? "").itemListElement).toMatchObject([
      { position: 1, name: "Home", item: canonicalUrl("/") },
      { position: 2, name: "Security", item: canonicalUrl(SECURITY_PATH) },
    ]);
  });

  it("shows the six standard cards and the generic verify command", async () => {
    const { page } = track(
      await openPage(SECURITY_PATH, { javaScript: false }),
    );

    expect(await page.locator("main h3").count()).toBe(6);
    expect(await page.locator("main").textContent()).toContain(
      GENERIC_VERIFY_COMMAND,
    );
  });

  it("lists a row per repo, with a panel link for every plugin", async () => {
    const { page } = track(
      await openPage(SECURITY_PATH, { javaScript: false }),
    );
    const panels = await page
      .locator('main table a[href*="#"]')
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));

    expect(await page.locator("main table tbody tr").count()).toBe(ROWS.length);
    expect(panels.toSorted()).toEqual(
      PLUGINS.map((plugin) => pluginSecurityPath(plugin.name)).toSorted(),
    );
  });

  it("names a repo's Scorecard and Best Practices evidence, or says Not published", async () => {
    const { page } = track(
      await openPage(SECURITY_PATH, { javaScript: false }),
    );
    const texts = await page
      .locator("main table tbody tr")
      .evaluateAll((rows) => rows.map((row) => row.textContent ?? ""));

    for (const [index, row] of ROWS.entries()) {
      const text = texts[index] ?? "";

      expect(text).toContain(row.repo);
      expect(text.includes(String(row.bestPractices?.id))).toBe(
        row.bestPractices !== undefined,
      );
      expect(text.match(/Not published/g)?.length ?? 0).toBe(
        (row.scorecardUrl === undefined ? 1 : 0) +
          (row.bestPractices === undefined ? 1 : 0),
      );
    }
  });

  it("marks Security as the current page in the header, and nothing else", async () => {
    const { page } = track(
      await openPage(SECURITY_PATH, { javaScript: false }),
    );

    expect(
      await page.locator('header nav a[aria-current="page"]').allTextContents(),
    ).toEqual(["Security"]);
  });
});

describe.each(["light", "dark"] as const)("/security in %s", (colorScheme) => {
  it("ties the title's mark, the card tags and the table header with one green, in black text", async () => {
    const { page } = await open(SECURITY_PATH, { colorScheme });
    const colors = (selector: string): Promise<string[]> =>
      page.locator(selector).evaluateAll((elements) =>
        elements.map((element) => {
          const { backgroundColor, color } = getComputedStyle(element);

          return `${backgroundColor} / ${color}`;
        }),
      );
    const mark = await colors("h1 span");
    const tags = await colors("main [data-tag]");
    const header = await colors("main thead tr");

    expect(mark).toHaveLength(1);
    expect(tags).toHaveLength(6);
    expect(new Set([...tags, ...header]).size).toBe(1);
    expect(tags[0]?.split(" / ")[0]).toBe(mark[0]?.split(" / ")[0]);
  });

  it("sets the verify card apart from the five standards", async () => {
    const { page } = await open(SECURITY_PATH, { colorScheme });
    const cards = await page
      .locator("main li:has([data-tag])")
      .evaluateAll((elements) =>
        elements.map((card) => {
          const { backgroundColor, borderTopColor } = getComputedStyle(card);

          return { backgroundColor, borderTopColor };
        }),
      );
    const [first, verify] = [cards[0], cards[5]];
    const mark = await page
      .locator("h1 span")
      .evaluate((element) => getComputedStyle(element).borderTopColor);

    expect(cards).toHaveLength(6);
    expect(
      new Set(cards.slice(0, 5).map((card) => card.backgroundColor)),
    ).toEqual(new Set([first?.backgroundColor]));
    expect(verify?.backgroundColor).not.toBe(first?.backgroundColor);
    // Black in both themes, where the other cards' border turns grey in the dark one.
    expect(verify?.borderTopColor).toBe(mark);
  });
});

describe("/security hydrating", () => {
  it("hydrates the header, the standard's verify line, the footer and the consent banner only", async () => {
    const { page, errors } = await open(SECURITY_PATH);
    const islands = await page
      .locator("astro-island")
      .evaluateAll((elements) =>
        elements.map((island) => island.getAttribute("component-url")),
      );

    expect(islands.map(componentName)).toEqual([
      "ConsentBanner",
      "HeaderIsland",
      "SecurityStandard",
      "Footer",
    ]);
    expect(await page.locator("astro-island h1").count()).toBe(0);
    expect(errors).toEqual([]);
  });

  it("hydrates every island, leaving the verify line's copy button in place", async () => {
    const { page, errors } = await open(SECURITY_PATH);

    expect(await page.locator("astro-island[ssr]").count()).toBe(0);
    expect(
      await page
        .getByRole("button", { name: "Copy verify command" })
        .isVisible(),
    ).toBe(true);
    expect(errors).toEqual([]);
  });
});

describe("/security on a phone", () => {
  it("never scrolls sideways at 390px", async () => {
    const { page, errors } = await open(SECURITY_PATH, {
      width: 390,
      height: 844,
    });

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    expect(await pastTheRightEdge(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
});
