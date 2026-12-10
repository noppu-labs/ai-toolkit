import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll } from "vitest";
import {
  isJson,
  isStringArray,
  type Json,
  parseSchema,
  validate,
} from "../json-schema.ts";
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
  json: Json;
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
  let json: Json = { ok: false, reason: "no-json" };

  try {
    const parsed: unknown = JSON.parse(result.stdout);

    if (isJson(parsed)) {
      json = parsed;
    }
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

export function validateRecord(record: unknown): string[] {
  const schema = parseSchema(JSON.parse(readFileSync(schemaPath, "utf8")));

  return validate(schema, record);
}

export type PrShape = Json & {
  notes?: string[];
  stages?: Json[];
  naming?: Json;
  orchestratorNotes?: { text: string }[];
};

export type RecordShape = Json & { prs: PrShape[] };

function isPrShape(value: unknown): value is PrShape {
  return (
    isJson(value) &&
    (value.notes === undefined || isStringArray(value.notes)) &&
    (value.stages === undefined ||
      (Array.isArray(value.stages) && value.stages.every(isJson))) &&
    (value.naming === undefined || isJson(value.naming)) &&
    (value.orchestratorNotes === undefined ||
      (Array.isArray(value.orchestratorNotes) &&
        value.orchestratorNotes.every(
          (note) => isJson(note) && typeof note.text === "string",
        )))
  );
}

function isRecordShape(value: unknown): value is RecordShape {
  return (
    isJson(value) && Array.isArray(value.prs) && value.prs.every(isPrShape)
  );
}

export function readRecord(path: string): RecordShape {
  const value: unknown = JSON.parse(readFileSync(path, "utf8"));

  if (!isRecordShape(value)) {
    throw new Error(`${path}: not a run record the tests can read`);
  }

  return value;
}

export function getRecordPath(outcome: Outcome): string {
  const path = outcome.json.record;

  if (typeof path !== "string") {
    throw new Error(
      `the outcome names no record: ${JSON.stringify(outcome.json)}`,
    );
  }

  return path;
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

  const manifest: unknown = JSON.parse(text);

  if (!isJson(manifest) || typeof manifest.version !== "string") {
    throw new Error("review/package.json has no version");
  }

  return manifest.version;
}

export const SHA_A = "a".repeat(40);
export const SHA_B = "b".repeat(40);

const CHECK_IDS: Record<string, string[]> = {
  correctness: ["tests", "library-docs", "naming"],
  typeSafety: ["skill"],
  comments: ["skill"],
};

export type WorkflowStage = Json & { key: string };

function makeStage(key: string): WorkflowStage {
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

export type WorkflowPr = {
  number: number;
  headSha: string;
  base: string;
  brief: Json;
  stages: WorkflowStage[];
  notes: string[];
  naming?: Json;
};

export type WorkflowRecord = {
  version: string;
  plugin: string;
  path: "workflow";
  prs: WorkflowPr[];
};

// A fixture for PRs 1 and 2, mirroring the run record the pr-review-stages
// workflow returns.
export function makeWorkflowRecord(): WorkflowRecord {
  return {
    version: "1.0.0",
    plugin: readPluginVersion(),
    path: "workflow",
    prs: [
      { number: 1, headSha: SHA_A },
      { number: 2, headSha: SHA_B },
    ].map(({ number, headSha }) => ({
      number,
      headSha,
      base: "main",
      brief: { status: "reported", source: "investigate", attested: "script" },
      stages: Object.keys(CHECK_IDS).map(makeStage),
      notes: [`PR ${number}: a note`],
    })),
  };
}
