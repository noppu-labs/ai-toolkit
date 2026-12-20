import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildCatalog } from "./build-catalog.ts";

let root = "";

function makeRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), "catalog-test-"));
  mkdirSync(join(dir, ".claude-plugin"), { recursive: true });
  writeFileSync(
    join(dir, ".claude-plugin", "marketplace.json"),
    JSON.stringify({
      name: "ai-toolkit",
      description: "Test marketplace",
      plugins: [{ name: "demo", source: "./demo", description: "Demo plugin" }],
    }),
  );
  mkdirSync(join(dir, "demo", ".claude-plugin"), { recursive: true });
  writeFileSync(
    join(dir, "demo", ".claude-plugin", "plugin.json"),
    JSON.stringify({ name: "demo", version: "1.2.3" }),
  );
  mkdirSync(join(dir, "demo", "skills", "alpha"), { recursive: true });
  writeFileSync(
    join(dir, "demo", "skills", "alpha", "SKILL.md"),
    "---\nname: alpha\ndescription: First skill\n---\n\n# Alpha\n",
  );
  mkdirSync(join(dir, "demo", "agents"), { recursive: true });
  writeFileSync(
    join(dir, "demo", "agents", "helper.md"),
    "---\nname: helper\ndescription: An agent. More.\n---\n",
  );
  return dir;
}

afterEach(() => {
  if (root !== "") {
    rmSync(root, { recursive: true, force: true });
    root = "";
  }
});

describe("buildCatalog", () => {
  it("builds the catalog from manifests and SKILL.md frontmatter", () => {
    root = makeRepo();
    const catalog = buildCatalog(root);

    expect(catalog.marketplaceName).toBe("ai-toolkit");
    expect(catalog.marketplaceDescription).toBe("Test marketplace");
    expect(catalog.plugins).toHaveLength(1);

    const plugin = catalog.plugins[0];
    expect(plugin).toMatchObject({
      name: "demo",
      description: "Demo plugin",
      version: "1.2.3",
    });
    expect(plugin).not.toHaveProperty("agentCount");
    expect(plugin).not.toHaveProperty("ruleCount");
    expect(plugin?.inside).toEqual({
      workflows: [],
      hooks: [],
      agents: [
        { name: "helper", summary: "An agent.", path: "demo/agents/helper.md" },
      ],
      commands: [],
      rules: [],
    });
    expect(plugin?.skills).toEqual([
      {
        name: "alpha",
        description: "First skill",
        path: "demo/skills/alpha/SKILL.md",
        sourceUrl:
          "https://github.com/noppu-labs/ai-toolkit/blob/main/demo/skills/alpha/SKILL.md",
      },
    ]);
  });

  function writePlugins(name: string, source: string): void {
    writeFileSync(
      join(root, ".claude-plugin", "marketplace.json"),
      JSON.stringify({
        name: "ai-toolkit",
        description: "Test marketplace",
        plugins: [{ name, source, description: "Demo plugin" }],
      }),
    );
  }

  it("throws when a plugin name could not be a URL path segment", () => {
    root = makeRepo();
    writePlugins("Demo", "./demo");

    expect(() => buildCatalog(root)).toThrow(/plugin name "Demo"/);
  });

  it("throws when a plugin's source is not its name", () => {
    root = makeRepo();
    writePlugins("demo", "./packages/demo");

    expect(() => buildCatalog(root)).toThrow(/source "\.\/packages\/demo"/);
  });

  it("accepts a source written without the leading ./", () => {
    root = makeRepo();
    writePlugins("demo", "demo");

    expect(buildCatalog(root).plugins[0]?.name).toBe("demo");
  });

  it("throws when a SKILL.md is missing required frontmatter fields", () => {
    root = makeRepo();
    writeFileSync(
      join(root, "demo", "skills", "alpha", "SKILL.md"),
      "---\nname: alpha\n---\n",
    );
    expect(() => buildCatalog(root)).toThrow(/description/);
    expect(() => buildCatalog(root)).toThrow(/alpha/);
  });

  it("throws when a skill name could not be a URL path segment", () => {
    root = makeRepo();
    writeFileSync(
      join(root, "demo", "skills", "alpha", "SKILL.md"),
      "---\nname: Bad/Name\ndescription: First skill\n---\n",
    );
    expect(() => buildCatalog(root)).toThrow(
      /lowercase letters, digits and single hyphens/,
    );
  });

  it("throws when a skill directory has no SKILL.md", () => {
    root = makeRepo();
    mkdirSync(join(root, "demo", "skills", "empty"), { recursive: true });
    expect(() => buildCatalog(root)).toThrow(/empty/);
  });

  it("throws when two plugins ship a skill with the same name", () => {
    root = makeRepo();
    writeFileSync(
      join(root, ".claude-plugin", "marketplace.json"),
      JSON.stringify({
        name: "ai-toolkit",
        description: "Test marketplace",
        plugins: [
          { name: "demo", source: "./demo", description: "Demo plugin" },
          { name: "other", source: "./other", description: "Other plugin" },
        ],
      }),
    );
    mkdirSync(join(root, "other", ".claude-plugin"), { recursive: true });
    writeFileSync(
      join(root, "other", ".claude-plugin", "plugin.json"),
      JSON.stringify({ name: "other", version: "1.0.0" }),
    );
    mkdirSync(join(root, "other", "skills", "alpha"), { recursive: true });
    writeFileSync(
      join(root, "other", "skills", "alpha", "SKILL.md"),
      "---\nname: alpha\ndescription: Another alpha\n---\n",
    );

    expect(() => buildCatalog(root)).toThrow(
      'skill "alpha" is in both demo and other',
    );
  });

  it("sets opencodePackage from a package.json with the opencode-plugin keyword", () => {
    root = makeRepo();
    writeFileSync(
      join(root, "demo", "package.json"),
      JSON.stringify({
        name: "@noppu-labs/opencode-demo",
        keywords: ["opencode", "opencode-plugin"],
      }),
    );
    expect(buildCatalog(root).plugins[0]?.opencodePackage).toBe(
      "@noppu-labs/opencode-demo",
    );
  });

  it("leaves opencodePackage out without the keyword or without a package.json", () => {
    root = makeRepo();
    expect(buildCatalog(root).plugins[0]).not.toHaveProperty("opencodePackage");

    writeFileSync(
      join(root, "demo", "package.json"),
      JSON.stringify({ name: "@noppu-labs/demo", keywords: ["other"] }),
    );
    expect(buildCatalog(root).plugins[0]).not.toHaveProperty("opencodePackage");

    writeFileSync(
      join(root, "demo", "package.json"),
      JSON.stringify({ name: "@noppu-labs/demo" }),
    );
    expect(buildCatalog(root).plugins[0]).not.toHaveProperty("opencodePackage");
  });

  it("builds the real repository catalog without throwing", () => {
    const realRoot = join(import.meta.dirname, "..", "..");
    const catalog = buildCatalog(realRoot);
    expect(catalog.plugins.map((p) => p.name)).toEqual([
      "laravel",
      "inertia-react",
      "review",
      "investigate",
    ]);
    const laravel = catalog.plugins[0];
    expect(laravel?.skills.length).toBeGreaterThanOrEqual(16);
    expect(
      catalog.plugins.filter((p) => p.opencodePackage !== undefined),
    ).toEqual([
      expect.objectContaining({
        name: "review",
        opencodePackage: "@noppu-labs/opencode-review",
      }),
      expect.objectContaining({
        name: "investigate",
        opencodePackage: "@noppu-labs/opencode-investigate",
      }),
    ]);
  });
});
