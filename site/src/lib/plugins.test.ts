import { describe, expect, it } from "vitest";
import { FIXTURE_CATALOG } from "@/test/fixture-catalog";
import {
  componentIds,
  isLanguageAgnostic,
  PLUGIN_ORDER,
  pluginChipLabels,
  pluginColorClass,
  pluginColorVar,
  pluginPressedColorClass,
  sortPlugins,
  sortSkills,
} from "./plugins.ts";

const named = (...names: string[]): { name: string }[] =>
  names.map((name) => ({ name }));

describe("sortPlugins", () => {
  it("puts the known plugins in the site order", () => {
    const sorted = sortPlugins(
      named("inertia-react", "laravel", "investigate", "review"),
    );
    expect(sorted.map((p) => p.name)).toEqual([...PLUGIN_ORDER]);
  });

  it("keeps unknown plugins after the known ones, in input order", () => {
    const sorted = sortPlugins(
      named("zeta", "laravel", "alpha", "review", "mid"),
    );
    expect(sorted.map((p) => p.name)).toEqual([
      "review",
      "laravel",
      "zeta",
      "alpha",
      "mid",
    ]);
  });

  it("does not mutate its input", () => {
    const input = named("laravel", "review");
    sortPlugins(input);
    expect(input.map((p) => p.name)).toEqual(["laravel", "review"]);
  });
});

describe("sortSkills", () => {
  it("leads review with the orchestrator, then the skills it runs", () => {
    const sorted = sortSkills(
      "review",
      named(
        "comment-audit",
        "pr-comments",
        "pr-review",
        "type-safety-review",
        "writing-comments",
      ),
    );
    expect(sorted.map((s) => s.name)).toEqual([
      "pr-review",
      "comment-audit",
      "type-safety-review",
      "pr-comments",
      "writing-comments",
    ]);
  });

  it("sorts other plugins' skills, and review's unknown ones, by name", () => {
    expect(
      sortSkills("laravel", named("laravel-enums", "laravel-dtos")).map(
        (s) => s.name,
      ),
    ).toEqual(["laravel-dtos", "laravel-enums"]);
    expect(
      sortSkills("review", named("zz-new", "pr-review", "aa-new")).map(
        (s) => s.name,
      ),
    ).toEqual(["pr-review", "aa-new", "zz-new"]);
  });
});

describe("plugin colours", () => {
  it("names each plugin's accent as a CSS value, main for unknown ones", () => {
    const resolve = (value: string): string => {
      const element = document.createElement("div");
      element.style.backgroundColor = value;
      document.body.append(element);
      const color = getComputedStyle(element).backgroundColor;
      element.remove();
      return color;
    };

    expect(resolve(pluginColorVar("investigate"))).toBe(
      resolve("var(--color-plugin-investigate)"),
    );
    expect(resolve(pluginColorVar("investigate"))).not.toBe(
      resolve("var(--color-main)"),
    );
    expect(resolve(pluginColorVar("unknown"))).toBe(
      resolve("var(--color-main)"),
    );
  });

  it("maps each known plugin to its accent and unknown ones to main", () => {
    expect(pluginColorClass("review")).toBe("bg-plugin-review");
    expect(pluginColorClass("investigate")).toBe("bg-plugin-investigate");
    expect(pluginColorClass("laravel")).toBe("bg-plugin-laravel");
    expect(pluginColorClass("inertia-react")).toBe("bg-plugin-inertia-react");
    expect(pluginColorClass("opencode-permission-reviewer")).toBe(
      "bg-plugin-opencode-permission-reviewer",
    );
    expect(pluginColorClass("opencode-cache-manager")).toBe(
      "bg-plugin-opencode-cache-manager",
    );
    expect(pluginColorClass("unknown")).toBe("bg-main");
  });

  it("maps pressed toggles to the same accent", () => {
    expect(pluginPressedColorClass("laravel")).toContain(
      "data-pressed:bg-plugin-laravel",
    );
    expect(pluginPressedColorClass("opencode-cache-manager")).toBe(
      "aria-pressed:bg-plugin-opencode-cache-manager data-pressed:bg-plugin-opencode-cache-manager",
    );
    expect(pluginPressedColorClass("unknown")).toContain(
      "data-pressed:bg-main",
    );
  });
});

describe("isLanguageAgnostic", () => {
  it("is true only for review and investigate", () => {
    expect(isLanguageAgnostic("review")).toBe(true);
    expect(isLanguageAgnostic("investigate")).toBe(true);
    expect(isLanguageAgnostic("laravel")).toBe(false);
    expect(isLanguageAgnostic("inertia-react")).toBe(false);
  });
});

describe("pluginChipLabels", () => {
  it("counts skills, agents and rules", () => {
    const laravel = FIXTURE_CATALOG.plugins.find(
      (plugin) => plugin.name === "laravel",
    );
    if (laravel === undefined) {
      throw new Error("the fixture has no laravel plugin");
    }

    expect(pluginChipLabels(laravel)).toEqual([
      "2 skills",
      "1 agent",
      "4 rules",
    ]);
  });

  it("counts agents and rules from inside, not workflows, hooks or commands", () => {
    const laravel = FIXTURE_CATALOG.plugins[0];
    if (laravel === undefined) {
      throw new Error("the fixture has no plugin");
    }

    expect(laravel.inside.workflows).toHaveLength(1);
    expect(laravel.inside.hooks).toHaveLength(1);
    expect(pluginChipLabels(laravel)).toEqual([
      "2 skills",
      "1 agent",
      "4 rules",
    ]);
  });

  it("drops empty counts and marks a language-agnostic plugin", () => {
    const skill = FIXTURE_CATALOG.plugins[0]?.skills[0];
    if (skill === undefined) {
      throw new Error("the fixture has no skill");
    }

    expect(
      pluginChipLabels({
        name: "review",
        description: "",
        version: "1.0.0",
        inside: {
          workflows: [],
          hooks: [],
          agents: [],
          commands: [],
          rules: [],
        },
        skills: [skill],
      }),
    ).toEqual(["1 skill", "any language"]);
  });
});

describe("componentIds", () => {
  it("names every component with its kind prefix", () => {
    const laravel = FIXTURE_CATALOG.plugins[0];
    if (laravel === undefined) {
      throw new Error("the fixture has no plugin");
    }

    expect(componentIds(laravel)).toEqual(
      new Set([
        "skill:laravel-dtos",
        "skill:laravel-enums",
        "workflow:pr-review-stages",
        "hook:PreToolUse",
        "agent:agent-0",
        "command:install",
        "rule:rule-0",
        "rule:rule-1",
        "rule:rule-2",
        "rule:rule-3",
      ]),
    );
  });
});
