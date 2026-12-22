import type { Locator, Page } from "playwright";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  inject,
  it,
} from "vitest";
import { catalogSkills } from "../../src/lib/catalog.ts";
import { canonicalUrl, SOCIAL_CARD } from "../../src/lib/head.ts";
import type { RawSyncedManifest } from "../../src/lib/page-manifest.ts";
import { pluginHead } from "../../src/lib/pages.ts";
import { platformsWithPages } from "../../src/lib/platforms.ts";
import {
  PLUGINS_PATH,
  pluginPath,
  SECURITY_PATH,
  SITE_URL,
  SKILLS_PATH,
  skillPath,
} from "../../src/lib/site.ts";
import type {
  InRepoSitePlugin,
  SitePlugin,
  SyncedSitePlugin,
} from "../../src/lib/site-plugins.ts";
import {
  NOPPU_LABS,
  softwareApplicationJsonLd,
} from "../../src/lib/structured-data.ts";
import { githubRepoUrl, npmPackageUrl } from "../../src/lib/synced.ts";
import {
  type OpenedPage,
  type OpenPageOptions,
  openPage,
  settle,
} from "./browser.ts";
import { CATALOG, distSitePlugins } from "./site-model.ts";

/** The console error Chromium logs for the 404 status of the page's own document. */
const NOT_FOUND_LOG =
  "error: Failed to load resource: the server responded with a status of 404 (Not Found)";
const REVIEWER = "opencode-permission-reviewer";
const PLUGINS: SitePlugin<RawSyncedManifest>[] = distSitePlugins();
const IN_REPO: InRepoSitePlugin[] = PLUGINS.filter(
  (plugin) => plugin.source === "in-repo",
);
const SYNCED: SyncedSitePlugin<RawSyncedManifest>[] = PLUGINS.filter(
  (plugin) => plugin.source === "synced",
);

/** Whether the plugin is a synced OpenCode one, which carries the OpenCode facts (operating systems, hub link, npm package). */
function isSyncedOpenCode(plugin: SitePlugin<RawSyncedManifest>): boolean {
  return plugin.source === "synced" && plugin.platforms.includes("opencode");
}

const ORIGIN = "https://toolkit.example";

/** The host of a link's href, read against a placeholder origin so relative links get the page's own. */
function hostOf(href: string | null): string {
  return new URL(href ?? "", ORIGIN).hostname;
}

/** The path of a link's href. */
function pathOf(href: string | null): string {
  return new URL(href ?? "", ORIGIN).pathname;
}

/** The file name an island loads its component from, without the build's hash. */
function componentName(url: string | null): string | undefined {
  return url?.split("/").at(-1)?.split(".")[0];
}

/** A PNG's width and height, from its IHDR chunk. */
function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** The labels after the numbers, in the order the page shows its sections. */
function expectedSections(plugin: SitePlugin<RawSyncedManifest>): string[] {
  const content = plugin.source === "in-repo" ? plugin.copy : plugin.page;
  const hasInside =
    plugin.source === "in-repo" || (plugin.page.inside?.length ?? 0) > 0;

  return [
    "What it does",
    ...(hasInside ? ["What's inside"] : []),
    "How it works",
    "Requirements",
    "Security & provenance",
    ...((content.faq?.length ?? 0) > 0 ? ["Questions"] : []),
  ];
}

/** Opens `path` with no script and closes it after the tests of the enclosing `describe`. */
function probe(path: string): {
  opened: () => OpenedPage;
  attribute: (selector: string, key: string) => Promise<string | null>;
  meta: (key: string) => Promise<string | null>;
  hrefsOf: (selector: string) => Promise<(string | null)[]>;
} {
  let opened: OpenedPage | undefined;

  beforeAll(async () => {
    opened = await openPage(path, { javaScript: false });
  });

  afterAll(async () => {
    await opened?.close();
  });

  function current(): OpenedPage {
    if (opened === undefined) {
      throw new Error(`${path} is not open`);
    }
    return opened;
  }

  /**
   * The attribute of the one element `selector` matches, or `null` at once when none does.
   * Two matches fail the test (Playwright's strict mode).
   */
  async function attribute(
    selector: string,
    key: string,
  ): Promise<string | null> {
    const element = current().page.locator(selector);
    return (await element.count()) === 0 ? null : element.getAttribute(key);
  }

  return {
    opened: current,
    attribute,
    meta: (key: string) =>
      attribute(`meta[property="${key}"], meta[name="${key}"]`, "content"),
    hrefsOf: (selector: string) =>
      current()
        .page.locator(selector)
        .evaluateAll((links) => links.map((link) => link.getAttribute("href"))),
  };
}

describe.each(PLUGINS)(
  "the page for $name, before any script runs",
  (plugin) => {
    const path = pluginPath(plugin.name);
    const head = pluginHead(plugin);
    const { opened, attribute, meta, hrefsOf } = probe(path);
    const others = PLUGINS.filter((other) => other.name !== plugin.name);

    it("is served with status 200", () => {
      expect(opened().response?.status()).toBe(200);
    });

    it("carries the head that pluginHead names for it", async () => {
      const canonical = canonicalUrl(path);

      expect(await opened().page.title()).toBe(head.title);
      expect(await meta("og:title")).toBe(head.title);
      expect(await meta("description")).toBe(head.description);
      expect(await meta("og:description")).toBe(head.description);
      expect(await attribute('link[rel="canonical"]', "href")).toBe(canonical);
      expect(await meta("og:url")).toBe(canonical);
      expect(canonical).toMatch(/\/plugins\/[^/]+$/);
    });

    it("describes its breadcrumb and the plugin as JSON-LD, with operating systems for a synced plugin only", async () => {
      const scripts = await opened()
        .page.locator('script[type="application/ld+json"]')
        .allTextContents();

      expect(scripts).toHaveLength(2);
      const [breadcrumb, application] = scripts.map((text) => JSON.parse(text));
      expect(breadcrumb["@type"]).toBe("BreadcrumbList");
      expect(
        breadcrumb.itemListElement.map(
          (item: { position: number; name: string; item: string }) => [
            item.position,
            item.name,
            item.item,
          ],
        ),
      ).toEqual([
        [1, "Home", canonicalUrl("/")],
        [2, "Plugins", canonicalUrl(PLUGINS_PATH)],
        [3, plugin.name, canonicalUrl(path)],
      ]);
      expect(application).toEqual(
        JSON.parse(softwareApplicationJsonLd(plugin)),
      );
      expect(application).toMatchObject({
        "@type": "SoftwareApplication",
        name: plugin.title,
        url: canonicalUrl(path),
        softwareVersion: plugin.version,
        author: NOPPU_LABS,
        publisher: NOPPU_LABS,
      });
      expect(application).not.toHaveProperty("downloadUrl");
      expect("operatingSystem" in application).toBe(isSyncedOpenCode(plugin));
    });

    it("has one h1, the plugin's title", async () => {
      const headings = opened().page.locator("h1");

      expect(await headings.count()).toBe(1);
      expect(await headings.textContent()).toBe(plugin.title);
    });

    it("numbers the sections it has from 01, with the page's own labels", async () => {
      const eyebrows = await opened()
        .page.locator("main section > p:first-child")
        .allTextContents();
      const expected = expectedSections(plugin).map(
        (label, index) => `${String(index + 1).padStart(2, "0")} / ${label}`,
      );

      expect(eyebrows.filter((text) => /^\d\d \/ /.test(text))).toEqual(
        expected,
      );
    });

    it("has a security section with the repository and policy links, and a verify command only when the plugin has one", async () => {
      const { security } = plugin;
      const section = opened().page.locator('main section[id="security"]');
      const links = await section
        .getByRole("list", { name: "Evidence" })
        .getByRole("link")
        .evaluateAll((anchors) =>
          anchors.map((anchor) => anchor.getAttribute("href")),
        );

      expect(await section.count()).toBe(1);
      expect(links).toEqual(
        expect.arrayContaining([security.repoUrl, security.policyUrl]),
      );
      expect(links.includes(security.scorecardUrl ?? "")).toBe(
        security.scorecardUrl !== undefined,
      );
      expect(
        await section
          .getByRole("heading", { name: "Verify a release" })
          .count(),
      ).toBe(security.verify === undefined ? 0 : 1);
      expect(
        await section.getByText("has not published provenance details").count(),
      ).toBe(security.declared ? 0 : 1);
      const expectedLinks =
        2 +
        (security.scorecardUrl === undefined ? 0 : 1) +
        (security.bestPractices === undefined ? 0 : 2);

      expect(links).toHaveLength(expectedLinks);
    });

    it("links the standard on the security page from its security section", async () => {
      const link = opened().page.locator(
        `main section[id="security"] a[href="${SECURITY_PATH}"]`,
      );

      expect(await link.count()).toBe(1);
      expect(await link.textContent()).toContain(
        "The standard every project is held to",
      );
    });

    it("has every host's commands in the install box, only the first host's shown", async () => {
      const [first, ...rest] = plugin.hosts;
      const inBox = (command: string): Locator =>
        opened()
          .page.locator("astro-island")
          .getByText(command, { exact: true });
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

    it("names a tab per host when there are several, and links npm only when the plugin has a package", async () => {
      const tabs = await opened().page.getByRole("tab").allTextContents();
      const npm = opened().page.getByRole("link", { name: /^npm/ });

      expect(tabs).toEqual(
        plugin.hosts.length > 1 ? plugin.hosts.map((host) => host.label) : [],
      );
      expect(await npm.count()).toBe(plugin.packageName === undefined ? 0 : 1);
    });

    it("links the plugin list, and a More for link for each platform page the plugin runs on", async () => {
      const hrefs = await hrefsOf("main a");

      expect(hrefs).toContain(PLUGINS_PATH);
      const pages = platformsWithPages();
      const counts = await Promise.all(
        pages.map(({ label }) =>
          opened()
            .page.getByRole("link", { name: `More for ${label}` })
            .count(),
        ),
      );

      expect(counts).toEqual(
        pages.map(({ id }) => (plugin.platforms.includes(id) ? 1 : 0)),
      );
      expect(
        pages.map(({ pagePath }) => hrefs.includes(pagePath ?? "")),
      ).toEqual(pages.map(({ id }) => plugin.platforms.includes(id)));
    });

    it("has no More plugins list of the other plugins", async () => {
      const hrefs = await hrefsOf("main a");

      for (const other of others) {
        expect(hrefs).not.toContain(pluginPath(other.name));
      }
    });

    it("links the plugin list from its breadcrumb", async () => {
      expect(await hrefsOf('nav[aria-label="Breadcrumb"] a')).toEqual([
        "/",
        PLUGINS_PATH,
      ]);
    });

    it("links the header's Plugins, Skills and Security to their pages, with no in-page links", async () => {
      expect(await hrefsOf('header a[href*="#"]')).toEqual([]);
      expect(await hrefsOf('header nav a[href="/security"]')).toEqual([
        SECURITY_PATH,
      ]);
      expect(await hrefsOf('header nav a[href="/plugins"]')).toEqual([
        PLUGINS_PATH,
      ]);
      expect(await hrefsOf('header nav a[href="/skills"]')).toEqual([
        SKILLS_PATH,
      ]);
    });

    it("hydrates the header, the install box, the security panel, the footer and the consent banner only", async () => {
      const islands = await opened()
        .page.locator("astro-island")
        .evaluateAll((elements) =>
          elements.map((island) => island.getAttribute("component-url")),
        );

      expect(islands.map(componentName)).toEqual([
        "ConsentBanner",
        "HeaderIsland",
        "InstallBox",
        "SecurityPanel",
        "Footer",
      ]);
      expect(await opened().page.locator("astro-island h1").count()).toBe(0);
    });
  },
);

describe("the eyebrows of the pages the brief names", () => {
  it("numbers /plugins/review from 01 What it does to 06 Questions", () => {
    const review = PLUGINS.find(({ name }) => name === "review");

    expect(review && expectedSections(review)).toEqual([
      "What it does",
      "What's inside",
      "How it works",
      "Requirements",
      "Security & provenance",
      "Questions",
    ]);
  });

  it("leaves What's inside out of /plugins/opencode-cache-manager", () => {
    const cacheManager = PLUGINS.find(
      ({ name }) => name === "opencode-cache-manager",
    );

    expect(cacheManager && expectedSections(cacheManager)).not.toContain(
      "What's inside",
    );
  });
});

describe.each(IN_REPO)(
  "the in-repo page for $name, before any script runs",
  (plugin) => {
    const path = pluginPath(plugin.name);
    const { opened, meta, hrefsOf } = probe(path);
    const { copy, entry } = plugin;
    const skills = catalogSkills(CATALOG.plugins).filter(
      (skill) => skill.plugin === plugin.name,
    );

    it("has the copy's title and no image of its own", async () => {
      expect(await opened().page.locator("h1").textContent()).toBe(copy.title);
      expect(await meta("og:image")).toBe(SOCIAL_CARD.url);
    });

    it("has one inside section, with the skills group in it under the skills id", async () => {
      const { page } = opened();
      const inside = page.locator('[id="inside"]');

      expect(await inside.count()).toBe(1);
      expect(
        await inside
          .getByRole("heading", { level: 2, name: "What's inside" })
          .count(),
      ).toBe(1);
      expect(await page.locator('[id="skills"]').count()).toBe(1);
      expect(
        await inside
          .locator('[id="skills"]')
          .getByRole("heading", { level: 3, name: "Skills" })
          .count(),
      ).toBe(1);
    });

    it("shows a group only for each kind of component the plugin ships", async () => {
      const kinds = [
        ["workflows", entry.inside.workflows.length],
        ["hooks", entry.inside.hooks.length],
        ["agents", entry.inside.agents.length],
        ["commands", entry.inside.commands.length],
        ["rules", entry.inside.rules.length],
      ] as const;

      const counts = await Promise.all(
        kinds.map(([group]) =>
          opened().page.locator(`[data-group="${group}"] li`).count(),
        ),
      );

      expect(counts).toEqual(kinds.map(([, count]) => count));
    });

    it("shows each note of the copy under its component", async () => {
      expect(await opened().page.locator("#inside [data-note]").count()).toBe(
        Object.keys(copy.insideNotes ?? {}).length,
      );
    });

    it("links every skill's page", async () => {
      const hrefs = await hrefsOf("main a");

      for (const skill of skills) {
        expect(hrefs).toContain(skillPath(skill.name));
      }
    });

    it("shows the verify command and the on-your-machine items of its copy", async () => {
      const section = opened().page.locator('main section[id="security"]');

      const commands = plugin.security.verify?.commands ?? [];
      const counts = await Promise.all(
        commands.map((command) =>
          section.getByText(command, { exact: true }).count(),
        ),
      );

      expect(commands.length).toBeGreaterThan(0);
      expect(counts.every((count) => count > 0)).toBe(true);
      expect(await section.locator("ul li").count()).toBeGreaterThanOrEqual(
        copy.security.onYourMachine.length,
      );
    });
  },
);

describe.each(SYNCED)(
  "the synced page for $name, before any script runs",
  (plugin) => {
    const path = pluginPath(plugin.name);
    const { opened, meta, hrefsOf } = probe(path);
    const { page: manifest } = plugin;

    it("shares its own image, a served 1200×600 PNG", async () => {
      const image = (await meta("og:image")) ?? "";

      expect(image.startsWith(`${SITE_URL}/_astro/`)).toBe(true);
      expect(await meta("og:image:type")).toBe("image/png");
      expect(await meta("og:image:width")).toBe("1200");
      expect(await meta("og:image:height")).toBe("600");
      expect(await meta("og:image:alt")).toBe(manifest.image.alt);
      expect(await meta("twitter:image:alt")).toBe(manifest.image.alt);

      const response = await fetch(
        new URL(new URL(image).pathname, inject("baseUrl")),
      );
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("image/png");
      expect(pngSize(new Uint8Array(await response.arrayBuffer()))).toEqual({
        width: 1200,
        height: 600,
      });
    });

    it("names its package and repository in the JSON-LD", async () => {
      const scripts = await opened()
        .page.locator('script[type="application/ld+json"]')
        .allTextContents();
      const application = JSON.parse(scripts[1] ?? "{}");

      expect(application.sameAs).toEqual([
        githubRepoUrl(plugin.repo),
        ...(plugin.packageName === undefined
          ? []
          : [npmPackageUrl(plugin.packageName)]),
      ]);
      expect(application.alternateName).toBe(plugin.packageName);
      expect(application.operatingSystem).toBe(
        isSyncedOpenCode(plugin) ? "Linux, macOS, Windows" : undefined,
      );
    });

    it("asks visitors to star the plugin's own repository", async () => {
      const star = opened()
        .page.locator("main")
        .getByRole("link", { name: "Star on GitHub" });

      expect(await star.getAttribute("href")).toBe(githubRepoUrl(plugin.repo));
      expect(await star.isVisible()).toBe(true);
    });

    it("shows no What's inside section unless the manifest lists items", async () => {
      expect(await opened().page.locator('[id="inside"]').count()).toBe(
        (manifest.inside?.length ?? 0) > 0 ? 1 : 0,
      );
    });

    it("links the OpenCode hub", async () => {
      const hrefs = await hrefsOf("main a");

      expect(hrefs.includes("/opencode")).toBe(isSyncedOpenCode(plugin));
    });
  },
);

describe("the page for orca-phpantom, before any script runs", () => {
  const plugin = SYNCED.find(({ name }) => name === "orca-phpantom");
  const { opened, attribute, hrefsOf } = probe(pluginPath("orca-phpantom"));

  it("is in the model, from a repo that publishes no npm package", () => {
    expect(plugin?.packageName).toBeUndefined();
    expect(plugin?.platforms).toEqual(["orca"]);
  });

  it("shows one install host, with no tab strip, its command and its note", async () => {
    const { page } = opened();

    expect(await page.getByRole("tab").count()).toBe(0);
    expect(
      await page
        .getByText("orca plugin install noppu-labs/orca-phpantom", {
          exact: true,
        })
        .count(),
    ).toBeGreaterThan(0);
    expect(await page.getByText("--approve", { exact: false }).count()).toBe(1);
  });

  it("has no npm button and no npm link", async () => {
    const hrefs = await hrefsOf("main a");

    expect(
      hrefs.filter((href) =>
        ["npmjs.com", "www.npmjs.com"].includes(hostOf(href)),
      ),
    ).toEqual([]);
    expect(
      await opened()
        .page.locator("main")
        .getByRole("link", { name: /npm/i })
        .count(),
    ).toBe(0);
  });

  it("shows the Scorecard link, Best Practices 17318 with its baseline link, the verify command and the on-your-machine items", async () => {
    const section = opened().page.locator('main section[id="security"]');
    const hrefs = await section
      .locator("a")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));

    expect(
      hrefs.some(
        (href) =>
          hostOf(href) === "scorecard.dev" &&
          pathOf(href).startsWith("/viewer"),
      ),
    ).toBe(true);
    expect(
      hrefs.some(
        (href) =>
          hostOf(href) === "www.bestpractices.dev" &&
          pathOf(href).startsWith("/projects/17318"),
      ),
    ).toBe(true);
    expect(hrefs.some((href) => href?.includes("baseline"))).toBe(true);
    const commands = plugin?.security.verify?.commands ?? [];

    expect(commands.length).toBeGreaterThan(0);
    expect(
      commands.every((command) =>
        command.endsWith("--repo noppu-labs/orca-phpantom"),
      ),
    ).toBe(true);
    const counts = await Promise.all(
      commands.map((command) =>
        section.getByText(command, { exact: true }).count(),
      ),
    );

    expect(counts.every((count) => count > 0)).toBe(true);
    const items = (await section.locator("ul li").allTextContents()).map(
      (text) => text.trim(),
    );
    const expected = (plugin?.security.onYourMachine ?? []).map((item) =>
      item.replaceAll("`", ""),
    );

    expect(expected.length).toBeGreaterThan(0);
    for (const text of expected) {
      expect(items).toContain(text);
    }
  });

  it("links More for Orca, and no other platform page", async () => {
    expect(
      await opened().page.getByRole("link", { name: "More for Orca" }).count(),
    ).toBe(1);
    expect(await attribute('main a[href="/orca"]', "href")).toBe("/orca");
    expect(await attribute('main a[href="/claude-code"]', "href")).toBeNull();
  });

  it("describes the plugin without operating systems or an alternate name", async () => {
    const scripts = await opened()
      .page.locator('script[type="application/ld+json"]')
      .allTextContents();
    const application = JSON.parse(scripts[1] ?? "{}");

    expect(application).not.toHaveProperty("operatingSystem");
    expect(application).not.toHaveProperty("alternateName");
    expect(application.sameAs).toEqual([
      githubRepoUrl("noppu-labs/orca-phpantom"),
    ]);
  });

  it("links no OpenCode hub", async () => {
    expect(await attribute('main a[href="/opencode"]', "href")).toBeNull();
  });
});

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
      ...options
    }: Pick<OpenPageOptions, "storage" | "colorScheme"> & {
      settled?: boolean;
    } = {},
  ): Promise<OpenedPage> {
    const page = await openPage(path, options);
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
    const review = IN_REPO.find(({ name }) => name === "review");
    if (review === undefined) {
      throw new Error("no page for review");
    }

    const { hosts } = review;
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
    ["skills-cli", "skills CLI"],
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

  it("hydrates /plugins/orca-phpantom with opencode stored and shows no tab strip", async () => {
    const { page, errors } = await open(pluginPath("orca-phpantom"), {
      storage: {
        "ai-toolkit-preferences": JSON.stringify({
          state: { installMethod: "opencode" },
          version: 1,
        }),
      },
    });

    expect(await page.locator("astro-island[ssr]").count()).toBe(0);
    expect(await page.getByRole("tab").count()).toBe(0);
    expect(errors).toEqual([]);
  });

  it("hydrates /plugins/laravel with opencode stored, which it has no host for, and selects its first host", async () => {
    const laravel = IN_REPO.find(({ name }) => name === "laravel");
    const first = laravel?.hosts[0]?.label;
    if (first === undefined) {
      throw new Error("no host for laravel");
    }

    const { page, errors } = await open(pluginPath("laravel"), {
      storage: {
        "ai-toolkit-preferences": JSON.stringify({
          state: { installMethod: "opencode" },
          version: 1,
        }),
      },
    });

    expect(await page.locator("astro-island[ssr]").count()).toBe(0);
    expect(
      await page
        .getByRole("tab", { name: first, exact: true })
        .getAttribute("aria-selected"),
    ).toBe("true");
    expect(errors).toEqual([]);
  });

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

  it.each(SYNCED.map(({ name }) => name))(
    "hydrates %s with no console errors",
    async (name) => {
      const { page, errors } = await open(pluginPath(name));

      expect(await page.locator("astro-island[ssr]").count()).toBe(0);
      expect(errors).toEqual([]);
    },
  );

  it("frames orca-phpantom's verify command in a box with its note below, in dark", async () => {
    const { page, errors } = await open(pluginPath("orca-phpantom"), {
      colorScheme: "dark",
    });
    const section = page.locator('main section[id="security"]');
    const box = section.locator("div.bg-terminal").filter({
      has: page.getByRole("heading", { name: "Verify a release" }),
    });
    const note = section.getByText(
      "Download the tarball from the GitHub release first.",
    );

    expect(
      await page.evaluate(() =>
        document.documentElement.classList.contains("dark"),
      ),
    ).toBe(true);
    // The header bar stays white with black text in the dark theme.
    expect(
      await box
        .getByRole("heading", { name: "Verify a release" })
        .evaluate((heading: Element): string[] => {
          const bar = heading.parentElement;
          if (bar === null) {
            throw new Error("the heading has no header bar");
          }
          const { backgroundColor, color } = getComputedStyle(bar);

          return [backgroundColor, color];
        }),
    ).toEqual(["rgb(255, 255, 255)", "rgb(0, 0, 0)"]);
    expect(
      await box.getByRole("button", { name: "Copy verify command" }).count(),
    ).toBe(1);
    expect(await box.getByText("Download the tarball").count()).toBe(0);
    const frame = await box.boundingBox();
    const below = await note.boundingBox();

    expect(below?.y).toBeGreaterThanOrEqual(
      (frame?.y ?? Number.NaN) + (frame?.height ?? Number.NaN),
    );
    expect(errors).toEqual([]);
  });

  it("switches the permission reviewer's install box to OpenCode V1", async () => {
    const reviewer = SYNCED.find(({ name }) => name === REVIEWER);
    const [v2, v1] = reviewer?.hosts ?? [];
    const v2Command = v2?.commands[0] ?? "";
    const v1Command = v1?.commands[0] ?? "";
    expect(v1Command).toMatch(/^bunx /);
    const { page, errors } = await open(pluginPath(REVIEWER));

    await page.getByRole("tab", { name: "OpenCode V1" }).click();

    await expect.poll(() => commandOf(page, v1Command).isVisible()).toBe(true);
    // Base UI leaves both panels unhidden for a moment after the click.
    await expect.poll(() => commandOf(page, v2Command).isVisible()).toBe(false);
    expect(
      await page
        .getByRole("tab", { name: "OpenCode V1" })
        .getAttribute("aria-selected"),
    ).toBe("true");
    expect(errors).toEqual([]);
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

describe("the permission reviewer's install box across a reload", () => {
  async function selectedTabs(page: Page): Promise<string[]> {
    return page.getByRole("tab", { selected: true }).allTextContents();
  }

  it("selects the first OpenCode host after a reload that follows choosing OpenCode V1", async () => {
    const reviewer = SYNCED.find(({ name }) => name === REVIEWER);
    const firstOpenCode = reviewer?.hosts.find(
      ({ platform }) => platform === "opencode",
    )?.label;
    expect(firstOpenCode).toBeDefined();
    const opened = await openPage(pluginPath(REVIEWER));
    try {
      const { page } = opened;
      page.setDefaultTimeout(5000);
      await settle(page);

      await page.getByRole("tab", { name: "OpenCode V1" }).click();

      expect(await selectedTabs(page)).toEqual(["OpenCode V1"]);

      await page.reload();
      await settle(page);

      expect(await selectedTabs(page)).toEqual([firstOpenCode]);
      expect(opened.errors).toEqual([]);
    } finally {
      await opened.close();
    }
  });
});
