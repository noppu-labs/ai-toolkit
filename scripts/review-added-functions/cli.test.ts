import {
  existsSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  type Candidate,
  commit,
  type Files,
  getCandidates,
  getReason,
  git,
  isResult,
  makeChange,
  makeDir,
  makeRepo,
  move,
  registerSandbox,
  run,
  write,
} from "./helpers.ts";

registerSandbox();

const STALE_RESULT = `${JSON.stringify({ ok: true, base: "a", head: "b", count: 0, candidates: [] })}\n`;

// Adds `files` on top of a repository that holds only `notes.txt`.
function listAdded(files: Files): Candidate[] {
  const { cwd, base, head } = makeChange({}, () => files);

  return getCandidates(run(cwd, base, head));
}

type CandidateSummary = Pick<
  Candidate,
  "name" | "line" | "kind" | "returnType"
>;

function pick(candidates: Candidate[]): CandidateSummary[] {
  return candidates.map(({ name, line, kind, returnType }) => ({
    name,
    line,
    kind,
    returnType,
  }));
}

describe("added-functions.mjs PHP", () => {
  it("lists methods and functions with their modifiers, kind and return type", () => {
    const candidates = listAdded({
      "app/Thing.php": [
        "<?php",
        "",
        "final class Thing",
        "{",
        "    public function skipNotification(): bool",
        "    {",
        "        return true;",
        "    }",
        "",
        "    public static function make(): self",
        "    {",
        "        return new self();",
        "    }",
        "",
        "    final protected function isReady(): bool",
        "    {",
        "        return true;",
        "    }",
        "",
        "    abstract public function total(): int;",
        "",
        "    public function maybe(): ?bool",
        "    {",
        "        return null;",
        "    }",
        "}",
        "",
        "function helper()",
        "{",
        "}",
        "",
      ].join("\n"),
    });

    expect(pick(candidates)).toEqual([
      { name: "skipNotification", line: 5, kind: "method", returnType: "bool" },
      { name: "make", line: 10, kind: "method", returnType: "self" },
      { name: "isReady", line: 15, kind: "method", returnType: "bool" },
      { name: "total", line: 20, kind: "method", returnType: "int" },
      { name: "maybe", line: 22, kind: "method", returnType: "?bool" },
      { name: "helper", line: 28, kind: "function", returnType: null },
    ]);
    expect(candidates[0]).toEqual({
      path: "app/Thing.php",
      line: 5,
      name: "skipNotification",
      language: "php",
      kind: "method",
      returnType: "bool",
      signature: "public function skipNotification(): bool",
    });
  });

  it("completes a signature split over four lines from the head file", () => {
    const candidates = listAdded({
      "app/Split.php": [
        "<?php",
        "class Split",
        "{",
        "    public function build(",
        "        string $a,",
        "        int $b = 3,",
        "    ): array {",
        "        return [];",
        "    }",
        "}",
        "",
      ].join("\n"),
    });

    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({
      name: "build",
      line: 4,
      returnType: "array",
      signature: "public function build( string $a, int $b = 3, ): array",
    });
  });

  it("does not list a call, a closure or a control statement", () => {
    const candidates = listAdded({
      "app/Calls.php": [
        "<?php",
        "if ($this->isReady()) {",
        "    return save();",
        "}",
        "$f = function ($x) { return $x; };",
        "foreach ($items as $item) {",
        "}",
        "",
      ].join("\n"),
    });

    expect(candidates).toEqual([]);
  });
});

describe("added-functions.mjs TypeScript", () => {
  it("lists functions, class methods, accessors and function-valued constants", () => {
    const candidates = listAdded({
      "src/a.ts": [
        "export function getTotal(): number {",
        "  return 1;",
        "}",
        "export async function load(): Promise<void> {",
        "}",
        "class Foo {",
        "  private isActive(): boolean {",
        "    return true;",
        "  }",
        "  static create(): Foo {",
        "    return new Foo();",
        "  }",
        "  get total(): number {",
        "    return 1;",
        "  }",
        "  constructor(private readonly a: string) {",
        "  }",
        "  overload(a: string): void;",
        "}",
        "export const skipIt = (x: number): boolean =>",
        "  x > 1;",
        "const run = function (): void {",
        "};",
        "",
      ].join("\n"),
    });

    expect(pick(candidates)).toEqual([
      { name: "getTotal", line: 1, kind: "function", returnType: "number" },
      { name: "load", line: 4, kind: "function", returnType: "Promise<void>" },
      { name: "isActive", line: 7, kind: "method", returnType: "boolean" },
      { name: "create", line: 10, kind: "method", returnType: "Foo" },
      { name: "total", line: 13, kind: "method", returnType: "number" },
      { name: "constructor", line: 16, kind: "method", returnType: null },
      { name: "overload", line: 18, kind: "method", returnType: "void" },
      { name: "skipIt", line: 20, kind: "function", returnType: "boolean" },
      { name: "run", line: 22, kind: "function", returnType: "void" },
    ]);
    expect(candidates[7]?.signature).toBe(
      "export const skipIt = (x: number): boolean",
    );
  });

  it("keeps an object type that is the return type and ends at the body brace", () => {
    const candidates = listAdded({
      "src/b.ts": [
        "class Foo {",
        "  pair(): { a: number } {",
        "    return { a: 1 };",
        "  }",
        "}",
        "",
      ].join("\n"),
    });

    expect(pick(candidates)).toEqual([
      { name: "pair", line: 2, kind: "method", returnType: "{ a: number }" },
    ]);
  });

  it("does not list a call, a control statement or a parenthesised value", () => {
    const candidates = listAdded({
      "src/calls.ts": [
        "function outer(): void {",
        "  if (isReady()) {",
        "  }",
        "  for (const x of xs) {",
        "  }",
        "  while (more()) {",
        "  }",
        "  switch (kind) {",
        "  }",
        "  try {",
        "  } catch (e) {",
        "  }",
        "  save();",
        "  return save();",
        "  const y = (1 + 2) * 3;",
        "  await save(1);",
        "  describe('x', () => {",
        "    it('y', () => {",
        "    });",
        "  });",
        "}",
        "",
      ].join("\n"),
    });

    expect(pick(candidates)).toEqual([
      { name: "outer", line: 1, kind: "function", returnType: "void" },
    ]);
  });
});

describe("added-functions.mjs JavaScript", () => {
  it("lists a function and a class method", () => {
    const candidates = listAdded({
      "lib/a.js": [
        "function plain() {",
        "}",
        "class Store {",
        "  save() {",
        "    return plain();",
        "  }",
        "}",
        "",
      ].join("\n"),
      "lib/b.mjs": "export default function () {}\nexport const x = 1;\n",
    });

    expect(candidates.map((c) => c.language)).toEqual([
      "javascript",
      "javascript",
    ]);
    expect(pick(candidates)).toEqual([
      { name: "plain", line: 1, kind: "function", returnType: null },
      { name: "save", line: 4, kind: "method", returnType: null },
    ]);
  });
});

describe("added-functions.mjs Python", () => {
  it("lists def and async def, including one split over three lines", () => {
    const candidates = listAdded({
      "pkg/mod.py": [
        "class Thing:",
        "    def is_ready(self) -> bool:",
        "        return True",
        "",
        "    async def fetch(self):",
        "        return 1",
        "",
        "def build(",
        "    a: int,",
        "    b: str = 'x',",
        ") -> dict[str, int]:",
        "    return {}",
        "",
        "square = lambda x: x * x",
        "",
      ].join("\n"),
    });

    expect(pick(candidates)).toEqual([
      { name: "is_ready", line: 2, kind: "method", returnType: "bool" },
      { name: "fetch", line: 5, kind: "method", returnType: null },
      {
        name: "build",
        line: 8,
        kind: "function",
        returnType: "dict[str, int]",
      },
    ]);
    expect(candidates[2]?.signature).toBe(
      "def build( a: int, b: str = 'x', ) -> dict[str, int]",
    );
  });
});

describe("added-functions.mjs files and diffs", () => {
  it("lists only added lines and skips other file types and deleted files", () => {
    const { cwd, base, head } = makeChange(
      {
        "src/old.ts": "export function kept(): void {}\n",
        "src/gone.ts": "export function gone(): void {}\n",
      },
      (dir) => {
        git(dir, "rm", "-q", "src/gone.ts");

        return {
          "src/old.ts":
            "export function kept(): void {}\nexport function fresh(): void {}\n",
          "notes.md": "function inNotes(): void {}\n",
        };
      },
    );
    const candidates = getCandidates(run(cwd, base, head));

    expect(pick(candidates)).toEqual([
      { name: "fresh", line: 2, kind: "function", returnType: "void" },
    ]);
  });

  it("lists the new path of a renamed file with one added method", () => {
    const body = Array.from({ length: 12 }, (_, i) => `// line ${i}`).join(
      "\n",
    );
    const { cwd, base, head } = makeChange(
      { "src/before.ts": `${body}\nclass A {\n  one(): void {}\n}\n` },
      (dir) => {
        move(dir, "src/before.ts", "src/after.ts");
        write(
          dir,
          "src/after.ts",
          `${body}\nclass A {\n  one(): void {}\n  two(): void {}\n}\n`,
        );

        return {};
      },
    );
    const candidates = getCandidates(run(cwd, base, head));

    expect(candidates.map((c) => [c.path, c.name, c.line])).toEqual([
      ["src/after.ts", "two", 15],
    ]);
  });

  it("handles a path with a space and a path git quotes", () => {
    const candidates = listAdded({
      "src/with space.ts": "export function spaced(): void {}\n",
      "src/tab\there.ts": "export function tabbed(): void {}\n",
      'src/quo"te.ts': "export function quoted(): void {}\n",
      "src/naïve.ts": "export function accented(): void {}\n",
      'src/x"😀.ts': "export function emoji(): void {}\n",
    });

    expect(candidates.map((c) => [c.path, c.name])).toEqual([
      ["src/naïve.ts", "accented"],
      ['src/quo"te.ts', "quoted"],
      ["src/tab\there.ts", "tabbed"],
      ["src/with space.ts", "spaced"],
      ['src/x"😀.ts', "emoji"],
    ]);
  });

  it("does not fail on a binary file", () => {
    const { cwd, base, head } = makeChange({}, (dir) => {
      write(dir, "bin/blob.php", `function inBinary() {}\n\0\u0001\u0002`);

      return { "src/a.ts": "export function after(): void {}\n" };
    });
    const outcome = run(cwd, base, head);

    expect(outcome.status).toBe(0);
    expect(getCandidates(outcome).map((c) => c.name)).toEqual(["after"]);
  });

  it("sorts by path and then by line", () => {
    const candidates = listAdded({
      "b.ts": "function two(): void {}\nfunction one(): void {}\n",
      "a.ts": "function z(): void {}\n",
    });

    expect(candidates.map((c) => [c.path, c.line])).toEqual([
      ["a.ts", 1],
      ["b.ts", 1],
      ["b.ts", 2],
    ]);
  });

  it("skips a line over 2,000 characters", () => {
    const long = `function ${"a".repeat(2100)}(): void {}`;
    const candidates = listAdded({
      "src/long.ts": `${long}\nfunction short(): void {}\n`,
    });

    expect(pick(candidates)).toEqual([
      { name: "short", line: 2, kind: "function", returnType: "void" },
    ]);
  });
});

describe("added-functions.mjs against the user's git config", () => {
  const body = Array.from({ length: 12 }, (_, i) => `// line ${i}`).join("\n");
  const closeHunks = {
    base: {
      "src/a.ts": "// a\nconst x = 1;\n// b\n// c\nconst y = 2;\n// d\n",
      "src/b.ts": "// top\n",
    },
    change: () => ({
      "src/a.ts":
        "// a\nexport function one(): void {}\n// b\n// c\nexport function two(): void {}\n// d\n",
      "src/b.ts": "// top\nexport function three(): void {}\n",
    }),
    expected: [
      ["src/a.ts", "one", 2],
      ["src/a.ts", "two", 5],
      ["src/b.ts", "three", 2],
    ],
  };

  it.each([
    ["diff.interHunkContext", "10"],
    ["diff.noprefix", "true"],
    ["diff.mnemonicPrefix", "true"],
    ["diff.context", "5"],
    ["color.ui", "always"],
    ["diff.suppressBlankEmpty", "true"],
  ])("lists the same functions with %s=%s", (key, value) => {
    const { cwd, base, head } = makeChange(closeHunks.base, closeHunks.change);

    git(cwd, "config", key, value);

    const candidates = getCandidates(run(cwd, base, head));

    expect(candidates.map((c) => [c.path, c.name, c.line])).toEqual(
      closeHunks.expected,
    );
  });

  it("lists a renamed file's new method with diff.renames=false", () => {
    const { cwd, base, head } = makeChange(
      { "src/before.ts": `${body}\nclass A {\n  one(): void {}\n}\n` },
      (dir) => {
        move(dir, "src/before.ts", "src/after.ts");
        write(
          dir,
          "src/after.ts",
          `${body}\nclass A {\n  one(): void {}\n  two(): void {}\n}\n`,
        );

        return {};
      },
    );

    git(cwd, "config", "diff.renames", "false");

    const candidates = getCandidates(run(cwd, base, head));

    expect(candidates.map((c) => [c.path, c.name])).toEqual([
      ["src/after.ts", "two"],
    ]);
  });

  it("keeps repository-root paths when run from a subdirectory with diff.relative=true", () => {
    const { cwd, base, head } = makeChange({ "sub/keep.txt": "x\n" }, () => ({
      "sub/a.ts": "export function a(): void {}\n",
    }));

    git(cwd, "config", "diff.relative", "true");

    const candidates = getCandidates(run(join(cwd, "sub"), base, head));

    expect(candidates.map((c) => c.path)).toEqual(["sub/a.ts"]);
  });
});

describe("added-functions.mjs output and refusals", () => {
  it("writes the full result to --out and prints only ok, count and out", () => {
    const { cwd, base, head } = makeChange({}, () => ({
      "src/a.ts": "export function a(): void {}\n",
    }));
    const out = join(makeDir("out"), "candidates.json");
    const outcome = run(cwd, base, head, "--out", out);
    const written = JSON.parse(readFileSync(out, "utf8"));

    expect(outcome.status).toBe(0);
    expect(outcome.json).toEqual({ ok: true, count: 1, out });
    expect(Object.keys(outcome.json)).toEqual(["ok", "count", "out"]);
    expect(Object.keys(written)).toEqual([
      "ok",
      "base",
      "head",
      "count",
      "candidates",
    ]);
    expect(written).toMatchObject({ ok: true, base, head, count: 1 });
  });

  it("prints out as given and creates a missing parent directory", () => {
    const { cwd, base, head } = makeChange({}, () => ({
      "src/a.ts": "export function a(): void {}\n",
    }));
    const out = join(makeDir("nested"), "one", "two", "candidates.json");
    const outcome = run(cwd, base, head, "--out", out);

    expect(outcome.json).toEqual({ ok: true, count: 1, out });
    expect(existsSync(out)).toBe(true);
  });

  it("writes one candidate per line and a count in --out, and prints no list", () => {
    const methods = Array.from(
      { length: 40 },
      (_, index) =>
        `    public function method${index}(): int { return ${index}; }`,
    );
    const { cwd, base, head } = makeChange({}, () => ({
      "src/a.php": `<?php\nclass A\n{\n${methods.join("\n")}\n}\n`,
    }));
    const out = join(makeDir("lines"), "candidates.json");
    const outcome = run(cwd, base, head, "--out", out);
    const written = readFileSync(out, "utf8");
    const parsed: unknown = JSON.parse(written);

    expect(outcome.json).toEqual({ ok: true, count: 40, out });
    if (!isResult(parsed) || !("candidates" in parsed)) {
      throw new Error(`not a full document: ${written}`);
    }

    expect(parsed).toHaveProperty("candidates.length", 40);
    expect(written.trimEnd().split("\n")).toHaveLength(42);
    expect(outcome.stdout).not.toContain("method0");
  });

  it("prints the whole document without --out", () => {
    const { cwd, base, head } = makeChange({}, () => ({
      "src/a.ts": "export function a(): void {}\n",
    }));
    const outcome = run(cwd, base, head);

    expect(Object.keys(outcome.json)).toEqual([
      "ok",
      "base",
      "head",
      "count",
      "candidates",
    ]);
    expect(outcome.stdout.trimEnd().split("\n")).toHaveLength(3);
  });

  it("writes an empty list as a valid document with a count of 0", () => {
    const { cwd, base, head } = makeChange({}, () => ({ "notes.txt": "y\n" }));
    const outcome = run(cwd, base, head);

    expect(outcome.json).toMatchObject({ ok: true, count: 0, candidates: [] });
  });

  it("lists 2,000 unclosed 2,000-character declarations in a few seconds", () => {
    const line = `function f(${"a".repeat(1985)}`;
    const { cwd, base, head } = makeChange({}, () => ({
      "src/a.ts": `${Array.from({ length: 2000 }, () => line).join("\n")}\n`,
    }));
    const started = Date.now();
    const outcome = run(cwd, base, head);

    expect(outcome.json.ok).toBe(true);
    expect(Date.now() - started).toBeLessThan(15_000);
  });

  it("removes a stale result document when the run is refused", () => {
    const cwd = makeRepo();
    const out = join(makeDir("stale"), "candidates.json");

    writeFileSync(out, STALE_RESULT);

    const outcome = run(cwd, "nope", "HEAD", "--out", out);

    expect(outcome.status).toBe(1);
    expect(getReason(outcome)).toBe("bad-ref");
    expect(existsSync(out)).toBe(false);
  });

  it("removes a stale result document on a usage refusal", () => {
    const cwd = makeRepo();
    const out = join(makeDir("stale-usage"), "candidates.json");

    writeFileSync(out, STALE_RESULT);

    expect(getReason(run(cwd, "HEAD", "--out", out))).toBe("usage");
    expect(existsSync(out)).toBe(false);
  });

  it("leaves a file that is not a result document alone on a refusal", () => {
    const cwd = makeRepo();
    const dir = makeDir("unrelated");
    const notes = join(dir, "notes.md");
    const other = join(dir, "other.json");
    const target = join(dir, "target.json");
    const link = join(dir, "link.json");
    const folder = join(dir, "folder");
    const partial = join(dir, "partial.json");

    writeFileSync(notes, "# my notes\n");
    writeFileSync(other, '{"ok":true,"name":"package"}\n');
    writeFileSync(partial, '{"ok":false,"reason":"bad-ref"}\n');
    writeFileSync(target, STALE_RESULT);
    symlinkSync(target, link);
    mkdirSync(folder);

    for (const out of [notes, other, partial, link, folder]) {
      expect(getReason(run(cwd, "nope", "HEAD", "--out", out))).toBe("bad-ref");
      expect(getReason(run(cwd, "HEAD", "--out", out))).toBe("usage");
      expect(existsSync(out)).toBe(true);
    }

    expect(readFileSync(notes, "utf8")).toBe("# my notes\n");
    expect(readFileSync(target, "utf8")).toBe(STALE_RESULT);
  });

  it("does not fail when --out names a missing file and the run is refused", () => {
    const cwd = makeRepo();
    const out = join(makeDir("missing"), "none.json");

    expect(getReason(run(cwd, "nope", "HEAD", "--out", out))).toBe("bad-ref");
  });

  it("echoes the refs as given", () => {
    const { cwd } = makeChange({}, () => ({
      "src/a.ts": "export function a(): void {}\n",
    }));
    const outcome = run(cwd, "main", "feature");

    expect(outcome.json).toMatchObject({
      ok: true,
      base: "main",
      head: "feature",
    });
    expect(getCandidates(outcome)).toHaveLength(1);
  });

  it("refuses an unknown ref with bad-ref", () => {
    const cwd = makeRepo();
    const outcome = run(cwd, "nope", "HEAD");

    expect(outcome.status).toBe(1);
    expect(outcome.json).toMatchObject({ ok: false, reason: "bad-ref" });
  });

  it("refuses a ref that starts with a dash and a wrong argument count", () => {
    const cwd = makeRepo();
    commit(cwd, { "a.txt": "a\n" });

    expect(getReason(run(cwd, "-x", "HEAD"))).toBe("bad-ref");
    expect(getReason(run(cwd, "HEAD"))).toBe("usage");
    expect(getReason(run(cwd, "HEAD", "HEAD", "--out"))).toBe("usage");
    expect(getReason(run(cwd, "HEAD", "HEAD", "--bogus"))).toBe("usage");
  });

  it("refuses with git-failed when the refs share no history", () => {
    const cwd = makeRepo();

    git(cwd, "switch", "-q", "--orphan", "other");
    const head = commit(cwd, { "x.ts": "function x(): void {}\n" });
    const outcome = run(cwd, "main", head);

    expect(outcome.status).toBe(1);
    expect(getReason(outcome)).toBe("git-failed");
  });
});

describe("isResult", () => {
  it("accepts the three documents the CLI prints", () => {
    expect(isResult({ ok: false, reason: "usage" })).toBe(true);
    expect(isResult({ ok: true, count: 1, out: "a.json" })).toBe(true);
    expect(
      isResult({
        ok: true,
        base: "a",
        head: "b",
        count: 1,
        candidates: [
          {
            path: "a.php",
            line: 1,
            name: "f",
            language: "php",
            kind: "function",
            returnType: null,
            signature: "function f()",
          },
        ],
      }),
    ).toBe(true);
    expect(isResult({ ok: false, reason: "usage", detail: "x" })).toBe(true);
  });

  it("rejects documents of the wrong shape", () => {
    for (const value of [
      null,
      "text",
      {},
      { ok: "yes" },
      { ok: false },
      { ok: true },
      { ok: true, count: "1", out: "a" },
      { ok: true, count: 1 },
      { ok: true, count: 1, candidates: "none" },
      { ok: true, count: 0, candidates: [] },
      { ok: true, count: 0, base: "a", head: "b", candidates: [{ name: 1 }] },
      { ok: true, count: 0, base: "a", head: 1, candidates: [] },
      { ok: false, reason: "usage", detail: 5 },
    ]) {
      expect(isResult(value)).toBe(false);
    }
  });
});
