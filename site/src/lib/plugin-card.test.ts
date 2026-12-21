import { describe, expect, it } from "vitest";
import { FIXTURE_SITE_PLUGINS } from "@/test/site-plugins";
import { pluginCardProps } from "./plugin-card.ts";
import type { SitePlugin } from "./site-plugins.ts";

function named(source: "in-repo" | "synced"): SitePlugin {
  const plugin = FIXTURE_SITE_PLUGINS.find((p) => p.source === source);
  if (plugin === undefined) {
    throw new Error(`no ${source} fixture plugin`);
  }

  return plugin;
}

describe("pluginCardProps", () => {
  it("maps an in-repo plugin, with its chips (workflow count included) inside", () => {
    const plugin = named("in-repo");
    const card = pluginCardProps(plugin);

    expect(card).toEqual({
      name: plugin.name,
      href: plugin.path,
      version: plugin.version,
      summary: plugin.summary,
      accentClass: plugin.accentClass,
      platforms: plugin.platforms,
      inside: plugin.chips,
    });
    expect(card.inside).toContain("1 workflow");
  });

  it("maps a synced plugin, with its manifest chips inside", () => {
    const plugin = named("synced");

    expect(pluginCardProps(plugin).inside).toEqual(plugin.chips);
    expect(plugin.chips.length).toBeGreaterThan(0);
  });
});
