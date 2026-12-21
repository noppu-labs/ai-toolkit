import type { Locator, Page } from "playwright";
import { describe, expect, it } from "vitest";
import { pluginInstallCommand } from "../../src/lib/install-methods.ts";
import { OPENCODE_PATH } from "../../src/lib/opencode.ts";
import { PLUGIN_ORDER } from "../../src/lib/plugins.ts";
import { pluginPath } from "../../src/lib/site.ts";
import {
  belowHeader,
  hydrated,
  isFocused,
  type OpenedPage,
  type OpenPageOptions,
  openPage,
  pastTheRightEdge,
  settle,
  trackPages,
} from "./browser.ts";

/** The standalone OpenCode plugins, whose pages the home page links to. */
const OPENCODE_PLUGINS = [
  "opencode-permission-reviewer",
  "opencode-cache-manager",
] as const;

const DESKTOP = { width: 1440, height: 900 } as const;
const PHONE = { width: 390, height: 844 } as const;

/** The preferences store's entry for a visitor who chose the skills CLI. */
const SKILLS_CLI_SAVED = {
  "ai-toolkit-preferences":
    '{"state":{"installMethod":"skills-cli"},"version":1}',
} as const;

const { open, track } = trackPages();

/** Opens a legacy home-page link and waits until it has landed on `/skills`, hydrated and settled. */
async function openRedirected(
  path: string,
  options: OpenPageOptions = {},
): Promise<OpenedPage> {
  const opened = track(
    await openPage(path, { ...options, waitForHydration: false }),
  );
  await opened.page.waitForURL((url) => url.pathname === "/skills");
  await hydrated(opened.page);
  await settle(opened.page);
  return opened;
}

/** Whether any of the element lies inside the viewport's width. */
function onScreen(element: Locator): Promise<boolean> {
  return element.evaluate((node: Element): boolean => {
    const { left, right } = node.getBoundingClientRect();
    return right > 0 && left < window.innerWidth;
  });
}

function skillsLink(page: Page, plugin: string): Locator {
  return page.getByRole("link", {
    name: new RegExp(`^See \\d+ ${plugin} skills$`),
  });
}

describe.each([DESKTOP, PHONE])(
  "the home page hydrating at $width × $height",
  (viewport) => {
    it("hydrates the bare page", async () => {
      const { errors } = await open("/", viewport);

      expect(errors).toEqual([]);
    });

    it("hydrates the dark theme", async () => {
      const { page, errors } = await open("/", {
        ...viewport,
        colorScheme: "dark",
      });
      const toggle = page.getByRole("button", {
        name: "Switch to light theme",
      });

      expect(
        await page.evaluate(() =>
          document.documentElement.classList.contains("dark"),
        ),
      ).toBe(true);
      expect(await toggle.locator("svg.lucide-sun").count()).toBe(1);
      expect(errors).toEqual([]);
    });

    it("hydrates a saved install method", async () => {
      const { page, errors } = await open("/", {
        ...viewport,
        storage: SKILLS_CLI_SAVED,
      });
      const copyLabels = await page
        .locator("#install")
        .getByRole("button", { name: /^Copy / })
        .evaluateAll((buttons) =>
          buttons.map((button) => button.getAttribute("aria-label")),
        );

      expect(copyLabels).toEqual(
        PLUGIN_ORDER.map(
          (plugin) => `Copy ${pluginInstallCommand(plugin, "skills-cli")}`,
        ),
      );
      expect(errors).toEqual([]);
    });
  },
);

describe("the home page", () => {
  it("offers a skip link to the main content, shown when focused", async () => {
    const { page, errors } = await open("/");
    const skip = page.getByRole("link", { name: "Skip to content" });

    expect(await skip.getAttribute("href")).toBe("#main");
    expect(await page.getByRole("main").getAttribute("id")).toBe("main");
    expect(await onScreen(skip)).toBe(false);

    await page.keyboard.press("Tab");

    expect(await isFocused(skip)).toBe(true);
    expect(await onScreen(skip)).toBe(true);
    expect(errors).toEqual([]);
  });

  it.each([false, true])(
    "scrolls to the URL's section once rendered (reduced motion: %s)",
    async (reducedMotion) => {
      const { page, errors } = await open("/#security", { reducedMotion });

      // A smooth scroll down the whole page takes well over a second.
      await expect
        .poll(async () => Math.abs(await belowHeader(page, "#security")), {
          timeout: 5000,
        })
        .toBeLessThanOrEqual(2);
      expect(errors).toEqual([]);
    },
  );

  it("lands a section's heading just below the sticky header", async () => {
    const { page, errors } = await open("/#plugins", {
      ...PHONE,
      reducedMotion: true,
    });
    const header = page.getByRole("banner");
    const heading = page.getByRole("heading", {
      name: "Review anywhere. Go deep on your stack.",
    });

    await expect
      .poll(async () => Math.abs(await belowHeader(page, "#plugins")))
      .toBeLessThanOrEqual(2);
    const headerBottom = (await header.boundingBox())?.y ?? Number.NaN;
    const headingTop = (await heading.boundingBox())?.y ?? Number.NaN;
    expect(headingTop).toBeGreaterThan(headerBottom);
    expect(errors).toEqual([]);
  });

  it("opens the plugin's page from a card's skills link", async () => {
    const { page, errors } = await open("/", { reducedMotion: true });

    await skillsLink(page, "laravel").click();
    await page.waitForURL((url) => url.pathname === "/plugins/laravel");

    expect(new URL(page.url()).search).toBe("");
    expect(new URL(page.url()).hash).toBe("#skills");
    expect(errors).toEqual([]);
  });

  it("stays on the home page for a query string the catalogue does not use", async () => {
    const { page, errors } = await open("/?other=1");

    expect(new URL(page.url()).pathname).toBe("/");
    expect(new URL(page.url()).search).toBe("?other=1");
    expect(errors).toEqual([]);
  });

  it("has no skills section: the catalogue is at /skills", async () => {
    const { page, errors } = await open("/");

    expect(await page.locator("#skills").count()).toBe(0);
    expect(
      await page.locator('a[href="/skills"]').evaluateAll((l) => l.length),
    ).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  it("sends an old /?skill= link to /skills with that skill open", async () => {
    const { page, errors } = await openRedirected("/?skill=pr-review", {
      width: 1280,
      height: 900,
    });

    expect(new URL(page.url()).search).toBe("?skill=pr-review");
    await expect
      .poll(() =>
        page
          .getByRole("complementary", { name: "Skill details" })
          .textContent(),
      )
      .toContain("pr-review");
    expect(errors).toEqual([]);
  });

  it("sends an old /?plugin= link to /skills filtered to that plugin", async () => {
    const { page, errors } = await openRedirected("/?plugin=laravel", {
      reducedMotion: true,
    });
    const laravel = page
      .getByRole("group", { name: "Filter by plugin" })
      .getByRole("button", { name: /^laravel \d+ skills$/ });

    expect(new URL(page.url()).search).toBe("?plugin=laravel");
    await expect.poll(() => laravel.getAttribute("aria-pressed")).toBe("true");
    expect(errors).toEqual([]);
  });

  it("links to the OpenCode hub and to both plugin pages", async () => {
    const { page, errors } = await open("/");
    const hrefs = await page
      .locator("a")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));

    expect(hrefs).toContain(OPENCODE_PATH);
    for (const name of OPENCODE_PLUGINS) {
      expect(hrefs).toContain(pluginPath(name));
    }
    expect(errors).toEqual([]);
  });

  it("has no horizontal scroll on a phone", async () => {
    const { page, errors } = await open("/", { width: 360, height: 740 });

    expect(await page.getByRole("main").isVisible()).toBe(true);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
    // The frame clips sideways overflow instead of scrolling it.
    expect(await pastTheRightEdge(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  it("works when localStorage throws", async () => {
    const { page, errors } = await open("/", {
      storageBlocked: true,
      colorScheme: "dark",
    });

    expect(
      await page.evaluate(() =>
        document.documentElement.classList.contains("dark"),
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  });

  it("hydrates every island within 2 seconds of load", async () => {
    // `openPage` returns once the `load` event has fired.
    const { page, errors } = track(
      await openPage("/", { waitForHydration: false }),
    );

    await page.waitForFunction(
      () => document.querySelector("astro-island[ssr]") === null,
      undefined,
      { timeout: 2000 },
    );
    await settle(page);
    expect(errors).toEqual([]);
  });
});
