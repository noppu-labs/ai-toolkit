import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, inject, it } from "vitest";
import { readSyncedPlugins } from "../../scripts/opencode/content.ts";
import { canonicalUrl } from "../../src/lib/head.ts";
import { OPENCODE_PATH } from "../../src/lib/opencode.ts";
import { PLUGIN_ORDER } from "../../src/lib/plugins.ts";
import { pluginPath, pluginSkillsPath } from "../../src/lib/site.ts";
import {
  type OpenedPage,
  openPage,
  pastTheRightEdge,
  settle,
} from "./browser.ts";

const SITE_DIR = fileURLToPath(new URL("../..", import.meta.url));
const PLUGINS = readSyncedPlugins(SITE_DIR);
const REVIEWER = "opencode-permission-reviewer";

describe("the OpenCode hub", () => {
  const HUB_TITLE =
    "OpenCode plugins for permission review and prompt caching · AI Toolkit";
  const opened: OpenedPage[] = [];

  afterEach(async () => {
    await Promise.all(opened.splice(0).map((page) => page.close()));
  });

  async function openHub(javaScript: boolean): Promise<OpenedPage> {
    const hub = await openPage(OPENCODE_PATH, { javaScript });
    opened.push(hub);
    hub.page.setDefaultTimeout(5000);
    if (javaScript) {
      await settle(hub.page);
    }
    return hub;
  }

  it("is served with its own title, description and canonical URL", async () => {
    const { page, response } = await openHub(false);
    const description = await page
      .locator('meta[name="description"]')
      .getAttribute("content");

    expect(response?.status()).toBe(200);
    expect(await page.title()).toBe(HUB_TITLE);
    expect(description).toContain("permission reviewer");
    expect(description).toContain("cache manager");
    expect(description).toContain("review and investigate");
    expect(description?.length).toBeLessThanOrEqual(160);
    expect(
      await page.locator('link[rel="canonical"]').getAttribute("href"),
    ).toBe(canonicalUrl(OPENCODE_PATH));
  });

  it("has one h1 and the two section headings", async () => {
    const { page } = await openHub(false);

    expect(await page.locator("h1").count()).toBe(1);
    expect(await page.locator("h1").textContent()).toBe(
      "Plugins for OpenCode.",
    );
    expect(await page.locator("main h2").allTextContents()).toEqual([
      "Fewer prompts, cheaper sessions.",
      "The toolkit's skills, on OpenCode.",
    ]);
  });

  it("links to both plugin pages, the toolkit's skills and the install section", async () => {
    const { page } = await openHub(false);
    const hrefs = await page
      .locator("main a")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));

    for (const { name } of PLUGINS) {
      expect(hrefs).toContain(pluginPath(name));
    }
    expect(hrefs).toContain(pluginSkillsPath("review"));
    expect(hrefs).toContain(pluginSkillsPath("investigate"));
    expect(hrefs).toContain("/#install");
  });

  it("lists exactly the toolkit's review and investigate packages", async () => {
    const { page } = await openHub(false);
    const commands = await page.locator("main code").allTextContents();

    expect(commands).toEqual(
      expect.arrayContaining([
        "opencode plugin add @noppu-labs/opencode-review",
        "opencode plugin add @noppu-labs/opencode-investigate",
      ]),
    );
    expect(
      commands.filter((command) =>
        /opencode-(review|investigate)$/.test(command),
      ),
    ).toHaveLength(2);
  });

  it("loads each plugin's social image", async () => {
    const { page } = await openHub(false);
    const sources = await page
      .locator("main article img")
      .evaluateAll((images) =>
        images.map((image) => image.getAttribute("src")),
      );

    expect(sources).toHaveLength(PLUGINS.length);
    const responses = await Promise.all(
      sources.map((src) => fetch(new URL(src ?? "", inject("baseUrl")))),
    );
    expect(responses.map((response) => response.status)).toEqual(
      sources.map(() => 200),
    );
    expect(
      responses.map((response) => response.headers.get("content-type")),
    ).toEqual(sources.map(() => expect.stringMatching(/^image\//)));
  });

  it("hydrates with no console errors", async () => {
    const { page, errors } = await openHub(true);

    expect(await page.locator("astro-island[ssr]").count()).toBe(0);
    expect(errors).toEqual([]);
  });
});

describe("every page type", () => {
  const PHONE = { width: 390, height: 844 } as const;
  const PHONE_PATHS = [
    OPENCODE_PATH,
    ...PLUGINS.map(({ name }) => pluginPath(name)),
    ...PLUGIN_ORDER.map((name) => pluginPath(name)),
  ];
  const opened: OpenedPage[] = [];

  afterEach(async () => {
    await Promise.all(opened.splice(0).map((page) => page.close()));
  });

  it.each(PHONE_PATHS)(
    "has nothing past the right edge at 390px: %s",
    async (path) => {
      const phone = await openPage(path, PHONE);
      opened.push(phone);
      phone.page.setDefaultTimeout(5000);
      await settle(phone.page);

      expect(await pastTheRightEdge(phone.page)).toEqual([]);
      expect(phone.errors).toEqual([]);
    },
  );

  it.each([
    "/",
    "/skills/deep",
    OPENCODE_PATH,
    pluginPath(REVIEWER),
    pluginPath("review"),
  ])("links the OpenCode hub in the header of %s", async (path) => {
    const desktop = await openPage(path, { javaScript: false });
    opened.push(desktop);
    const link = desktop.page
      .locator("header nav")
      .getByRole("link", { name: "OpenCode", exact: true });

    expect(await link.getAttribute("href")).toBe(OPENCODE_PATH);
  });
});
