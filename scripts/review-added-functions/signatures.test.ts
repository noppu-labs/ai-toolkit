import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { readAddedLines } from "../../review/skills/pr-review/scripts/lib/added-functions/diff.mjs";
import {
  describeDeclaration,
  findCandidates,
} from "../../review/skills/pr-review/scripts/lib/added-functions/signatures.mjs";
import { git, makeChange, registerSandbox } from "./helpers.ts";

registerSandbox();

type Described = {
  name: string;
  kind: string;
  returnType: string | null;
  signature: string;
} | null;

const describeIt = describeDeclaration as (
  language: string,
  line: string,
  readContinuation: () => string[],
) => Described;
const findIn = findCandidates as (
  path: string,
  language: string,
  added: { line: number; text: string }[],
  readHeadLines: () => string[] | null,
) => { line: number; name: string }[];

const readAdded = readAddedLines as (
  patch: string,
) => { path: string; added: { line: number; text: string }[] }[];

const identifier = fc.stringMatching(/^[A-Za-z_][A-Za-z0-9_]{0,12}$/);

describe("describeDeclaration", () => {
  it("matches a PHP declaration with any valid modifiers and the generated name", () => {
    fc.assert(
      fc.property(
        identifier,
        fc.constantFrom("", "abstract ", "final "),
        fc.constantFrom("", "public ", "protected ", "private "),
        fc.boolean(),
        (name, first, visibility, isStatic) => {
          const line = `    ${first}${visibility}${isStatic ? "static " : ""}function ${name}(int $a): bool`;
          const described = describeIt("php", line, () => []);

          expect(described?.name).toBe(name);
          expect(described?.kind).toBe("method");
          expect(described?.returnType).toBe("bool");
        },
      ),
    );
  });

  it("never lists a call of a generated name in TypeScript", () => {
    fc.assert(
      fc.property(
        identifier,
        fc.constantFrom("", "return ", "await ", "const x = ", "this.", "new "),
        (name, prefix) => {
          const line = `  ${prefix}${name}(1, 2);`;

          expect(describeIt("typescript", line, () => [])).toBeNull();
        },
      ),
    );
  });

  it("returns null for control keywords followed by a parenthesis", () => {
    for (const keyword of ["if", "for", "while", "switch", "catch", "with"]) {
      expect(
        describeIt("typescript", `  ${keyword} (a) {`, () => []),
      ).toBeNull();
      expect(describeIt("javascript", `${keyword}(a) {`, () => [])).toBeNull();
    }
  });

  it("stays fast on a 2,000 character line of repeated characters", () => {
    const started = performance.now();

    for (const language of ["php", "typescript", "javascript", "python"]) {
      for (const filler of [" ", "(", "<", "a", ":", "=", "*"]) {
        const line = `  export const x${filler.repeat(1990)}`;

        describeIt(language, line, () => []);
        describeIt(language, `${filler.repeat(1999)}`, () => []);
      }
    }

    expect(performance.now() - started).toBeLessThan(2000);
  });
});

describe("findCandidates", () => {
  const FIXTURE: readonly string[] = [
    "<?php",
    "class A",
    "{",
    "    public function one(): int",
    "    {",
    "        return two();",
    "    }",
    "    private function two(",
    "        int $a,",
    "    ): int {",
    "        if (one()) {",
    "        }",
    "    }",
    "}",
  ];

  it("reads the head file at most once for a file", () => {
    let reads = 0;
    const added = [4, 8].map((line) => ({
      line,
      text: FIXTURE[line - 1] ?? "",
    }));
    const found = findIn("a.php", "php", added, () => {
      reads += 1;

      return [...FIXTURE];
    });

    expect(found.map((c) => c.name)).toEqual(["one", "two"]);
    expect(reads).toBeLessThanOrEqual(1);
  });

  it("falls back to the first line when the head file cannot be read", () => {
    const found = findIn(
      "a.php",
      "php",
      [{ line: 8, text: FIXTURE[7] ?? "" }],
      () => null,
    );

    expect(found.map((c) => c.name)).toEqual(["two"]);
  });
});

describe("describeDeclaration comments and JSX", () => {
  it("does not list JSX assigned to a constant", () => {
    const line = "const el = <button onClick={(e) => go(e)}>x</button>;";

    expect(describeIt("typescript", line, () => [])).toBeNull();
    expect(
      describeIt("typescript", "const el = <div>(x)</div>;", () => []),
    ).toBeNull();
  });

  it("still lists an arrow with a type-parameter list", () => {
    const described = describeIt(
      "typescript",
      "const h = <T,>(a: T): T => a;",
      () => [],
    );

    expect(described).toMatchObject({ name: "h", returnType: "T" });
  });

  it.each([
    [
      "typescript",
      "  multi(a: number, // don't",
      ["    b: string): void {"],
      "multi",
      "void",
      "multi(a: number, b: string): void",
    ],
    [
      "php",
      "    public function withComment(int $a, // don't",
      ["    int $b): int {}"],
      "withComment",
      "int",
      "public function withComment(int $a, int $b): int",
    ],
    [
      "python",
      "    def with_comment(a, # don't",
      ["    b) -> int:"],
      "with_comment",
      "int",
      "def with_comment(a, b) -> int",
    ],
    [
      "typescript",
      "  block(a: number, /* it's */ b: string): void {",
      [],
      "block",
      "void",
      "block(a: number, b: string): void",
    ],
  ])(
    "reads past a comment in a %s signature",
    (language, line, rest, name, returnType, signature) => {
      const described = describeIt(language, line, () => rest);

      expect(described).toMatchObject({ name, returnType, signature });
    },
  );

  it("keeps a # that starts a PHP attribute out of the comment rule", () => {
    const described = describeIt(
      "php",
      "    public function a(#[Sensitive] string $x): void {}",
      () => [],
    );

    expect(described).toMatchObject({ name: "a", returnType: "void" });
  });
});

describe("findCandidates accepted limits", () => {
  const listLines = (language: string, lines: string[]): string[] =>
    findIn(
      "x",
      language,
      lines.map((text, index) => ({ line: index + 1, text })),
      () => lines,
    ).map((c) => c.name);

  it("lists a def inside a Python docstring, a function in a heredoc and in a template literal", () => {
    expect(
      listLines("python", [
        "def f():",
        '    """',
        "    def example(x):",
        '    """',
      ]),
    ).toEqual(["f", "example"]);
    expect(
      listLines("php", ["<?php", "$t = <<<EOT", "function inside() {", "EOT;"]),
    ).toEqual(["inside"]);
    expect(
      listLines("typescript", ["const t = `", "function inside() {}", "`;"]),
    ).toEqual(["inside"]);
  });

  it("lists an object-literal shorthand method as a method", () => {
    expect(describeIt("javascript", "  render() {", () => [])).toMatchObject({
      name: "render",
      kind: "method",
    });
  });

  it("does not list what a line-based matcher cannot see", () => {
    expect(
      describeIt(
        "php",
        "#[Route('/x')] public function attr(): void {}",
        () => [],
      ),
    ).toBeNull();
    expect(describeIt("typescript", "  save()", () => [])).toBeNull();
    expect(
      describeIt(
        "typescript",
        "  private handle = (e: Event): void => {",
        () => [],
      ),
    ).toBeNull();
    expect(
      describeIt("typescript", "  const f = () => 1;", () => []),
    ).toBeNull();
  });
});

describe("readAddedLines", () => {
  const word = fc.stringMatching(/^[a-z]{1,6}$/);

  it("counts a context line in a hunk and leaves the hunk by its header counts", () => {
    const patch = [
      "diff --git a/a.ts b/a.ts",
      "--- a/a.ts",
      "+++ b/a.ts",
      "@@ -2,4 +2,4 @@ top",
      "-old one",
      "+new one",
      " kept",
      " ",
      "-old two",
      "+new two",
      "diff --git a/b.ts b/b.ts",
      "--- a/b.ts",
      "+++ b/b.ts",
      "@@ -1 +1 @@",
      "-x",
      "+y",
      "",
    ].join("\n");

    expect(readAdded(patch)).toEqual([
      {
        path: "a.ts",
        added: [
          { line: 2, text: "new one" },
          { line: 5, text: "new two" },
        ],
      },
      { path: "b.ts", added: [{ line: 1, text: "y" }] },
    ]);
  });

  it("returns, for each added line, the text the head file holds at that line", () => {
    fc.assert(
      fc.property(
        fc.array(word, { maxLength: 12 }),
        fc.array(word, { minLength: 1, maxLength: 12 }),
        (before, after) => {
          const { cwd, base, head } = makeChange(
            { "a.txt": `${before.join("\n")}\n` },
            () => ({ "a.txt": `${after.join("\n")}\n` }),
          );
          const patch = git(
            cwd,
            "diff",
            "-U0",
            "--no-color",
            "--src-prefix=a/",
            "--dst-prefix=b/",
            `${base}...${head}`,
          );

          for (const { added } of readAdded(patch)) {
            for (const { line, text } of added) {
              expect(text).toBe(after[line - 1]);
            }
          }
        },
      ),
      { numRuns: 15 },
    );
  });
});

describe("describeDeclaration continuation", () => {
  it("completes a signature closing within 4,000 characters of the declaration and not beyond", () => {
    const param = (index: number): string =>
      `        string $parameter${String(index).padStart(3, "0")}${"x".repeat(120)},`;
    const lines = (closing: number): string[] =>
      [
        ...Array.from({ length: closing }, (_, index) => param(index)),
        "    ): bool {",
      ].slice(0, 29);
    const near = describeIt("php", "    public function f(", () => lines(10));
    const far = describeIt("php", "    public function f(", () => lines(28));

    expect(near?.returnType).toBe("bool");
    expect(far?.returnType).toBeNull();
  });
});

describe("describeDeclaration async, generators and open return types", () => {
  it("lists no method named async for an async arrow function", () => {
    expect(
      describeIt(
        "typescript",
        '  async (): Promise<Response> => new Response(""),',
        () => [],
      ),
    ).toBeNull();
    expect(
      describeIt(
        "typescript",
        "  async (req: Request): Promise<Response> => {",
        () => [],
      ),
    ).toBeNull();
  });

  it("reads continuation lines while the return type bracket is open", () => {
    const described = describeIt(
      "typescript",
      "export function multi(a: string): {",
      () => ["  one: string;", "  two: number;", "}"],
    );

    expect(described?.name).toBe("multi");
    expect(described?.returnType).toBe("{ one: string; two: number; }");
    expect(described?.signature).toBe(
      "export function multi(a: string): { one: string; two: number; }",
    );
  });

  it("collapses the return type of a signature whose parenthesis is open", () => {
    const described = describeIt("typescript", "export function f(", () => [
      "  a: string,",
      "): {",
      "  one: string;",
      "} {",
    ]);

    expect(described?.returnType).toBe("{ one: string; }");
  });

  it("does not list a JSDoc line as a generator method", () => {
    expect(
      describeIt(
        "typescript",
        " * handler(id) {} // will only be called for foo",
        () => [],
      ),
    ).toBeNull();
    expect(describeIt("typescript", "  * handler(id) {", () => [])).toBeNull();
  });

  it("still lists generator methods", () => {
    expect(describeIt("typescript", "*gen() {", () => [])?.name).toBe("gen");

    const described = describeIt(
      "typescript",
      "  *gen(): Generator<number> {",
      () => [],
    );

    expect(described?.name).toBe("gen");
    expect(described?.returnType).toBe("Generator<number>");
  });
});
