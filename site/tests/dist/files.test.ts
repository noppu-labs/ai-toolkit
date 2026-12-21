import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { catalogSkills } from "../../src/lib/catalog.ts";
import { platformsWithPages } from "../../src/lib/platforms.ts";
import { PLUGIN_ORDER } from "../../src/lib/plugins.ts";
import {
  PLUGINS_PATH,
  PRIVACY_PATH,
  pluginPath,
  SECURITY_PATH,
  SITE_URL,
  SKILLS_PATH,
  skillPath,
} from "../../src/lib/site.ts";
import { OPENCODE_PATH } from "../../src/lib/synced.ts";
import { CATALOG, REPO_ROOT, SYNCED_PLUGINS } from "./site-model.ts";

const DIST = new URL("../../dist/", import.meta.url);
const SKILL_NAMES: string[] = catalogSkills(CATALOG.plugins).map(
  (skill) => skill.name,
);
const SYNCED_PLUGIN_NAMES: string[] = SYNCED_PLUGINS.map(
  (plugin) => plugin.name,
);
/** The synced plugins that had a page at `/opencode/<name>` before every plugin moved to `/plugins/<name>`. */
const LEGACY_OPENCODE_PLUGINS: string[] = [
  "opencode-permission-reviewer",
  "opencode-cache-manager",
];

function built(file: string): string {
  return readFileSync(new URL(file, DIST), "utf8");
}

/** The URLs a sitemap lists. */
function locs(xml: string): string[] {
  return [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map(([, loc]) => loc ?? "");
}

describe("the built site's files", () => {
  it("has a directory page for every skill", () => {
    expect(SKILL_NAMES.length).toBeGreaterThan(0);
    expect(
      SKILL_NAMES.filter(
        (name) => !existsSync(new URL(`skills/${name}/index.html`, DIST)),
      ),
    ).toEqual([]);
  });

  it("lists the home page, the privacy page, the plugin catalogue, the skills catalogue, the security page, the platform pages (/claude-code, /opencode, /orca), every in-repo and synced plugin's page and every skill's page in the sitemap, none past the root with a trailing slash and none under /opencode/", () => {
    const urls = locs(built("sitemap-0.xml"));

    expect(SYNCED_PLUGIN_NAMES.length).toBeGreaterThan(0);
    expect(urls.toSorted()).toEqual(
      [
        `${SITE_URL}/`,
        `${SITE_URL}${PRIVACY_PATH}`,
        `${SITE_URL}${PLUGINS_PATH}`,
        `${SITE_URL}${SKILLS_PATH}`,
        `${SITE_URL}${SECURITY_PATH}`,
        ...platformsWithPages().map(({ pagePath }) => `${SITE_URL}${pagePath}`),
        ...PLUGIN_ORDER.map((name) => `${SITE_URL}${pluginPath(name)}`),
        ...SKILL_NAMES.map((name) => `${SITE_URL}${skillPath(name)}`),
        ...SYNCED_PLUGIN_NAMES.map((name) => `${SITE_URL}${pluginPath(name)}`),
      ].toSorted(),
    );
    expect(
      urls.filter((url) => url !== `${SITE_URL}/` && url.endsWith("/")),
    ).toEqual([]);
    expect(
      urls.filter((url) => url.startsWith(`${SITE_URL}${OPENCODE_PATH}/`)),
    ).toEqual([]);
  });

  it("dates each skill and in-repo plugin page in the sitemap, and no synced plugin page, unless the clone is shallow", () => {
    const shallow =
      execFileSync("git", ["rev-parse", "--is-shallow-repository"], {
        cwd: REPO_ROOT,
        encoding: "utf8",
      }).trim() === "true";
    const entries = [
      ...built("sitemap-0.xml").matchAll(/<url>([\s\S]*?)<\/url>/g),
    ].map(([, body = ""]) => ({
      loc: /<loc>([^<]*)<\/loc>/.exec(body)?.[1] ?? "",
      lastmod: /<lastmod>([^<]*)<\/lastmod>/.exec(body)?.[1],
    }));
    const isDated = (loc: string): boolean =>
      loc.startsWith(`${SITE_URL}/skills/`) ||
      PLUGIN_ORDER.some((name) => loc === `${SITE_URL}${pluginPath(name)}`);
    const dated = entries.filter(({ loc }) => isDated(loc));

    expect(dated).toHaveLength(SKILL_NAMES.length + PLUGIN_ORDER.length);
    expect(
      dated.filter(({ lastmod }) => (lastmod === undefined) !== shallow),
    ).toEqual([]);
    expect(
      entries.filter(
        ({ loc, lastmod }) => !isDated(loc) && lastmod !== undefined,
      ),
    ).toEqual([]);
  });

  it("points the sitemap index at the sitemap", () => {
    expect(locs(built("sitemap-index.xml"))).toEqual([
      `${SITE_URL}/sitemap-0.xml`,
    ]);
  });

  it("redirects the old sitemap URL to the index, then each legacy OpenCode plugin URL, with and without a trailing slash, to its /plugins page", () => {
    expect(built("_redirects").trim().split("\n")).toEqual([
      "/sitemap.xml /sitemap-index.xml 301",
      ...LEGACY_OPENCODE_PLUGINS.flatMap((name) => [
        `/opencode/${name} ${pluginPath(name)} 301`,
        `/opencode/${name}/ ${pluginPath(name)} 301`,
      ]),
    ]);
  });

  it("lists orca-phpantom's page in the sitemap without a date, and gives it no legacy OpenCode redirect", () => {
    const url = `${SITE_URL}${pluginPath("orca-phpantom")}`;
    const entry = new RegExp(
      `<url>\\s*<loc>${url}</loc>([\\s\\S]*?)</url>`,
    ).exec(built("sitemap-0.xml"));

    expect(entry).not.toBeNull();
    expect(entry?.[1]).not.toContain("<lastmod>");
    expect(built("_redirects")).not.toContain("/opencode/orca-phpantom");
  });

  it("has the 404 page, which Cloudflare serves for unknown paths", () => {
    expect(existsSync(new URL("404.html", DIST))).toBe(true);
  });

  it("names the sitemap index in robots.txt", () => {
    expect(built("robots.txt")).toContain(
      `Sitemap: ${SITE_URL}/sitemap-index.xml`,
    );
  });
});
