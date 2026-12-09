import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll } from "vitest";
import { parseSchema, validate } from "../json-schema.ts";
import { makeSandbox, type Sandbox } from "../review-test-git.ts";

export const script: string = join(
  import.meta.dirname,
  "..",
  "..",
  "review",
  "skills",
  "pr-review",
  "scripts",
  "workflow-result.mjs",
);

export type Outcome = {
  status: number | null;
  json: Record<string, unknown>;
  stderr: string;
};

// Vitest loads this module once per test file, so each file gets its own
// sandbox.
const sandboxRoot: Sandbox = makeSandbox("review-workflow-result-");

// Each test file calls this once at module level.
export function registerSandbox(): void {
  afterAll(() => {
    sandboxRoot.dispose();
  });
}

export function makeDir(label: string): string {
  return sandboxRoot.makeDir(label);
}

// The harness writes the whole result as one JSON object.
export function writeOutputFile(dir: string, body: string | object): string {
  const path = join(dir, "task.output");

  writeFileSync(path, typeof body === "string" ? body : JSON.stringify(body));

  return path;
}

export function run(cwd: string, ...args: string[]): Outcome {
  return runWithInput(cwd, "", ...args);
}

// Run with `input` on standard input, as a here-document would feed it.
export function runWithInput(
  cwd: string,
  input: string,
  ...args: string[]
): Outcome {
  sandboxRoot.assertInside(cwd);

  const result = spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: "utf8",
    env: sandboxRoot.env(),
    input,
  });
  let json: Record<string, unknown> = { ok: false, reason: "no-json" };

  try {
    json = JSON.parse(result.stdout) as Record<string, unknown>;
  } catch {
    // The caller sees `no-json` and the raw stderr.
  }

  return { status: result.status, json, stderr: result.stderr };
}

const schemaPath: string = join(
  import.meta.dirname,
  "..",
  "..",
  "review",
  "skills",
  "pr-review",
  "references",
  "run-record.schema.json",
);

// Errors from the run-record schema; an empty list means the record is valid.
export function validateRecord(record: unknown): string[] {
  const schema = parseSchema(JSON.parse(readFileSync(schemaPath, "utf8")));

  return validate(schema, record);
}

export function readRecord(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
}

// What a workflow wraps around its result in the task output file.
export function wrap(result: unknown): object {
  return {
    summary: "s",
    agentCount: 1,
    logs: [],
    result,
    workflowProgress: [],
    totalTokens: 1,
    totalToolCalls: 1,
  };
}

function readPluginVersion(): string {
  const text = readFileSync(
    join(import.meta.dirname, "..", "..", "review", "package.json"),
    "utf8",
  );

  return (JSON.parse(text) as { version: string }).version;
}

export const SHA_A = "a".repeat(40);
export const SHA_B = "b".repeat(40);

const CHECK_IDS: Record<string, string[]> = {
  correctness: ["tests", "library-docs", "naming"],
  typeSafety: ["skill"],
  comments: ["skill"],
};

function makeStage(key: string): object {
  return {
    key,
    status: "reported",
    attested: "script",
    findings: 1,
    anchors: ["a.php:1"],
    checks: (CHECK_IDS[key] ?? []).map((id) => ({
      id,
      status: "ran",
      detail: "d",
      attested: "stage",
    })),
    validated: ["v"],
    skipped: [{ tool: "context7", reason: "401" }],
  };
}

// The shape makeRecord in review/workflows/pr-review-stages.js returns, for
// PRs 1 and 2.
export function makeWorkflowRecord(): Record<string, unknown> {
  return {
    version: 1,
    plugin: readPluginVersion(),
    path: "workflow",
    prs: [
      [1, SHA_A],
      [2, SHA_B],
    ].map(([number, headSha]) => ({
      number,
      headSha,
      base: "main",
      brief: { status: "reported", source: "investigate", attested: "script" },
      stages: Object.keys(CHECK_IDS).map(makeStage),
      notes: [`PR ${number}: a note`],
    })),
  };
}
