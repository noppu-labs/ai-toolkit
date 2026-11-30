import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterAll } from "vitest";
import { resolveExecutable } from "../resolve-executable.ts";
import { makeSandbox, realGit, type Sandbox } from "../review-test-git.ts";

const scriptsDir = join(
  import.meta.dirname,
  "..",
  "..",
  "review",
  "skills",
  "pr-review",
  "scripts",
);

export const script: string = join(scriptsDir, "pr-chunks.mjs");
export const sizeScript: string = join(scriptsDir, "pr-size.sh");

export type Chunk = {
  index: number;
  lines: number;
  files: string[];
  base?: string;
  head?: string;
  ref?: string;
};
export type Plan = {
  ok: boolean;
  reason?: string;
  detail?: string;
  lines?: number;
  base?: string;
  head?: string;
  split?: boolean;
  ranges?: string[];
  chunks?: Chunk[];
  dropped?: string[];
};
export type Outcome = { status: number | null; json: Plan; stderr: string };
export type Files = Record<string, string>;

const IDENTITY: readonly string[] = [
  "-c",
  "user.name=t",
  "-c",
  "user.email=t@example.com",
];

// Vitest loads this module once per test file, so each file gets its own
// sandbox.
const sandboxRoot: Sandbox = makeSandbox("review-pr-chunks-");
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

// For a call that feeds git bytes on stdin, such as a path no string can hold.
export function gitWithInput(
  cwd: string,
  input: string | Buffer,
  ...args: string[]
): string {
  sandboxRoot.assertInside(cwd);

  const result = spawnSync(realGit, args, {
    cwd,
    input,
    env: sandboxRoot.env(),
  });

  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${String(result.stderr)}`);
  }

  return String(result.stdout).trim();
}

// The path of a tool on PATH, or null when it is not installed.
export function findExecutable(name: string): string | null {
  try {
    return resolveExecutable(name);
  } catch {
    return null;
  }
}

export function makeLines(count: number, prefix = "line"): string {
  return Array.from({ length: count }, (_, i) => `${prefix} ${i}\n`).join("");
}

export function write(cwd: string, path: string, content: string): void {
  mkdirSync(dirname(join(cwd, path)), { recursive: true });
  writeFileSync(join(cwd, path), content);
}

// The identity is passed per commit, so the repository itself has none.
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

export function makeExecutable(cwd: string, path: string): void {
  chmodSync(join(cwd, path), 0o755);
}

export function run(cwd: string, ...args: string[]): Outcome {
  sandboxRoot.assertInside(cwd);

  const result = spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: "utf8",
    env: sandboxRoot.env(),
  });
  let json: Plan = { ok: false, reason: "no-json" };

  try {
    json = JSON.parse(result.stdout) as Plan;
  } catch {
    // The caller sees `no-json` and the raw stderr.
  }

  return { status: result.status, json, stderr: result.stderr };
}

export function getSize(cwd: string, base: string, head: string): number {
  sandboxRoot.assertInside(cwd);

  const result = spawnSync(
    resolveExecutable("bash"),
    [sizeScript, base, head],
    { cwd, encoding: "utf8", env: sandboxRoot.env() },
  );
  const match = /^lines=(\d+) /.exec(result.stdout);

  if (match === null) {
    throw new Error(`pr-size.sh failed: ${result.stderr}`);
  }

  return Number(match[1]);
}

export function getChunks(outcome: Outcome): Chunk[] {
  if (!outcome.json.ok || outcome.json.chunks === undefined) {
    throw new Error(
      `no chunks: ${JSON.stringify(outcome.json)} ${outcome.stderr}`,
    );
  }

  return outcome.json.chunks;
}
