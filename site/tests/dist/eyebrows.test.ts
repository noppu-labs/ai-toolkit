import { describe, expect, it } from "vitest";
import { platformsWithPages } from "../../src/lib/platforms.ts";
import { pluginPath, SECURITY_PATH } from "../../src/lib/site.ts";
import { openPage, trackPages } from "./browser.ts";
import { distSitePlugins } from "./site-model.ts";

// Only the eyebrow elements are read: skill and rule text elsewhere on the site
// may rightly contain a two-digit number followed by a dash.
const PAGES: string[] = [
  "/",
  SECURITY_PATH,
  ...distSitePlugins().map((plugin) => pluginPath(plugin.name)),
  ...platformsWithPages().map(({ pagePath }) => pagePath),
];

const { track } = trackPages();

describe.each(PAGES)("the section eyebrows of %s", (path) => {
  it("number with a slash, never a dash", async () => {
    const { page } = track(await openPage(path, { javaScript: false }));
    const eyebrows = await page.locator("[data-eyebrow]").allTextContents();
    const numbered = eyebrows.filter((text) => /^\d/.test(text));

    expect(numbered).not.toEqual([]);
    expect(eyebrows.filter((text) => /\d{2} [—–] /.test(text))).toEqual([]);
    expect(numbered.filter((text) => !/^\d{2} \/ /.test(text))).toEqual([]);
  });
});
