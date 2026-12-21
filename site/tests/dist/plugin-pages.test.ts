import type { Locator, Page } from "playwright";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { catalogSkills } from "../../src/lib/catalog.ts";
import { canonicalUrl, SOCIAL_CARD } from "../../src/lib/head.ts";
import { pluginInstallHosts } from "../../src/lib/install-methods.ts";
import { pluginHead } from "../../src/lib/pages.ts";
import { PLUGINS_PATH, pluginPath, skillPath } from "../../src/lib/site.ts";
import { type OpenedPage, openPage, settle } from "./browser.ts";
import { CATALOG, IN_REPO_PAGES as PAGES } from "./site-model.ts";

/** The console error Chromium logs for the 404 status of the page's own document. */
const NOT_FOUND_LOG =
  "error: Failed to load resource: the server responded with a status of 404 (Not Found)";

/** The file name an island loads its component from, without the build's hash. */
function componentName(url: string | null): string | undefined {
  return url?.split("/").at(-1)?.split(".")[0];
}

describe.each(PAGES)(
  "the page for $plugin.name, before any script runs",
  (page) => {
    const { plugin, copy } = page;
    const path = pluginPath(plugin.name);
    const head = pluginHead(page);
    const skills = catalogSkills(CATALOG.plugins).filter(
      (skill) => skill.plugin === plugin.name,
    );
    const others = PAGES.filter((other) => other.plugin.name !== plugin.name);
    const hosts = pluginInstallHosts(plugin);
    let opened: OpenedPage;

    beforeAll(async () => {
      opened = await openPage(path, { javaScript: false });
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
      key: string,
    ): Promise<string | null> {
      const element = opened.page.locator(selector);
      return (await element.count()) === 0 ? null : element.getAttribute(key);
    }

    function meta(key: string): Promise<string | null> {
      return attribute(
        `meta[property="${key}"], meta[name="${key}"]`,
        "content",
      );
    }

    function hrefsOf(selector: string): Promise<(string | null)[]> {
      return opened.page
        .locator(selector)
        .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
    }

    it("is served with status 200", () => {
      expect(opened.response?.status()).toBe(200);
    });

    it("carries the head that pluginHead names for it", async () => {
      const canonical = canonicalUrl(path);

      expect(await opened.page.title()).toBe(head.title);
      expect(await meta("og:title")).toBe(head.title);
      expect(await meta("description")).toBe(head.description);
      expect(await meta("og:description")).toBe(head.description);
      expect(await attribute('link[rel="canonical"]', "href")).toBe(canonical);
      expect(await meta("og:url")).toBe(canonical);
      expect(canonical).toMatch(/\/plugins\/[^/]+$/);
    });

    it("describes its breadcrumb as JSON-LD", async () => {
      const scripts = await opened.page
        .locator('script[type="application/ld+json"]')
        .allTextContents();

      expect(scripts).toHaveLength(1);
      const data = JSON.parse(scripts[0] ?? "");
      expect(data["@type"]).toBe("BreadcrumbList");
      expect(data.itemListElement).toHaveLength(2);
      expect(data.itemListElement[0]).toMatchObject({
        position: 1,
        name: "Home",
        item: canonicalUrl("/"),
      });
      expect(data.itemListElement[1]).toMatchObject({
        position: 2,
        name: plugin.name,
        item: canonicalUrl(path),
      });
    });

    it("has one h1, the copy's title", async () => {
      const headings = opened.page.locator("h1");

      expect(await headings.count()).toBe(1);
      expect(await headings.textContent()).toBe(copy.title);
    });

    it("has one inside section, with the skills group in it under the skills id", async () => {
      const inside = opened.page.locator('[id="inside"]');

      expect(await inside.count()).toBe(1);
      expect(
        await inside
          .getByRole("heading", { level: 2, name: "What's inside" })
          .count(),
      ).toBe(1);
      expect(await opened.page.locator('[id="skills"]').count()).toBe(1);
      expect(
        await inside
          .locator('[id="skills"]')
          .getByRole("heading", { level: 3, name: "Skills" })
          .count(),
      ).toBe(1);
    });

    it("shows a group only for each kind of component the plugin ships", async () => {
      const kinds = [
        ["workflows", plugin.inside.workflows.length],
        ["hooks", plugin.inside.hooks.length],
        ["agents", plugin.inside.agents.length],
        ["commands", plugin.inside.commands.length],
        ["rules", plugin.inside.rules.length],
      ] as const;

      const counts = await Promise.all(
        kinds.map(([group]) =>
          opened.page.locator(`[data-group="${group}"] li`).count(),
        ),
      );

      expect(counts).toEqual(kinds.map(([, count]) => count));
    });

    it("shows each note of the copy under its component", async () => {
      expect(await opened.page.locator("#inside [data-note]").count()).toBe(
        Object.keys(copy.insideNotes ?? {}).length,
      );
    });

    it("numbers its sections from 01 to 05 with the page's own labels", async () => {
      const eyebrows = await opened.page
        .locator("main section > p:first-child")
        .allTextContents();

      expect(eyebrows.filter((text) => /^\d\d — /.test(text))).toEqual([
        "01 — What it does",
        "02 — What's inside",
        "03 — How it works",
        "04 — Requirements",
        "05 — Questions",
      ]);
    });

    it("shares the site's social card", async () => {
      expect(await meta("og:image")).toBe(SOCIAL_CARD.url);
    });

    it("has every host's commands in the install box, only the first host's shown", async () => {
      const [first, ...rest] = hosts;
      const inBox = (command: string): Locator =>
        opened.page.locator("astro-island").getByText(command, { exact: true });
      const shown = (commands: readonly string[]): Promise<boolean[]> =>
        Promise.all(commands.map((command) => inBox(command).isVisible()));

      if (first === undefined) {
        throw new Error(`${plugin.name} has no install host`);
      }

      const firstCommands = first.commands;
      const restCommands = rest.flatMap((host) => host.commands);
      const allCommands = [...firstCommands, ...restCommands];
      const counts = await Promise.all(
        allCommands.map((command) => inBox(command).count()),
      );

      // isVisible() is false for a missing element too, so first check that each is there.
      expect(
        allCommands.filter((_command, index) => counts[index] === 0),
      ).toEqual([]);
      expect(firstCommands.length).toBeGreaterThan(0);
      expect(await shown(firstCommands)).toEqual(firstCommands.map(() => true));
      expect(await shown(restCommands)).toEqual(restCommands.map(() => false));
    });

    it("names a tab per host, and links npm only when the plugin has a package", async () => {
      const tabs = await opened.page.getByRole("tab").allTextContents();
      const npm = opened.page.getByRole("link", { name: /^npm/ });

      expect(tabs).toEqual(hosts.map((host) => host.label));
      expect(await npm.count()).toBe(
        plugin.opencodePackage === undefined ? 0 : 1,
      );
    });

    it("links every skill's page, every other plugin's page and the plugin list", async () => {
      const hrefs = await hrefsOf("main a");

      for (const skill of skills) {
        expect(hrefs).toContain(skillPath(skill.name));
      }
      for (const other of others) {
        expect(hrefs).toContain(pluginPath(other.plugin.name));
      }
      expect(hrefs).toContain(PLUGINS_PATH);
    });

    it("links the plugin list from its breadcrumb", async () => {
      expect(await hrefsOf('nav[aria-label="Breadcrumb"] a')).toEqual([
        "/",
        PLUGINS_PATH,
      ]);
    });

    it("sends the header's section links to the home page and the Plugins link to the catalogue", async () => {
      expect(await hrefsOf('header a[href*="#"]')).toEqual([
        "/#install",
        "/#skills",
        "/#security",
      ]);
      expect(await hrefsOf('header nav a[href="/plugins"]')).toEqual([
        PLUGINS_PATH,
      ]);
    });

    it("hydrates the header, the install box, the footer and the consent banner only", async () => {
      const islands = await opened.page
        .locator("astro-island")
        .evaluateAll((elements) =>
          elements.map((island) => island.getAttribute("component-url")),
        );

      expect(islands.map(componentName)).toEqual([
        "ConsentBanner",
        "HeaderIsland",
        "InstallBox",
        "Footer",
      ]);
      expect(await opened.page.locator("astro-island h1").count()).toBe(0);
    });
  },
);

describe("a plugin page with scripts", () => {
  const opened: OpenedPage[] = [];

  afterEach(async () => {
    await Promise.all(opened.splice(0).map((page) => page.close()));
  });

  /** Opens `path` of the built site and has `afterEach` close it. */
  async function open(
    path: string,
    {
      settled = true,
      storage,
    }: { settled?: boolean; storage?: Record<string, string> } = {},
  ): Promise<OpenedPage> {
    const page = await openPage(path, storage === undefined ? {} : { storage });
    opened.push(page);
    // Fail on a missing element well before the test's own timeout.
    page.page.setDefaultTimeout(5000);
    if (settled) {
      await settle(page.page);
    }
    return page;
  }

  /** The command in the install box; the page's copy may quote it too. */
  function commandOf(page: Page, command: string): Locator {
    return page.locator("astro-island").getByText(command, { exact: true });
  }

  it("hydrates /plugins/review with no console errors, and its OpenCode tab shows the OpenCode commands", async () => {
    const review = PAGES.find(({ plugin }) => plugin.name === "review");
    if (review === undefined) {
      throw new Error("no page for review");
    }

    const hosts = pluginInstallHosts(review.plugin);
    const claudeCommand = hosts.find(({ label }) => label !== "OpenCode")
      ?.commands[0];
    const opencodeCommand = hosts.find(({ label }) => label === "OpenCode")
      ?.commands[0];
    if (claudeCommand === undefined || opencodeCommand === undefined) {
      throw new Error("review has no Claude Code or no OpenCode command");
    }

    expect(opencodeCommand).toMatch(/^opencode plugin add /);
    const { page, errors } = await open(pluginPath("review"));

    expect(await page.locator("astro-island[ssr]").count()).toBe(0);

    await page.getByRole("tab", { name: "OpenCode" }).click();

    await expect
      .poll(() => commandOf(page, opencodeCommand).isVisible())
      .toBe(true);
    // Base UI leaves both panels unhidden for a moment after the click.
    await expect
      .poll(() => commandOf(page, claudeCommand).isVisible())
      .toBe(false);
    expect(errors).toEqual([]);
  });

  it.each([
    ["opencode", "OpenCode"],
    ["orca", "Claude Code"],
  ])(
    "hydrates /plugins/review with %s stored and selects the %s tab",
    async (stored, label) => {
      const { page, errors } = await open(pluginPath("review"), {
        storage: {
          "ai-toolkit-preferences": JSON.stringify({
            state: { installMethod: stored },
            version: 1,
          }),
        },
      });

      expect(await page.locator("astro-island[ssr]").count()).toBe(0);
      expect(
        await page
          .getByRole("tab", { name: label, exact: true })
          .getAttribute("aria-selected"),
      ).toBe("true");
      expect(errors).toEqual([]);
    },
  );

  it("shows the pr-review-stages workflow with its note on /plugins/review", async () => {
    const { page } = await open(pluginPath("review"));
    const row = page.locator('[data-group="workflows"] li');

    expect(await row.count()).toBe(1);
    expect(await row.locator("span").first().textContent()).toBe(
      "pr-review-stages",
    );
    expect(await row.locator("[data-note]").count()).toBe(1);
    expect(
      await page.locator('[data-group="hooks"] li').first().textContent(),
    ).toContain("PreToolUse on");
  });

  it("shows the agents, commands and rules groups on /plugins/laravel", async () => {
    const { page } = await open(pluginPath("laravel"));

    const counts = await Promise.all(
      ["agents", "commands", "rules"].map((group) =>
        page.locator(`[data-group="${group}"] li`).count(),
      ),
    );

    expect(counts.every((count) => count > 0)).toBe(true);
    expect(
      await page.locator('[data-group="commands"] li').first().textContent(),
    ).toContain("/laravel:");
  });

  it("answers a mistyped plugin URL with the 404 page, never the home page", async () => {
    const { page, response, errors } = await open("/plugins/nope", {
      settled: false,
    });

    expect(response?.status()).toBe(404);
    expect(await page.locator("h1").allTextContents()).toEqual([
      "This page wandered off",
    ]);
    // Only the browser's report of that 404 itself; any other entry fails.
    expect(errors).toEqual([NOT_FOUND_LOG]);
  });
});
