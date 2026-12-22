import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  EMPTY_INSIDE,
  FIXTURE_CATALOG,
  FIXTURE_REVIEW_PLUGIN,
} from "@/test/fixture-catalog";
import {
  FIXTURE_IN_REPO_PAGES,
  FIXTURE_SITE_PLUGINS,
} from "@/test/site-plugins";
import {
  CACHE_MANAGER_PLUGIN,
  RELEASE_ONLY_PLUGIN,
  REVIEWER_PLUGIN,
} from "@/test/synced-plugins";
import { PLATFORM_IDS, type PlatformId } from "./platforms.ts";
import { inRepoVerifyCommand } from "./security.ts";
import {
  entryChips,
  insideLabels,
  platformsOf,
  resolveSitePlugins,
} from "./site-plugins.ts";

describe("platformsOf", () => {
  it("lists a platform once", () => {
    expect(
      platformsOf([{ platform: "opencode" }, { platform: "opencode" }]),
    ).toEqual(["opencode"]);
  });

  it("has no duplicates, covers every host and keeps first-seen order", () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom<PlatformId>(...PLATFORM_IDS)),
        (platforms) => {
          const result = platformsOf(
            platforms.map((platform) => ({ platform })),
          );

          expect(new Set(result).size).toBe(result.length);
          expect(platforms.every((p) => result.includes(p))).toBe(true);
          expect(result).toEqual(
            platforms.filter((p, i) => platforms.indexOf(p) === i),
          );
        },
      ),
    );
  });
});

describe("insideLabels", () => {
  it("counts every kind the plugin ships, in the page's order", () => {
    const [review] = FIXTURE_IN_REPO_PAGES;
    if (review === undefined) {
      throw new Error("the fixture has no pages");
    }

    expect(insideLabels(review.plugin)).toEqual([
      "2 skills",
      "1 workflow",
      "1 hook",
    ]);
  });

  it("counts agents, commands and rules too", () => {
    const laravel = FIXTURE_CATALOG.plugins[0];
    if (laravel === undefined) {
      throw new Error("the fixture has no plugin");
    }

    expect(insideLabels(laravel)).toEqual([
      "2 skills",
      "1 workflow",
      "1 hook",
      "1 agent",
      "1 command",
      "4 rules",
    ]);
  });

  it("is empty when nothing ships", () => {
    expect(
      insideLabels({
        ...FIXTURE_REVIEW_PLUGIN,
        skills: [],
        inside: EMPTY_INSIDE,
      }),
    ).toEqual([]);
  });
});

describe("entryChips", () => {
  it("marks a language-agnostic plugin", () => {
    expect(entryChips(FIXTURE_REVIEW_PLUGIN)).toEqual([
      "1 skill",
      "any language",
    ]);
  });
});

describe("resolveSitePlugins", () => {
  it("lists in-repo plugins first, then synced ones in input order", () => {
    expect(FIXTURE_SITE_PLUGINS.map((plugin) => plugin.name)).toEqual([
      "review",
      "investigate",
      "laravel",
      "inertia-react",
      REVIEWER_PLUGIN.name,
      CACHE_MANAGER_PLUGIN.name,
    ]);
    expect(FIXTURE_SITE_PLUGINS.map((plugin) => plugin.source)).toEqual([
      "in-repo",
      "in-repo",
      "in-repo",
      "in-repo",
      "synced",
      "synced",
    ]);
  });

  it("sorts in-repo plugins into the site's order", () => {
    const reversed = [...FIXTURE_IN_REPO_PAGES].reverse();

    expect(
      resolveSitePlugins(reversed, []).map((plugin) => plugin.name),
    ).toEqual(["review", "investigate", "laravel", "inertia-react"]);
  });

  it("resolves an in-repo plugin's fields and security", () => {
    const review = FIXTURE_SITE_PLUGINS[0];

    expect(review).toMatchObject({
      source: "in-repo",
      license: "MIT",
      repo: "noppu-labs/ai-toolkit",
      path: "/plugins/review",
      packageName: "@noppu-labs/opencode-review",
      inside: ["2 skills", "1 workflow", "1 hook"],
      chips: ["2 skills", "1 workflow", "1 hook", "any language"],
    });
    expect(review?.platforms.slice(0, 2)).toEqual([
      "claude-code",
      "skills-cli",
    ]);
    expect(review?.security.declared).toBe(true);
    expect(review?.security.bestPractices?.id).toBe(13473);
    expect(review?.security.verify?.commands).toEqual([
      inRepoVerifyCommand("review", review?.version ?? ""),
    ]);
  });

  it("has no package name for an in-repo plugin without an OpenCode build", () => {
    const laravel = FIXTURE_SITE_PLUGINS.find((p) => p.name === "laravel");

    expect(laravel).not.toHaveProperty("packageName");
    expect(laravel?.platforms).toEqual(["claude-code", "skills-cli"]);
  });

  it("resolves a synced plugin with one platform tag for two hosts", () => {
    const reviewer = FIXTURE_SITE_PLUGINS.find(
      (plugin) => plugin.name === REVIEWER_PLUGIN.name,
    );

    expect(reviewer).toMatchObject({
      source: "synced",
      platforms: ["opencode"],
      inside: [],
      path: `/plugins/${REVIEWER_PLUGIN.name}`,
      packageName: REVIEWER_PLUGIN.package,
      sourceUrl: `https://github.com/${REVIEWER_PLUGIN.repo}`,
    });
    expect(reviewer?.hosts).toHaveLength(2);
    expect(reviewer?.security.declared).toBe(false);
  });

  it("throws when a synced plugin shares a name with an in-repo one", () => {
    expect(() =>
      resolveSitePlugins(FIXTURE_IN_REPO_PAGES, [
        { ...REVIEWER_PLUGIN, name: "review" },
      ]),
    ).toThrow(
      `plugin review is both in this repo and synced from ${REVIEWER_PLUGIN.repo}`,
    );
  });

  it("uses a copy file's chips instead of the counts", () => {
    const [first, ...rest] = FIXTURE_IN_REPO_PAGES;
    if (first === undefined) {
      throw new Error("the fixture has no pages");
    }
    const withChips = {
      ...first,
      copy: { ...first.copy, chips: ["only this"] },
    };

    expect(resolveSitePlugins([withChips, ...rest], [])[0]?.chips).toEqual([
      "only this",
    ]);
  });

  it("leaves packageName unset for a synced plugin with no npm package", () => {
    const [orca] = resolveSitePlugins([], [RELEASE_ONLY_PLUGIN]);

    expect(orca).not.toHaveProperty("packageName");
    expect(orca?.platforms).toEqual(["orca"]);
    expect(orca?.version).toBe("0.8.1");
  });

  it("carries a synced plugin's install note, and omits it when there is none", () => {
    const noted = resolveSitePlugins([], [CACHE_MANAGER_PLUGIN])[0];
    const { note: _note, ...install } = CACHE_MANAGER_PLUGIN.page.install;
    const bare = resolveSitePlugins(
      [],
      [
        {
          ...CACHE_MANAGER_PLUGIN,
          page: { ...CACHE_MANAGER_PLUGIN.page, install },
        },
      ],
    )[0];

    expect(CACHE_MANAGER_PLUGIN.page.install.note).toBeDefined();
    expect(noted?.installNote).toBe(CACHE_MANAGER_PLUGIN.page.install.note);
    expect(bare).not.toHaveProperty("installNote");
  });

  it("takes an in-repo plugin's on-your-machine list from its copy", () => {
    const review = FIXTURE_SITE_PLUGINS[0];

    expect(review?.security.onYourMachine).toEqual(
      FIXTURE_IN_REPO_PAGES[0]?.copy.security.onYourMachine,
    );
    expect(review?.security.onYourMachine.length).toBeGreaterThan(0);
  });
});
