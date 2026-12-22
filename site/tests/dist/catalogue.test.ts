import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { canonicalUrl } from "../../src/lib/head.ts";
import { PLUGINS_HEAD } from "../../src/lib/pages.ts";
import { PLATFORM_IDS, PLATFORMS } from "../../src/lib/platforms.ts";
import { PLUGINS_PATH, pluginPath } from "../../src/lib/site.ts";
import { type OpenedPage, openPage, settle } from "./browser.ts";
import { distSitePlugins } from "./site-model.ts";

const PLUGINS = distSitePlugins();
const CARD_LINKS = "main article h3 a";

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hrefsOf(opened: OpenedPage): Promise<(string | null)[]> {
  return opened.page
    .locator(CARD_LINKS)
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
}

describe("/plugins before any script runs", () => {
  let opened: OpenedPage;

  beforeAll(async () => {
    opened = await openPage(PLUGINS_PATH, { javaScript: false });
  });

  afterAll(async () => {
    await opened.close();
  });

  it("is served with the head PLUGINS_HEAD names", async () => {
    const { page } = opened;

    expect(opened.response?.status()).toBe(200);
    expect(await page.title()).toBe(PLUGINS_HEAD.title);
    expect(
      await page.locator('meta[name="description"]').getAttribute("content"),
    ).toBe(PLUGINS_HEAD.description);
    expect(
      await page.locator('link[rel="canonical"]').getAttribute("href"),
    ).toBe(canonicalUrl(PLUGINS_PATH));
  });

  it("has one h1", async () => {
    expect(await opened.page.locator("h1").allTextContents()).toEqual([
      "Plugins",
    ]);
  });

  it("describes its breadcrumb as JSON-LD", async () => {
    const scripts = await opened.page
      .locator('script[type="application/ld+json"]')
      .allTextContents();

    expect(scripts).toHaveLength(1);
    expect(JSON.parse(scripts[0] ?? "").itemListElement).toMatchObject([
      { position: 1, name: "Home", item: canonicalUrl("/") },
      { position: 2, name: "Plugins", item: canonicalUrl(PLUGINS_PATH) },
    ]);
  });

  it("shows one card per plugin, in the model's order, each linking the plugin's page, all visible", async () => {
    expect(PLUGINS.length).toBeGreaterThan(0);
    expect(await hrefsOf(opened)).toEqual(PLUGINS.map(({ path }) => path));
    const cards = opened.page.locator("main article");
    expect(
      await cards.evaluateAll((all) =>
        all.every((card) => card.getClientRects().length > 0),
      ),
    ).toBe(true);
  });

  it("counts every platform chip on /plugins", async () => {
    const chips = opened.page
      .getByRole("group", { name: "Filter plugins by agent" })
      .getByRole("button");
    const perPlatform = PLATFORM_IDS.map((id) => ({
      label: PLATFORMS[id].tagLabel,
      count: PLUGINS.filter(({ platforms }) => platforms.includes(id)).length,
    })).filter(({ count }) => count > 0);
    const expected = [{ label: "All", count: PLUGINS.length }, ...perPlatform];

    const matches = await Promise.all(
      expected.map(async ({ label, count }) => {
        const name = new RegExp(`^${escapeRegExp(label)}\\s*${count}$`);
        const chip = chips.and(opened.page.getByRole("button", { name }));

        return [label, await chip.count()];
      }),
    );

    expect(matches).toEqual(expected.map(({ label }) => [label, 1]));
    expect(await chips.count()).toBe(expected.length);
  });

  it("marks Plugins as the current page in the header", async () => {
    expect(
      await opened.page
        .locator('header nav a[aria-current="page"]')
        .allTextContents(),
    ).toEqual(["Plugins"]);
  });
});

describe("/plugins with scripts", () => {
  let opened: OpenedPage | undefined;

  afterAll(async () => {
    await opened?.close();
  });

  it("shows only the plugins that install on OpenCode for ?platform=opencode, and hydrates without errors", async () => {
    await opened?.close();
    opened = await openPage(`${PLUGINS_PATH}?platform=opencode`);
    opened.page.setDefaultTimeout(5000);
    await settle(opened.page);
    const expected = PLUGINS.filter(({ platforms }) =>
      platforms.includes("opencode"),
    ).map(({ path }) => path);

    expect(expected.length).toBeGreaterThan(0);
    expect(expected.length).toBeLessThan(PLUGINS.length);
    expect(await hrefsOf(opened)).toEqual(expected);
    expect(opened.errors).toEqual([]);
  });

  it("shows an Orca chip counting one plugin, and only the orca-phpantom card for ?platform=orca", async () => {
    await opened?.close();
    opened = await openPage(`${PLUGINS_PATH}?platform=orca`);
    opened.page.setDefaultTimeout(5000);
    await settle(opened.page);
    const chip = opened.page.getByRole("button", { name: /^Orca\s*1$/ });

    expect(await chip.count()).toBe(1);
    expect(await chip.getAttribute("aria-pressed")).toBe("true");
    expect(await hrefsOf(opened)).toEqual([pluginPath("orca-phpantom")]);
    expect(opened.errors).toEqual([]);
  });
});
