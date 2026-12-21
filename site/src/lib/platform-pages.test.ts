import { describe, expect, it } from "vitest";
import { FIXTURE_SITE_PLUGINS } from "../test/site-plugins.ts";
import type { PlatformPageCopy } from "./platform-page.ts";
import {
  alsoOn,
  builtFor,
  platformCommand,
  skillsOn,
  titleParts,
  visibleBlocks,
} from "./platform-pages.ts";

function names(plugins: readonly { name: string }[]): string[] {
  return plugins.map((plugin) => plugin.name);
}

function find(name: string): (typeof FIXTURE_SITE_PLUGINS)[number] {
  const plugin = FIXTURE_SITE_PLUGINS.find((p) => p.name === name);
  if (plugin === undefined) {
    throw new Error(`no fixture plugin ${name}`);
  }

  return plugin;
}

describe("builtFor", () => {
  it("gives the plugins that are only on the platform", () => {
    expect(names(builtFor(FIXTURE_SITE_PLUGINS, "opencode")).sort()).toEqual([
      "opencode-cache-manager",
      "opencode-permission-reviewer",
    ]);
  });

  it("is empty for a platform no plugin is only on", () => {
    expect(builtFor(FIXTURE_SITE_PLUGINS, "orca")).toEqual([]);
  });
});

describe("alsoOn", () => {
  it("gives the plugins on the platform and elsewhere", () => {
    expect(names(alsoOn(FIXTURE_SITE_PLUGINS, "opencode")).sort()).toEqual([
      "investigate",
      "review",
    ]);
  });
});

describe("skillsOn", () => {
  it("lists the skills of the in-repo plugins that have an OpenCode host", () => {
    expect(
      skillsOn(FIXTURE_SITE_PLUGINS, "opencode")
        .map((s) => s.name)
        .sort(),
    ).toEqual(["brief", "comment-audit", "deep", "pr-review"]);
  });

  it("is empty when no plugin has a host for the platform", () => {
    expect(skillsOn(FIXTURE_SITE_PLUGINS, "orca")).toEqual([]);
  });
});

describe("platformCommand", () => {
  it("is the first command of the first host for the platform", () => {
    expect(platformCommand(find("review"), "opencode")).toBe(
      "opencode plugin add @noppu-labs/opencode-review",
    );
  });

  it("throws when the plugin has no host for the platform", () => {
    expect(() => platformCommand(find("laravel"), "opencode")).toThrow(
      /laravel/,
    );
  });
});

describe("titleParts", () => {
  it("splits the title around the platform label", () => {
    expect(titleParts("Plugins for OpenCode.", "OpenCode")).toEqual({
      before: "Plugins for ",
      after: ".",
    });
  });

  it("splits at the first match", () => {
    expect(titleParts("OpenCode, for OpenCode", "OpenCode")).toEqual({
      before: "",
      after: ", for OpenCode",
    });
  });

  it("throws when the title lacks the label", () => {
    expect(() => titleParts("Plugins", "OpenCode")).toThrow(/OpenCode/);
  });
});

describe("visibleBlocks", () => {
  const BLOCKS: PlatformPageCopy["blocks"] = [
    { kind: "built-for", heading: "One." },
    { kind: "also-on", heading: "Two.", lede: "A lede for two." },
    { kind: "skills", heading: "Three." },
  ];

  it("numbers each block and names it after the platform", () => {
    expect(
      visibleBlocks(BLOCKS, "OpenCode", {
        "built-for": 2,
        "also-on": 2,
        skills: 9,
      }),
    ).toEqual([
      {
        kind: "built-for",
        heading: "One.",
        eyebrow: "01 — Built for OpenCode",
      },
      {
        kind: "also-on",
        heading: "Two.",
        lede: "A lede for two.",
        eyebrow: "02 — Also on OpenCode",
      },
      {
        kind: "skills",
        heading: "Three.",
        eyebrow: "03 — Skills you can load",
      },
    ]);
  });

  it("leaves out a block with no entries and numbers the rest from 01", () => {
    expect(
      visibleBlocks(BLOCKS, "OpenCode", {
        "built-for": 0,
        "also-on": 2,
        skills: 0,
      }).map((block) => block.eyebrow),
    ).toEqual(["01 — Also on OpenCode"]);
  });
});
