import { describe, expect, it } from "vitest";
import { FIXTURE_CATALOG } from "@/test/fixture-catalog";
import { joinPluginPages, morePluginRows } from "./plugin-pages.ts";
import { sortPlugins } from "./plugins.ts";

describe("joinPluginPages", () => {
  const entries = FIXTURE_CATALOG.plugins.map((plugin) => ({
    id: plugin.name,
    data: plugin.name,
  }));

  it("pairs each plugin with its copy, in the site's plugin order", () => {
    const pages = joinPluginPages(
      FIXTURE_CATALOG.plugins,
      [...entries].reverse(),
    );

    expect(pages.map((page) => page.plugin.name)).toEqual(
      sortPlugins(FIXTURE_CATALOG.plugins).map((plugin) => plugin.name),
    );
    expect(pages.every((page) => page.copy === page.plugin.name)).toBe(true);
  });

  it("throws, naming the plugin, when a plugin has no copy", () => {
    expect(() =>
      joinPluginPages(FIXTURE_CATALOG.plugins, entries.slice(1)),
    ).toThrow(`plugins collection and the catalog disagree: ${entries[0]?.id}`);
  });

  it("throws, naming the copy, when copy has no plugin", () => {
    expect(() =>
      joinPluginPages(FIXTURE_CATALOG.plugins, [
        ...entries,
        { id: "ghost", data: "ghost" },
      ]),
    ).toThrow("plugins collection and the catalog disagree: ghost");
  });
});

describe("joinPluginPages, notes on what is inside", () => {
  const laravel = FIXTURE_CATALOG.plugins.find((p) => p.name === "laravel");
  const others = FIXTURE_CATALOG.plugins.filter((p) => p.name !== "laravel");

  function join(insideNotes: Record<string, string>): unknown {
    return joinPluginPages(FIXTURE_CATALOG.plugins, [
      { id: "laravel", data: { insideNotes } },
      ...others.map((p) => ({ id: p.name, data: {} })),
    ]);
  }

  it("accepts a note for each kind of component the plugin ships", () => {
    expect(() =>
      join({
        "skill:laravel-dtos": "a note about the skill",
        "workflow:pr-review-stages": "a note about the workflow",
        "hook:PreToolUse": "a note about the hook",
        "agent:agent-0": "a note about the agent",
        "command:install": "a note about the command",
        "rule:rule-3": "a note about the rule",
      }),
    ).not.toThrow();
    expect(laravel).toBeDefined();
  });

  it("throws, naming the plugin and the key, for a component it does not ship", () => {
    expect(() =>
      join({ "workflow:pr-reveiw-stages": "a typo in the key" }),
    ).toThrow(
      "laravel: insideNotes has workflow:pr-reveiw-stages, which the plugin does not ship",
    );
  });
});

describe("morePluginRows", () => {
  it("lists every other plugin, linking to its page", () => {
    const rows = morePluginRows(FIXTURE_CATALOG.plugins, "laravel");

    expect(rows.map((row) => row.name)).not.toContain("laravel");
    expect(rows).toHaveLength(FIXTURE_CATALOG.plugins.length - 1);
    expect(rows.every((row) => row.href === `/plugins/${row.name}`)).toBe(true);
  });
});
