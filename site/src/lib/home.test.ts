import { describe, expect, it } from "vitest";
import {
  FIXTURE_IN_REPO_PAGES,
  FIXTURE_SITE_PLUGINS,
} from "../test/site-plugins.ts";
import { type CatalogSkill, catalogSkills } from "./catalog.ts";
import {
  FEATURED_PLUGINS,
  FEATURED_SKILLS,
  type HomeFeatured,
  homeProps,
  platformCards,
} from "./home.ts";
import type { SitePlugin } from "./site-plugins.ts";

const SKILLS: CatalogSkill[] = catalogSkills(
  FIXTURE_IN_REPO_PAGES.map((page) => page.plugin),
);
function summaryOf(name: string): string {
  return SKILLS.find((skill) => skill.name === name)?.summary ?? "";
}

const FEATURED: HomeFeatured = {
  plugins: ["investigate", "opencode-cache-manager"],
  skills: ["deep", "shadcn"],
};

describe("FEATURED_PLUGINS and FEATURED_SKILLS", () => {
  it("name the plugins and skills the home page shows, in order", () => {
    expect(FEATURED_PLUGINS).toEqual([
      "review",
      "investigate",
      "opencode-permission-reviewer",
      "opencode-cache-manager",
    ]);
    expect(FEATURED_SKILLS).toEqual([
      "pr-review",
      "deep",
      "laravel-dtos",
      "shadcn",
    ]);
  });
});

describe("homeProps", () => {
  it("takes the counts from the plugins and skills it is given", () => {
    const props = homeProps(FIXTURE_SITE_PLUGINS, SKILLS, FEATURED);

    expect(props.pluginCount).toBe(FIXTURE_SITE_PLUGINS.length);
    expect(props.skillCount).toBe(SKILLS.length);
    expect(props.hero.pluginCount).toBe(FIXTURE_SITE_PLUGINS.length);
    expect(props.hero.skillCount).toBe(SKILLS.length);
  });

  it("counts and names the platforms some plugin installs on", () => {
    const { hero } = homeProps(FIXTURE_SITE_PLUGINS, SKILLS, FEATURED);

    expect(hero.platformCount).toBe(3);
    expect(hero.platformTags).toEqual([
      "Claude Code",
      "Other agents (skills CLI)",
      "OpenCode",
    ]);
    expect(hero.lede).toContain(
      "Claude Code, OpenCode and any agent that reads skills:",
    );
  });

  it("names Orca in the platforms once a plugin installs on Orca, with PHP editing in the topics as always", () => {
    const [first, ...rest] = FIXTURE_SITE_PLUGINS;
    if (first === undefined) {
      throw new Error("no fixture plugins");
    }
    const orca: SitePlugin = {
      ...first,
      name: "orca-phpantom",
      platforms: ["orca"],
    };
    const { hero } = homeProps([...rest, first, orca], SKILLS, FEATURED);

    expect(hero.platformTags).toContain("Orca");
    expect(hero.lede).toMatch(/Claude Code, OpenCode, Orca and /);
    expect(hero.lede).toContain("PHP editing");
  });

  it("shows the featured plugins as cards, in the given order, with the catalogue's card props", () => {
    const { plugins } = homeProps(FIXTURE_SITE_PLUGINS, SKILLS, FEATURED);

    expect(plugins.map((card) => card.name)).toEqual([
      "investigate",
      "opencode-cache-manager",
    ]);
    expect(plugins[0]?.href).toBe("/plugins/investigate");
    expect(plugins[0]?.command).toBeUndefined();
  });

  it("lists the featured skills with their summary, page and plugin", () => {
    const { skills } = homeProps(FIXTURE_SITE_PLUGINS, SKILLS, FEATURED);

    expect(skills).toEqual([
      {
        name: "deep",
        summary: summaryOf("deep"),
        href: "/skills/deep",
        plugin: "investigate",
      },
      {
        name: "shadcn",
        summary: summaryOf("shadcn"),
        href: "/skills/shadcn",
        plugin: "inertia-react",
      },
    ]);
  });

  it("throws naming a featured plugin that does not exist", () => {
    expect(() =>
      homeProps(FIXTURE_SITE_PLUGINS, SKILLS, {
        ...FEATURED,
        plugins: ["nope"],
      }),
    ).toThrow('the plugin "nope"');
  });

  it("throws naming a featured skill that does not exist", () => {
    expect(() =>
      homeProps(FIXTURE_SITE_PLUGINS, SKILLS, {
        ...FEATURED,
        skills: ["nope"],
      }),
    ).toThrow('the skill "nope"');
  });

  it("features the constants when no names are given", () => {
    const props = homeProps(FIXTURE_SITE_PLUGINS, SKILLS);

    expect(props.plugins.map((card) => card.name)).toEqual(FEATURED_PLUGINS);
    expect(props.skills.map((row) => row.name)).toEqual(FEATURED_SKILLS);
  });
});

describe("platformCards", () => {
  it("makes one card per platform with a page, with its line, page and logo", () => {
    expect(
      platformCards({
        "claude-code": "A.",
        opencode: "B.",
        orca: "C.",
      }),
    ).toEqual([
      {
        id: "claude-code",
        label: "Claude Code",
        href: "/claude-code",
        line: "A.",
        logo: "/platforms/claude-code.svg",
      },
      {
        id: "opencode",
        label: "OpenCode",
        href: "/opencode",
        line: "B.",
        logo: "/platforms/opencode.svg",
      },
      {
        id: "orca",
        label: "Orca",
        href: "/orca",
        line: "C.",
        logo: "/platforms/orca.svg",
      },
    ]);
  });

  it("throws for a platform with a page and no line", () => {
    expect(() => platformCards({})).toThrow('the platform "claude-code"');
    expect(() => platformCards({ "claude-code": "A.", orca: "C." })).toThrow(
      'the platform "opencode"',
    );
  });
});
