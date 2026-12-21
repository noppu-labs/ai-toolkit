import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  readAgents,
  readCommands,
  readHooks,
  readPluginInside,
  readRules,
  readWorkflows,
} from "./plugin-components.ts";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

let root = "";

function put(relPath: string, content: string): void {
  const target = join(root, relPath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "plugin-inside-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("readWorkflows", () => {
  it("reads meta from a workflow ending in a top-level return", () => {
    put(
      "workflows/w.js",
      'export const meta = { name: "w", description: "Does w", phases: [] };\nconst r = await run();\nreturn r;\n',
    );

    expect(readWorkflows(root, "p")).toEqual([
      { name: "w", description: "Does w", path: "p/workflows/w.js" },
    ]);
  });

  it("accepts a template literal without expressions", () => {
    put(
      "workflows/w.js",
      "export const meta = { name: `w`, description: `Does w` };\n",
    );

    expect(readWorkflows(root, "p")[0]?.description).toBe("Does w");
  });

  it("rejects a description that is not a literal", () => {
    put(
      "workflows/w.js",
      'export const meta = { name: "w", description: someVar };\n',
    );

    expect(() => readWorkflows(root, "p")).toThrow(
      "p/workflows/w.js: meta.description must be a string literal",
    );
  });

  it("rejects a template literal with an expression", () => {
    put(
      "workflows/w.js",
      'export const meta = { name: "w", description: `a ${b}` };\n',
    );

    expect(() => readWorkflows(root, "p")).toThrow(
      "meta.description must be a string literal",
    );
  });

  it("rejects a missing name", () => {
    put("workflows/w.js", 'export const meta = { description: "d" };\n');

    expect(() => readWorkflows(root, "p")).toThrow(
      "meta.name must be a string literal",
    );
  });

  it("rejects a file with no meta", () => {
    put("workflows/w.js", "export const other = 1;\nexport function f() {}\n");

    expect(() => readWorkflows(root, "p")).toThrow(
      "p/workflows/w.js: no exported meta",
    );
  });

  it("names the file whose source does not parse", () => {
    put("workflows/w.js", "export const meta = {;\n");

    expect(() => readWorkflows(root, "p")).toThrow(/^p\/workflows\/w\.js: /);
  });

  it("keeps the parser's error as the cause", () => {
    put("workflows/w.js", "export const meta = {;\n");

    expect(() => readWorkflows(root, "p")).toThrow(
      expect.objectContaining({ cause: expect.any(SyntaxError) }),
    );
  });

  it("rejects a meta that is not an object literal", () => {
    put("workflows/w.js", "export const meta = makeMeta();\n");

    expect(() => readWorkflows(root, "p")).toThrow("no exported meta");
  });

  it("ignores a computed key named like the field", () => {
    put(
      "workflows/w.js",
      'const name = "x";\nexport const meta = { [name]: "bad", description: "d" };\n',
    );

    expect(() => readWorkflows(root, "p")).toThrow(
      "meta.name must be a string literal",
    );
  });

  it("does not run the file", () => {
    put(
      "workflows/w.js",
      'process.exit(1);\nexport const meta = { name: "w", description: "d" };\n',
    );

    expect(readWorkflows(root, "p")).toHaveLength(1);
  });

  it("sorts by name", () => {
    put(
      "workflows/b.js",
      'export const meta = { name: "b", description: "d" };',
    );
    put(
      "workflows/a.js",
      'export const meta = { name: "a", description: "d" };',
    );

    expect(readWorkflows(root, "p").map((w) => w.name)).toEqual(["a", "b"]);
  });

  it("returns [] when the folder is missing", () => {
    expect(readWorkflows(root, "p")).toEqual([]);
  });

  it("fails on an unexpected file in a component directory", () => {
    put(
      "workflows/w.js",
      'export const meta = { name: "w", description: "d" };',
    );
    put("workflows/notes.txt", "x");

    expect(() => readWorkflows(root, "p")).toThrow(
      "p/workflows/notes.txt: expected a .js file",
    );
  });

  it("fails on two workflows with one name", () => {
    const source = 'export const meta = { name: "w", description: "d" };';
    put("workflows/a.js", source);
    put("workflows/b.js", source);

    expect(() => readWorkflows(root, "p")).toThrow(
      'workflow "w" is defined twice: p/workflows/a.js and p/workflows/b.js',
    );
  });
});

describe("readHooks", () => {
  it("lists the matchers of an event in file order", () => {
    put(
      "hooks/hooks.json",
      JSON.stringify({
        hooks: {
          PreToolUse: [
            { matcher: "Bash", hooks: [] },
            { matcher: "Read", hooks: [] },
          ],
        },
      }),
    );

    expect(readHooks(root, "p")).toEqual([
      { event: "PreToolUse", matchers: ["Bash", "Read"] },
    ]);
  });

  it("reads an event as firing on every tool when any entry has a wildcard matcher", () => {
    put(
      "hooks/hooks.json",
      JSON.stringify({
        hooks: {
          PreToolUse: [
            { matcher: "*", hooks: [] },
            { matcher: "Bash", hooks: [] },
          ],
        },
      }),
    );

    expect(readHooks(root, "p")).toEqual([
      { event: "PreToolUse", matchers: [] },
    ]);
  });

  it("reads an event as firing on every tool when an entry has no matcher key", () => {
    put(
      "hooks/hooks.json",
      JSON.stringify({
        hooks: {
          PreToolUse: [{ matcher: "Bash", hooks: [] }, { hooks: [] }],
        },
      }),
    );

    expect(readHooks(root, "p")).toEqual([
      { event: "PreToolUse", matchers: [] },
    ]);
  });

  it("splits on pipes, trims and deduplicates, and sorts by event", () => {
    put(
      "hooks/hooks.json",
      JSON.stringify({
        hooks: {
          Stop: [{ hooks: [] }],
          PostToolUse: [
            { matcher: "Edit | Write", hooks: [] },
            { matcher: "Write", hooks: [] },
          ],
        },
      }),
    );

    expect(readHooks(root, "p")).toEqual([
      { event: "PostToolUse", matchers: ["Edit", "Write"] },
      { event: "Stop", matchers: [] },
    ]);
  });

  it.each([
    ["Edit|Write", ["Edit", "Write"]],
    ["mcp__github__create_issue", ["mcp__github__create_issue"]],
    ["*", []],
    ["  ", []],
    ["Bash(git *)", ["Bash(git *)"]],
    ["Bash(a|b)", ["Bash(a|b)"]],
  ])("reads the matcher %j as %j", (matcher, expected) => {
    put(
      "hooks/hooks.json",
      JSON.stringify({ hooks: { Stop: [{ matcher, hooks: [] }] } }),
    );

    expect(readHooks(root, "p")).toEqual([
      { event: "Stop", matchers: expected },
    ]);
  });

  it.each([
    ["an array", "[]", "expected an object"],
    ["hooks as an array", '{"hooks":[]}', "hooks must be an object"],
    [
      "an event that is not a list",
      '{"hooks":{"Stop":{}}}',
      "Stop must be a list",
    ],
    [
      "an entry that is not an object",
      '{"hooks":{"Stop":[1]}}',
      "Stop entries must be objects",
    ],
    [
      "a matcher that is not a string",
      '{"hooks":{"Stop":[{"matcher":1,"hooks":[]}]}}',
      "matcher must be a string",
    ],
    [
      "an entry without a hooks list",
      '{"hooks":{"Stop":[{"matcher":"a"}]}}',
      "Stop entries need a hooks list",
    ],
    ["invalid JSON", "{", "p/hooks/hooks.json: "],
  ])("rejects %s", (_label, content, message) => {
    put("hooks/hooks.json", content);

    expect(() => readHooks(root, "p")).toThrow(message);
    expect(() => readHooks(root, "p")).toThrow("p/hooks/hooks.json: ");
  });

  it("returns [] when the file is missing", () => {
    expect(readHooks(root, "p")).toEqual([]);
  });
});

describe("readAgents", () => {
  it("reads name and the first sentence of the description", () => {
    put(
      "agents/b.md",
      '---\nname: "b"\ndescription: "Does b. Then more <example>x</example>"\n---\nBody',
    );
    put("agents/a.md", "---\nname: a\ndescription: Does a\n---\n");

    expect(readAgents(root, "p")).toEqual([
      { name: "a", summary: "Does a", path: "p/agents/a.md" },
      { name: "b", summary: "Does b.", path: "p/agents/b.md" },
    ]);
  });

  it("reads single-quoted and block-scalar frontmatter", () => {
    put(
      "agents/a.md",
      "---\nname: 'a'\ndescription: >-\n  Does a. Then\n  more.\n---\n",
    );

    expect(readAgents(root, "p")).toEqual([
      { name: "a", summary: "Does a.", path: "p/agents/a.md" },
    ]);
  });

  it("stops an agent summary before a literal backslash-n", () => {
    put(
      "agents/a.md",
      '---\nname: a\ndescription: "Use it for x.\\\\n\\\\n<example>user: y</example>"\n---\n',
    );

    expect(readAgents(root, "p")[0]?.summary).toBe("Use it for x.");
  });

  it("stops an agent summary before an example on a new line", () => {
    put(
      "agents/a.md",
      "---\nname: a\ndescription: |\n  Use it for x\n  <example>user: y</example>\n---\n",
    );

    expect(readAgents(root, "p")[0]?.summary).toBe("Use it for x");
  });

  it("fails on an agent summary over 300 characters", () => {
    put("agents/a.md", `---\nname: a\ndescription: ${"x".repeat(301)}\n---\n`);

    expect(() => readAgents(root, "p")).toThrow(/p\/agents\/a\.md.*300/);
  });

  it("fails on two agents with one name", () => {
    put("agents/a.md", "---\nname: same\ndescription: d\n---\n");
    put("agents/b.md", "---\nname: same\ndescription: d\n---\n");

    expect(() => readAgents(root, "p")).toThrow(
      'agent "same" is defined twice: p/agents/a.md and p/agents/b.md',
    );
  });

  it("fails on a symlinked component, naming it", () => {
    put("target.md", "---\nname: a\ndescription: d\n---\n");
    mkdirSync(join(root, "agents"));
    symlinkSync(join(root, "target.md"), join(root, "agents/a.md"));

    expect(() => readPluginInside(root, "p")).toThrow(/agents\/a\.md.*symlink/);
  });

  it("rejects a missing description naming the file", () => {
    put("agents/a.md", "---\nname: a\n---\n");

    expect(() => readAgents(root, "p")).toThrow("p/agents/a.md");
  });

  it("rejects a missing name naming the file", () => {
    put("agents/a.md", "---\ndescription: d\n---\n");

    expect(() => readAgents(root, "p")).toThrow("p/agents/a.md");
  });

  it("returns [] when the folder is missing", () => {
    expect(readAgents(root, "p")).toEqual([]);
  });
});

describe("readCommands", () => {
  it("names a command after its file", () => {
    put("commands/go.md", "---\ndescription: Go there\n---\nBody");

    expect(readCommands(root, "p")).toEqual([
      { name: "go", description: "Go there", path: "p/commands/go.md" },
    ]);
  });

  it("rejects a missing description naming the file", () => {
    put("commands/go.md", "---\nargument-hint: x\n---\n");

    expect(() => readCommands(root, "p")).toThrow("p/commands/go.md");
  });

  it("returns [] when the folder is missing", () => {
    expect(readCommands(root, "p")).toEqual([]);
  });
});

describe("readRules", () => {
  it("lists markdown files by name", () => {
    put("rules/b.md", "x");
    put("rules/a.md", "x");

    expect(readRules(root, "p")).toEqual([
      { name: "a", path: "p/rules/a.md" },
      { name: "b", path: "p/rules/b.md" },
    ]);
  });

  it("skips dotfiles", () => {
    put("rules/a.md", "x");
    put("rules/.DS_Store", "x");

    expect(readRules(root, "p")).toEqual([{ name: "a", path: "p/rules/a.md" }]);
  });

  it("fails on an unexpected file in a component directory", () => {
    put("rules/a.md", "x");
    put("rules/skip.txt", "x");

    expect(() => readRules(root, "p")).toThrow(
      "p/rules/skip.txt: expected a .md file",
    );
  });

  it("sorts rules by name like every other list", () => {
    put("rules/code-quality-php.md", "x");
    put("rules/code-quality.md", "x");

    expect(readRules(root, "p").map((r) => r.name)).toEqual([
      "code-quality",
      "code-quality-php",
    ]);
  });

  it("returns [] when the folder is missing", () => {
    expect(readRules(root, "p")).toEqual([]);
  });
});

describe("readPluginInside", () => {
  it("returns empty lists for a plugin with none of the five", () => {
    expect(readPluginInside(root, "p")).toEqual({
      workflows: [],
      hooks: [],
      agents: [],
      commands: [],
      rules: [],
    });
  });

  it("reads the review plugin", () => {
    const inside = readPluginInside(join(REPO_ROOT, "review"), "review");

    expect(inside.workflows.map((w) => w.name)).toContain("pr-review-stages");
    expect(inside.workflows[0]?.path).toMatch(/^review\/workflows\/.+\.js$/);
    expect(inside.hooks).toContainEqual({
      event: "PreToolUse",
      matchers: ["Bash", "Read"],
    });
  });

  it("reads the laravel agent's summary without example text", () => {
    const inside = readPluginInside(join(REPO_ROOT, "laravel"), "laravel");
    const agent = inside.agents.find(
      (a) => a.name === "laravel-backend-specialist",
    );

    expect(agent).toBeDefined();
    expect(agent?.summary).not.toContain("<example>");
    expect(agent?.summary).not.toContain("\\");
    expect(agent?.summary.length).toBeLessThanOrEqual(300);
    expect(inside.commands.map((c) => c.name)).toContain("install-rules");
    expect(inside.rules.map((r) => r.name)).toEqual(
      expect.arrayContaining([
        "code-quality-php",
        "service-providers",
        "testing-pest",
        "validation-dtos",
      ]),
    );
  });

  it("reads every plugin in the repository without error", () => {
    const marketplace = JSON.parse(
      readFileSync(join(REPO_ROOT, ".claude-plugin/marketplace.json"), "utf8"),
    ) as { plugins: { source: string }[] };

    for (const { source } of marketplace.plugins) {
      const dir = source.replace(/^\.\//, "");

      expect(() => readPluginInside(join(REPO_ROOT, dir), dir)).not.toThrow();
    }
  });
});
