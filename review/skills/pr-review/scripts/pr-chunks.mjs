#!/usr/bin/env node

// Split a change that is too large for one review into chunks of whole files,
// so that each chunk can be reviewed as the range from its `base` to its
// `head`. Every chunk's head has the tree of the whole change, and its base
// lacks only that chunk's files. One JSON object on stdout; exit 0 on success,
// 1 when it refuses or fails with { "ok": false, "reason": "...", "detail": "..." }.
//
// Usage (run anywhere inside the working tree):
//   node pr-chunks.mjs plan <BASE> <HEAD>
//   node pr-chunks.mjs build <BASE> <HEAD>
//   node pr-chunks.mjs drop <HEAD>
//
// `plan` only reads. `build` writes commit objects and one ref per chunk under
// refs/pr-review-chunks/<head sha>/, and `drop` removes those refs. None of
// them touches a branch, the index or the working tree. Lines are counted as
// pr-size.sh counts them, from the merge base of the two commits.

import { buildChunks, dropChunks } from "./lib/chunks/build.mjs";
import { readChanges } from "./lib/chunks/changes.mjs";
import { planChunks } from "./lib/chunks/plan.mjs";
import { makeContext, Refusal, refuse } from "./lib/head-setup/context.mjs";

const USAGE = [
  "usage: pr-chunks.mjs plan <BASE> <HEAD>",
  "       pr-chunks.mjs build <BASE> <HEAD>",
  "       pr-chunks.mjs drop <HEAD>",
].join("\n");

function resolveCommit(git, ref) {
  const result = ref.startsWith("-")
    ? { status: 1 }
    : git.run(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);

  if (result.status !== 0) {
    refuse("bad-ref", `${ref} is not a commit in this clone`);
  }

  return result.stdout.trim();
}

function resolveRange(git, baseRef, headRef) {
  const head = resolveCommit(git, headRef);
  const merge = git.run(["merge-base", resolveCommit(git, baseRef), head]);

  if (merge.status !== 0) {
    refuse("no-merge-base", `${baseRef} and ${headRef} share no history`);
  }

  return { base: merge.stdout.trim(), head };
}

// A chunk lists every path it touches, the old path of a rename included.
function readPlan(git, baseRef, headRef) {
  const { base, head } = resolveRange(git, baseRef, headRef);
  const changes = readChanges(git, base, head);
  const byPath = new Map(changes.map((change) => [change.path, change]));
  const planned = planChunks(changes);
  const chunks = planned.map((chunk, index) => ({
    index: index + 1,
    lines: chunk.lines,
    files: chunk.files.flatMap((path) => byPath.get(path).paths),
  }));

  const split = chunks.length > 1;

  // git's output is read as UTF-8, and a path that is not UTF-8 comes out
  // changed, so the script could not name that file to git again.
  if (
    split &&
    changes.some((change) => change.paths.join("").includes("\uFFFD"))
  ) {
    refuse("unreadable-path", "a changed path is not valid UTF-8");
  }

  return {
    lines: changes.reduce((sum, change) => sum + change.lines, 0),
    base,
    head,
    split,
    chunks: split ? chunks : [],
  };
}

function runPlan(git, args) {
  if (args.length !== 2) {
    refuse("usage", USAGE);
  }

  return { ok: true, ...readPlan(git, args[0], args[1]) };
}

// `ranges` comes before the chunks and their file lists, so a reader that
// shows only the start of a long output still has every range.
function runBuild(git, args) {
  const { chunks: planned, ...result } = runPlan(git, args);
  const chunks = result.split
    ? buildChunks(git, { ...result, chunks: planned })
    : [];

  return {
    ...result,
    ranges: chunks.map((chunk) => `${chunk.base}...${chunk.head}`),
    chunks,
  };
}

function runDrop(git, args) {
  if (args.length !== 1) {
    refuse("usage", USAGE);
  }

  return { ok: true, dropped: dropChunks(git, resolveCommit(git, args[0])) };
}

const COMMANDS = new Map([
  ["plan", runPlan],
  ["build", runBuild],
  ["drop", runDrop],
]);

function run(argv) {
  const [name, ...args] = argv;
  const command = COMMANDS.get(name);

  if (command === undefined) {
    refuse("usage", USAGE);
  }

  return command(makeContext().git, args);
}

function main() {
  let result = null;

  try {
    result = run(process.argv.slice(2));
  } catch (error) {
    result =
      error instanceof Refusal
        ? { ok: false, reason: error.reason, detail: error.message }
        : {
            ok: false,
            reason: "error",
            detail: String(error?.message ?? error),
          };
  }

  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);

  return result.ok ? 0 : 1;
}

process.exitCode = main();
