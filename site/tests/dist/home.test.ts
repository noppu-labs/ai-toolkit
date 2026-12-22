import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { catalogSkills } from "../../src/lib/catalog.ts";
import {
  FEATURED_PLUGINS,
  FEATURED_SKILLS,
  homeProps,
} from "../../src/lib/home.ts";
import { pluralize } from "../../src/lib/pluralize.ts";
import {
  PLUGINS_PATH,
  pluginPath,
  SECURITY_PATH,
  SKILLS_PATH,
  skillPath,
} from "../../src/lib/site.ts";
import { type OpenedPage, openPage } from "./browser.ts";
import { CATALOG, distSitePlugins } from "./site-model.ts";

const PLUGINS = distSitePlugins();
const SKILLS = catalogSkills(CATALOG.plugins);

let opened: OpenedPage;

beforeAll(async () => {
  opened = await openPage("/", { javaScript: false });
});

afterAll(async () => {
  await opened.close();
});

/** The file name an island loads its component from, without the build's hash. */
function componentName(url: string | null): string | undefined {
  return url?.split("/").at(-1)?.split(".")[0];
}

describe("the home page, before any script runs", () => {
  it("has one h1, the hero's", async () => {
    const headings = opened.page.locator("h1");

    expect(await headings.count()).toBe(1);
    expect(await headings.textContent()).toBe(
      "Open-source tooling for coding agents.",
    );
  });

  it("makes no provenance claim in the hero", async () => {
    const hero = await opened.page.locator("section:has(h1)").textContent();

    expect(hero).not.toMatch(/attest|provenance|OpenSSF|Sonar/i);
  });

  it("states the security strip as one standard, with no provenance or blanket claim", async () => {
    const strip = await opened.page
      .locator(`main a[href="${SECURITY_PATH}"]`)
      .last()
      .textContent();

    expect(strip).toContain(
      "Every project is held to one standard: reviewed, tested and scanned before it ships.",
    );
    expect(strip).not.toMatch(/attest|provenance|OpenSSF|Sonar|Scorecard/i);
  });

  it("counts the plugins and skills from the data", async () => {
    const hrefs = opened.page.locator("main");

    expect(
      await hrefs
        .getByRole("link", {
          name: `Browse ${pluralize(PLUGINS.length, "plugin")}`,
        })
        .getAttribute("href"),
    ).toBe(PLUGINS_PATH);
    expect(
      await hrefs
        .getByRole("link", {
          name: `Browse ${pluralize(SKILLS.length, "skill")}`,
        })
        .getAttribute("href"),
    ).toBe(SKILLS_PATH);
    expect(await opened.page.locator("h2").allTextContents()).toContain(
      `${pluralize(SKILLS.length, "skill")}, one catalogue.`,
    );
  });

  it("features plugins and skills that exist", () => {
    const props = homeProps(PLUGINS, SKILLS);

    expect(props.plugins.map((card) => card.name)).toEqual(FEATURED_PLUGINS);
    expect(props.skills.map((row) => row.name)).toEqual(FEATURED_SKILLS);
  });

  it("lays out the numbered sections, then the security strip", async () => {
    const eyebrows = (
      await opened.page.locator("main section p").allTextContents()
    ).filter((text) => /^0\d \/ /.test(text));

    expect(eyebrows).toEqual(["01 / Plugins", "02 / Skills", "03 / Platforms"]);
  });

  it("links the catalogues, the security page, the platform guide and every featured page", async () => {
    const hrefs = await opened.page
      .locator("main a")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));

    expect(hrefs).toEqual(
      expect.arrayContaining([
        PLUGINS_PATH,
        SKILLS_PATH,
        SECURITY_PATH,
        "/claude-code",
        "/opencode",
        "/orca",
        ...FEATURED_PLUGINS.map(pluginPath),
        ...FEATURED_SKILLS.map(skillPath),
      ]),
    );
  });

  it("keeps no in-page section targets: the sections moved to their own pages", async () => {
    const targets = await opened.page
      .locator("a")
      .evaluateAll((links) =>
        links
          .map((link) => link.getAttribute("href") ?? "")
          .filter((href) => /#(install|plugins|skills|security)$/.test(href)),
      );

    expect(targets).toEqual([]);
    expect(
      await opened.page
        .locator("#install, #plugins, #skills, #security")
        .count(),
    ).toBe(0);
  });

  it.each([
    ["/claude-code", "/platforms/claude-code.svg"],
    ["/opencode", "/platforms/opencode.svg"],
    ["/orca", "/platforms/orca.svg"],
  ])("shows the logo beside the title of the %s card", async (href, src) => {
    const logo = opened.page.locator(`main a[href="${href}"] img`);

    expect(await logo.getAttribute("src")).toBe(src);
    expect(await logo.getAttribute("alt")).toBe("");
    expect(
      await logo.evaluate((image: HTMLImageElement) => image.naturalWidth),
    ).toBeGreaterThan(0);
  });

  it("hydrates the header and footer only, leaving the page static", async () => {
    const islands = await opened.page
      .locator("astro-island")
      .evaluateAll((elements) =>
        elements.map((island) => island.getAttribute("component-url")),
      );

    expect(islands.map(componentName)).toEqual([
      "ConsentBanner",
      "HeaderIsland",
      "Footer",
    ]);
    expect(await opened.page.locator("astro-island h1").count()).toBe(0);
  });

  it("renders the whole frame inside #root, Base UI's isolation root", async () => {
    const root = opened.page.locator("#root");
    const frame = ['a[href="#main"]', "header", "main#main", "footer"];

    expect(
      await Promise.all(frame.map((part) => root.locator(part).count())),
    ).toEqual([1, 1, 1, 1]);
    expect(
      await opened.page.locator("body > :not(#root, script, style)").count(),
    ).toBe(0);
  });
});
