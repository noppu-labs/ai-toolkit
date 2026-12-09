import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterAll } from "vitest";
import { makeSandbox, type Sandbox } from "../review-test-git.ts";

export const script: string = join(
  import.meta.dirname,
  "..",
  "..",
  "review",
  "skills",
  "pr-review",
  "scripts",
  "added-functions.mjs",
);

export type Candidate = {
  path: string;
  line: number;
  name: string;
  language: string;
  kind: string;
  returnType: string | null;
  signature: string;
};
export type Result = {
  ok: boolean;
  reason?: string;
  detail?: string;
  base?: string;
  head?: string;
  count?: number;
  candidates?: Candidate[];
};
export type Outcome = {
  status: number | null;
  stdout: string;
  json: Result;
  stderr: string;
};
export type Files = Record<string, string>;

const IDENTITY: readonly string[] = [
  "-c",
  "user.name=t",
  "-c",
  "user.email=t@example.com",
];

const sandboxRoot: Sandbox = makeSandbox("review-added-functions-");
let counter = 0;

// Each test file calls this once at module level.
export function registerSandbox(): void {
  afterAll(() => {
    sandboxRoot.dispose();
  });
}

export function git(cwd: string, ...args: string[]): string {
  return sandboxRoot.git(cwd, ...args);
}

export function write(cwd: string, path: string, content: string): void {
  mkdirSync(dirname(join(cwd, path)), { recursive: true });
  writeFileSync(join(cwd, path), content);
}

export function read(cwd: string, path: string): string {
  return readFileSync(join(cwd, path), "utf8");
}

export function move(cwd: string, from: string, to: string): void {
  mkdirSync(dirname(join(cwd, to)), { recursive: true });
  renameSync(join(cwd, from), join(cwd, to));
}

export function commit(cwd: string, files: Files = {}): string {
  for (const [path, content] of Object.entries(files)) {
    write(cwd, path, content);
  }

  git(cwd, "add", "-f", "-A");
  git(cwd, ...IDENTITY, "commit", "-q", "--allow-empty", "-m", "change");

  return git(cwd, "rev-parse", "HEAD");
}

export function makeRepo(files: Files = {}): string {
  counter += 1;

  const dir = join(sandboxRoot.root, `repo-${counter}`);

  mkdirSync(dir);
  git(dir, "init", "-q", "-b", "main");
  commit(dir, { "notes.txt": "x\n", ...files });

  return dir;
}

export function makeDir(label: string): string {
  return sandboxRoot.makeDir(label);
}

// Builds a repository whose `main` holds `base` and whose `feature` branch then
// commits `change`; returns the two commits.
export function makeChange(
  base: Files,
  change: (cwd: string) => Files | undefined,
): { cwd: string; base: string; head: string } {
  const cwd = makeRepo(base);
  const baseSha = git(cwd, "rev-parse", "HEAD");

  git(cwd, "switch", "-q", "-c", "feature");

  const head = commit(cwd, change(cwd) ?? {});

  return { cwd, base: baseSha, head };
}

export function run(cwd: string, ...args: string[]): Outcome {
  sandboxRoot.assertInside(cwd);

  const result = spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: "utf8",
    env: sandboxRoot.env(),
    maxBuffer: 64 * 1024 * 1024,
  });
  let json: Result = { ok: false, reason: "no-json" };

  try {
    json = JSON.parse(result.stdout) as Result;
  } catch {
    // The caller sees `no-json` and the raw stderr.
  }

  return {
    status: result.status,
    stdout: result.stdout,
    json,
    stderr: result.stderr,
  };
}

export function getCandidates(outcome: Outcome): Candidate[] {
  if (!outcome.json.ok || outcome.json.candidates === undefined) {
    throw new Error(
      `no candidates: ${JSON.stringify(outcome.json)} ${outcome.stderr}`,
    );
  }

  return outcome.json.candidates;
}
