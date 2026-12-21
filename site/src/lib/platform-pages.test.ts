import { describe, expect, it } from "vitest";
import { FIXTURE_SITE_PLUGINS } from "../test/site-plugins.ts";
import {
  alsoOn,
  builtFor,
  platformCommand,
  skillsOn,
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
