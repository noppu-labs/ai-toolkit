import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { afterAll } from "vitest";
import { isJson, type Json, parseSchema, type Schema } from "../json-schema.ts";
import { makeSandbox, realGit, type Sandbox } from "../review-test-git.ts";

const reviewDir = join(
  import.meta.dirname,
  "..",
  "..",
  "review",
  "skills",
  "pr-review",
);
export const script = join(reviewDir, "scripts", "install-hints.mjs");
const schemaPath = join(reviewDir, "references", "install-hints.schema.json");

type RunResult = {
  status: number | null;
  stdout: string;
  stderr: string;
};
export type Files = Record<string, string>;

// Vitest loads this module once per test file, so each file gets its own
// sandbox.
export const sandbox: Sandbox = makeSandbox("review-install-hints-");

// Each test file calls this once at module level.
export function registerSandbox(): void {
  afterAll(() => {
    sandbox.dispose();
  });
}

export function git(cwd: string, ...args: string[]): string {
  return sandbox.git(cwd, ...args);
}

export function write(cwd: string, path: string, content: string): void {
  mkdirSync(dirname(join(cwd, path)), { recursive: true });
  writeFileSync(join(cwd, path), content);
}

export function commitFiles(
  cwd: string,
  files: Files,
  links: Files = {},
): string {
  for (const [path, content] of Object.entries(files)) {
    write(cwd, path, content);
  }

  for (const [path, target] of Object.entries(links)) {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    symlinkSync(target, join(cwd, path));
  }

  git(cwd, "add", "-A");
  git(cwd, "commit", "-q", "-m", "change");

  return git(cwd, "rev-parse", "HEAD");
}

export function makeRepo(
  files: Files = {},
  links: Files = {},
): { cwd: string; sha: string } {
  const cwd = sandbox.makeDir("repo");

  git(cwd, "init", "-q", "-b", "main");
  git(cwd, "config", "user.email", "t@example.com");
  git(cwd, "config", "user.name", "t");

  return {
    cwd,
    sha: commitFiles(cwd, { "notes.txt": "x\n", ...files }, links),
  };
}

export function makeBin(executables: string[] = []): string {
  const bin = sandbox.makeDir("bin");

  symlinkSync(realGit, join(bin, "git"));

  for (const name of executables) {
    writeFileSync(join(bin, name), "#!/bin/sh\nexit 0\n");
    chmodSync(join(bin, name), 0o755);
  }

  return bin;
}

export function run(
  cwd: string,
  sha?: string,
  bin: string = makeBin(),
): RunResult {
  const args = sha === undefined ? [script] : [script, sha];
  sandbox.assertInside(cwd);

  const result = spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
    env: { PATH: bin },
  });

  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

function parseOutput(stdout: string): Json {
  const value: unknown = JSON.parse(stdout);

  if (!isJson(value)) {
    throw new Error("install-hints did not print an object");
  }

  return value;
}

export function hintsFor(cwd: string, sha: string, bin?: string): Json {
  const result = run(cwd, sha, bin);

  if (result.status !== 0) {
    throw new Error(`install-hints failed: ${result.stderr}`);
  }

  return parseOutput(result.stdout);
}

export function hints(files: Files, bin?: string, links: Files = {}): Json {
  const { cwd, sha } = makeRepo(files, links);

  return hintsFor(cwd, sha, bin);
}

export function readSchema(): Schema {
  const value: unknown = JSON.parse(readFileSync(schemaPath, "utf8"));

  return parseSchema(value);
}

export function schemaEnum(...path: string[]): unknown[] {
  let schema: Schema | undefined = readSchema();

  for (const key of path) {
    schema = key === "[]" ? schema?.items : schema?.properties?.[key];
  }

  return schema?.enum ?? [];
}

export const lockfileCases: [string, Files, string, string, string][] = [
  ["composer.lock", {}, "composer", "composer install", "composer"],
  ["package-lock.json", {}, "npm", "npm ci", "npm"],
  ["pnpm-lock.yaml", {}, "pnpm", "pnpm install --frozen-lockfile", "pnpm"],
  ["yarn.lock", {}, "yarn", "yarn install --frozen-lockfile", "yarn"],
  [
    "yarn.lock",
    { ".yarnrc.yml": "nodeLinker: node-modules\n" },
    "yarn",
    "yarn install --immutable",
    "yarn",
  ],
  ["bun.lock", {}, "bun", "bun install --frozen-lockfile", "bun"],
  ["bun.lockb", {}, "bun", "bun install --frozen-lockfile", "bun"],
  ["uv.lock", {}, "uv", "uv sync --locked", "uv"],
  ["poetry.lock", {}, "poetry", "poetry install", "poetry"],
  ["Gemfile.lock", {}, "bundler", "bundle install", "bundle"],
  ["go.sum", {}, "go", "go mod download", "go"],
];
