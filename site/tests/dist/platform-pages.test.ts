import { describe, expect, it } from "vitest";
import { canonicalUrl } from "../../src/lib/head.ts";
import {
  alsoOn,
  builtFor,
  platformCommand,
  skillsOn,
} from "../../src/lib/platform-pages.ts";
import {
  PLATFORMS,
  type PlatformId,
  platformsWithPages,
} from "../../src/lib/platforms.ts";
import {
  PLUGINS_PATH,
  pluginPath,
  SKILLS_PATH,
  skillPath,
} from "../../src/lib/site.ts";
import { OPENCODE_PATH } from "../../src/lib/synced.ts";
import { openPage, pastTheRightEdge, settle, trackPages } from "./browser.ts";
import { distSitePlugins } from "./site-model.ts";

const PLUGINS = distSitePlugins();

/** The page path of a platform that has one; throws when the registry gives it none. */
function pagePathOf(id: PlatformId): string {
  const { pagePath } = PLATFORMS[id];
  if (pagePath === undefined) {
    throw new Error(`the platform "${id}" has no pagePath`);
  }

  return pagePath;
}

const ORCA_PATH: string = pagePathOf("orca");
const CLAUDE_CODE_PATH: string = pagePathOf("claude-code");
const REVIEWER = "opencode-permission-reviewer";
const BUILT_FOR = builtFor(PLUGINS, "opencode");
const ALSO_ON = alsoOn(PLUGINS, "opencode");
const SKILLS = skillsOn(PLUGINS, "opencode");

const { open, track } = trackPages();

function componentName(url: string | null): string {
  return (url ?? "").split("/").pop()?.split(".")[0] ?? "";
}

describe("the OpenCode platform page", () => {
  const TITLE = "Plugins for OpenCode · AI Toolkit";

  it("keeps the /opencode URL, with its own title, description and canonical URL", async () => {
    const { page, response } = track(
      await openPage(OPENCODE_PATH, { javaScript: false }),
    );
    const description = await page
      .locator('meta[name="description"]')
      .getAttribute("content");

    expect(response?.status()).toBe(200);
    expect(await page.title()).toBe(TITLE);
    expect(description).toContain("permission reviewer");
    expect(description).toContain("cache manager");
    expect(description).toContain("review and investigate");
    expect(description?.length).toBeLessThanOrEqual(160);
    expect(
      await page.locator('link[rel="canonical"]').getAttribute("href"),
    ).toBe(canonicalUrl(OPENCODE_PATH));
  });

  it("has one h1, the three numbered blocks and a breadcrumb back home", async () => {
    const { page } = track(
      await openPage(OPENCODE_PATH, { javaScript: false }),
    );

    expect(await page.locator("h1").allTextContents()).toEqual([
      "Plugins for OpenCode.",
    ]);
    expect(await page.locator("main h2").allTextContents()).toEqual([
      "Fewer prompts, cheaper sessions.",
      "The toolkit's skills, packaged for OpenCode.",
      "Load the toolkit's skills in OpenCode.",
    ]);
    expect(
      await page.locator("main section > p.uppercase").allTextContents(),
    ).toEqual([
      "01 — Built for OpenCode",
      "02 — Also on OpenCode",
      "03 — Skills you can load",
    ]);
    expect(
      await page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("link")
        .evaluateAll((links) => links.map((a) => a.getAttribute("href"))),
    ).toEqual(["/"]);
  });

  it("lists the built-for plugins with their opencode plugin add commands", async () => {
    const { page } = track(
      await openPage(OPENCODE_PATH, { javaScript: false }),
    );
    const hrefs = await page
      .locator("main article h3 a")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
    const commands = await page.locator("main article code").allTextContents();

    expect(BUILT_FOR.map(({ name }) => name)).toEqual([
      REVIEWER,
      "opencode-cache-manager",
    ]);
    for (const plugin of BUILT_FOR) {
      expect(hrefs).toContain(pluginPath(plugin.name));
      expect(commands).toContain(platformCommand(plugin, "opencode"));
      expect(platformCommand(plugin, "opencode")).toMatch(
        /^opencode plugin add /,
      );
    }
  });

  it("lists review and investigate as also on OpenCode, with their platform tags and no command of their own", async () => {
    const { page } = track(
      await openPage(OPENCODE_PATH, { javaScript: false }),
    );
    const hrefs = await page
      .locator("main article h3 a")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));

    expect(ALSO_ON.map(({ name }) => name)).toEqual(["review", "investigate"]);
    for (const plugin of ALSO_ON) {
      expect(hrefs).toContain(pluginPath(plugin.name));
    }
    const tags = await Promise.all(
      ALSO_ON.map((plugin) =>
        page
          .locator("main article", {
            has: page.locator(`h3 a[href="${pluginPath(plugin.name)}"]`),
          })
          .locator('ul[aria-label="Installs on"] li')
          .allTextContents(),
      ),
    );

    expect(tags).toEqual(
      ALSO_ON.map((plugin) =>
        plugin.platforms.map((id) => PLATFORMS[id].tagLabel),
      ),
    );
    expect(await page.locator("main article").count()).toBe(
      BUILT_FOR.length + ALSO_ON.length,
    );
    expect(await page.locator("main article code").count()).toBe(
      BUILT_FOR.length,
    );
  });

  it("lists the nine skills OpenCode loads, each linking to its page", async () => {
    const { page } = track(
      await openPage(OPENCODE_PATH, { javaScript: false }),
    );
    const hrefs = await page
      .locator("main ul a")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));

    expect(SKILLS).toHaveLength(9);
    expect(hrefs).toEqual(SKILLS.map(({ name }) => skillPath(name)));
  });

  it("ends with a band that links the plugin catalogue", async () => {
    const { page } = track(
      await openPage(OPENCODE_PATH, { javaScript: false }),
    );
    const link = page.locator(`main a[href="${PLUGINS_PATH}"]`).last();

    expect((await link.textContent())?.trim()).toBe("All plugins");
  });

  it("describes its breadcrumb as JSON-LD", async () => {
    const { page } = track(
      await openPage(OPENCODE_PATH, { javaScript: false }),
    );
    const scripts = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();

    expect(scripts).toHaveLength(1);
    expect(JSON.parse(scripts[0] ?? "").itemListElement).toMatchObject([
      { position: 1, name: "Home", item: canonicalUrl("/") },
      { position: 2, name: "OpenCode", item: canonicalUrl(OPENCODE_PATH) },
    ]);
  });

  it("hydrates the header, the built-for cards, the footer and the consent banner only", async () => {
    const { page, errors } = await open(OPENCODE_PATH);
    const islands = await page
      .locator("astro-island")
      .evaluateAll((elements) =>
        elements.map((island) => island.getAttribute("component-url")),
      );

    expect(islands.map(componentName)).toEqual([
      "ConsentBanner",
      "HeaderIsland",
      "PlatformBlocks",
      "Footer",
    ]);
    expect(await page.locator("astro-island h1").count()).toBe(0);
    expect(await page.locator("astro-island[ssr]").count()).toBe(0);
    expect(errors).toEqual([]);
  });
});

describe("the Orca platform page", () => {
  const BUILT_FOR_ORCA = builtFor(PLUGINS, "orca");

  it("has an h1 with Orca, a Built for section with the orca-phpantom card and no skills section", async () => {
    const { page, response } = track(
      await openPage(ORCA_PATH, { javaScript: false }),
    );
    const hrefs = await page
      .locator("main article h3 a")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));

    expect(response?.status()).toBe(200);
    expect(await page.locator("h1").textContent()).toContain("Orca");
    expect(BUILT_FOR_ORCA.map(({ name }) => name)).toEqual(["orca-phpantom"]);
    expect(hrefs).toEqual([pluginPath("orca-phpantom")]);
    expect(
      await page.locator("main section > p.uppercase").allTextContents(),
    ).toEqual(["01 — Built for Orca"]);
    expect(
      await page.locator("main a", { hasText: "Skills you can load" }).count(),
    ).toBe(0);
    expect(await page.locator("main section ul a").count()).toBe(0);
  });

  it("shows the install command of the orca-phpantom card", async () => {
    const { page } = track(await openPage(ORCA_PATH, { javaScript: false }));
    const commands = await page.locator("main article code").allTextContents();

    expect(commands).toContain("orca plugin install noppu-labs/orca-phpantom");
  });

  it("colours the hero chip dot with the orca-phpantom accent", async () => {
    const { page } = track(await openPage(ORCA_PATH, { javaScript: false }));

    expect(
      await page
        .locator("main section:has(h1) span.bg-plugin-orca-phpantom")
        .count(),
    ).toBeGreaterThan(0);
  });

  it("has the canonical URL https://toolkit.noppu.com/orca", async () => {
    const { page } = track(await openPage(ORCA_PATH, { javaScript: false }));

    expect(
      await page.locator('link[rel="canonical"]').getAttribute("href"),
    ).toBe(canonicalUrl(ORCA_PATH));
  });
});

describe("the Claude Code platform page", () => {
  const ALSO_ON_CLAUDE = alsoOn(PLUGINS, "claude-code");
  const SKILLS_CLAUDE = skillsOn(PLUGINS, "claude-code");

  it("has an h1 with Claude Code, and no Built for section", async () => {
    const { page, response } = track(
      await openPage(CLAUDE_CODE_PATH, { javaScript: false }),
    );

    expect(response?.status()).toBe(200);
    expect(await page.locator("h1").textContent()).toContain("Claude Code");
    expect(builtFor(PLUGINS, "claude-code")).toEqual([]);
    expect(
      await page.locator("main section > p.uppercase").allTextContents(),
    ).toEqual(["01 — Also on Claude Code", "02 — Skills you can load"]);
    expect(
      (await page.locator("main h2").allTextContents()).filter(
        (text) => text.trim() === "",
      ),
    ).toEqual([]);
  });

  it("lists the four in-repo plugins under Also on, and the skills they load", async () => {
    const { page } = track(
      await openPage(CLAUDE_CODE_PATH, { javaScript: false }),
    );
    const hrefs = await page
      .locator("main article h3 a")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
    const skillHrefs = await page
      .locator("main ul a")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));

    expect(ALSO_ON_CLAUDE.map(({ name }) => name).toSorted()).toEqual(
      ["inertia-react", "investigate", "laravel", "review"].toSorted(),
    );
    expect(hrefs).toEqual(ALSO_ON_CLAUDE.map(({ name }) => pluginPath(name)));
    expect(SKILLS_CLAUDE.length).toBeGreaterThan(0);
    expect(skillHrefs).toEqual(
      SKILLS_CLAUDE.map(({ name }) => skillPath(name)),
    );
  });

  it("keeps the hero chip dot neutral", async () => {
    const { page } = track(
      await openPage(CLAUDE_CODE_PATH, { javaScript: false }),
    );
    const dot = page.locator("main section:has(h1) span.bg-main");

    expect(await dot.count()).toBeGreaterThan(0);
    expect(
      await page
        .locator('main section:has(h1) span[class*="bg-plugin-"]')
        .count(),
    ).toBe(0);
  });
});

describe("the plugin pages' More for links", () => {
  it("names Orca on /plugins/orca-phpantom, and Claude Code and OpenCode on /plugins/review", async () => {
    const orca = track(
      await openPage(pluginPath("orca-phpantom"), { javaScript: false }),
    );
    const review = track(
      await openPage(pluginPath("review"), { javaScript: false }),
    );

    expect(
      await orca.page.getByRole("link", { name: "More for Orca" }).count(),
    ).toBe(1);
    expect(
      await review.page
        .getByRole("link", { name: "More for Claude Code" })
        .count(),
    ).toBe(1);
    expect(
      await review.page
        .getByRole("link", { name: "More for OpenCode" })
        .count(),
    ).toBe(1);
  });
});

describe("the footer on every page", () => {
  it.each([
    "/",
    "/skills/deep",
    OPENCODE_PATH,
    pluginPath(REVIEWER),
    pluginPath("review"),
  ])("links each platform page under Platforms on %s", async (path) => {
    const { page } = track(await openPage(path, { javaScript: false }));
    const column = page.locator("footer").getByRole("link", {
      name: /^(Claude Code|OpenCode|Orca)$/,
    });

    expect(await column.allTextContents()).toEqual([
      "Claude Code",
      "OpenCode",
      "Orca",
    ]);
    expect(
      await column.evaluateAll((links) =>
        links.map((link) => link.getAttribute("href")),
      ),
    ).toEqual(platformsWithPages().map(({ pagePath }) => pagePath));
  });

  it.each(["/", OPENCODE_PATH, pluginPath(REVIEWER)])(
    "has no OpenCode link in the header of %s",
    async (path) => {
      const { page } = track(await openPage(path, { javaScript: false }));

      expect(
        await page
          .locator("header nav")
          .getByRole("link", { name: "OpenCode", exact: true })
          .count(),
      ).toBe(0);
    },
  );
});

describe("every page type", () => {
  const PHONE = { width: 390, height: 844 } as const;
  const PHONE_PATHS = [
    ...platformsWithPages().map(({ pagePath }) => pagePath),
    ...PLUGINS.map(({ name }) => pluginPath(name)),
    "/",
    PLUGINS_PATH,
    SKILLS_PATH,
  ];

  it.each(PHONE_PATHS)(
    "has nothing past the right edge at 390px: %s",
    async (path) => {
      const phone = track(await openPage(path, PHONE));
      await settle(phone.page);

      expect(await pastTheRightEdge(phone.page)).toEqual([]);
      expect(phone.errors).toEqual([]);
    },
  );
});
