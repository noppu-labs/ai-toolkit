import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SAFE_GIT } from "../head-setup/constants.mjs";
import { refuse } from "../head-setup/context.mjs";

export const REF_PREFIX = "refs/pr-review-chunks";

// The chunk commits belong to nobody, and a fixed identity with the head's own
// date gives the same commits on every run.
function makeIdentity(git, head) {
  const date = `@${git.text(["show", "-s", "--format=%ct", head]).trim()} +0000`;
  const who = { NAME: "pr-review", EMAIL: "pr-review@example.invalid" };

  return Object.fromEntries(
    ["AUTHOR", "COMMITTER"].flatMap((role) => [
      [`GIT_${role}_NAME`, who.NAME],
      [`GIT_${role}_EMAIL`, who.EMAIL],
      [`GIT_${role}_DATE`, date],
    ]),
  );
}

// Every blob, link and submodule of a commit's tree, by path.
function readTree(git, commit) {
  const entries = new Map();

  for (const record of git.text(["ls-tree", "-r", "-z", commit]).split("\0")) {
    const tab = record.indexOf("\t");

    if (tab !== -1) {
      const [mode, , object] = record.slice(0, tab).split(" ");

      entries.set(record.slice(tab + 1), { mode, object });
    }
  }

  return entries;
}

// One `update-index --index-info` line per path: the base's entry, or mode 0,
// which removes a path the base does not have.
function makeIndexInfo(paths, tree, base) {
  const absent = "0".repeat(base.length);

  return paths
    .map((path) => {
      const entry = tree.get(path);

      return entry === undefined
        ? `0 ${absent}\t${path}\0`
        : `${entry.mode} ${entry.object}\t${path}\0`;
    })
    .join("");
}

function listOthers(chunks, chunk) {
  return chunks
    .filter((other) => other !== chunk)
    .flatMap((other) => [
      `Chunk ${other.index}:`,
      ...other.files.map((path) => `  ${JSON.stringify(path)}`),
    ]);
}

function makeMessage(chunks, chunk) {
  return [
    `pr-review: chunk ${chunk.index} of ${chunks.length}`,
    "",
    "This commit is one part of a larger change, split so that each part can be",
    "reviewed by itself. It is not a commit of the pull request. Its tree is the",
    "whole change. The files below belong to the same change and are reviewed in",
    "its other chunks: they are already in this tree and in its parent, as the",
    "change leaves them.",
    "",
    ...listOthers(chunks, chunk),
  ].join("\n");
}

export function chunkRefs(git, head) {
  const out = git.text([
    "for-each-ref",
    "--format=%(refname)",
    `${REF_PREFIX}/${head}/`,
  ]);

  return out.split("\n").filter((ref) => ref !== "");
}

// A repository's `reference-transaction` hook would run on every ref this
// script writes or removes, and `core.hooksPath` can point at files the pull
// request changes, so the hooks are off for these calls.
function updateRef(git, args) {
  git.text([...SAFE_GIT, "update-ref", ...args]);
}

export function dropChunks(git, head) {
  const refs = chunkRefs(git, head);

  for (const ref of refs) {
    updateRef(git, ["-d", ref]);
  }

  return refs;
}

// The message lists the other chunks' files, which can be longer than one
// argument may be, so git reads it from stdin.
function commitTree(git, tree, parent, message, env) {
  return git
    .text(["commit-tree", tree, "-p", parent, "-F", "-"], {
      env,
      input: message,
    })
    .trim();
}

function listDiffering(git, base, head) {
  const out = git.text([
    "diff",
    "--name-only",
    "--no-renames",
    "-z",
    base,
    head,
  ]);

  return out
    .split("\0")
    .filter((path) => path !== "")
    .sort();
}

// A chunk's base is the head's tree with the chunk's own files as they are at
// `base`, and its head is the head's tree. So the range from one to the other
// is the chunk alone, while everything the rest of the change adds is there to
// read.
function commitChunk(git, plan, chunk, state) {
  const env = { GIT_INDEX_FILE: state.index };

  git.text(["read-tree", plan.head], { env });
  git.text(["update-index", "-z", "--index-info"], {
    env,
    input: makeIndexInfo(chunk.files, state.baseTree, plan.base),
  });

  const without = git.text(["write-tree"], { env }).trim();
  const base = commitTree(
    git,
    without,
    plan.base,
    `pr-review: the change without chunk ${chunk.index}`,
    state.identity,
  );
  const head = commitTree(
    git,
    state.headTree,
    base,
    makeMessage(plan.chunks, chunk),
    state.identity,
  );

  if (
    listDiffering(git, base, head).join("\0") !==
    [...chunk.files].sort().join("\0")
  ) {
    refuse("chunk-mismatch", `chunk ${chunk.index} does not hold its files`);
  }

  return { ...chunk, base, head };
}

// Builds two commits per chunk in a temporary index: the branch, the real
// index and the working tree are never touched. Nothing is kept unless every
// chunk holds exactly its own files.
export function buildChunks(git, plan) {
  const scratch = mkdtempSync(join(tmpdir(), "pr-review-chunks-"));

  try {
    const state = {
      index: join(scratch, "index"),
      identity: makeIdentity(git, plan.head),
      baseTree: readTree(git, plan.base),
      headTree: git.text(["rev-parse", `${plan.head}^{tree}`]).trim(),
    };
    const built = plan.chunks.map((chunk) =>
      commitChunk(git, plan, chunk, state),
    );

    dropChunks(git, plan.head);

    return built.map((chunk) => {
      const ref = `${REF_PREFIX}/${plan.head}/${chunk.index}`;

      updateRef(git, [ref, chunk.head]);

      return { ...chunk, ref };
    });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
