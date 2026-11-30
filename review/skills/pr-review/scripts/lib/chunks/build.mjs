import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SAFE_GIT } from "../head-setup/constants.mjs";
import { refuse } from "../head-setup/context.mjs";
import { compare } from "../sort.mjs";

export const REF_PREFIX = "refs/pr-review-chunks";

// A commit message names this many files of each other chunk, and counts the
// rest: the tree already holds them all.
const LISTED = 20;

// Every call that writes runs with hooks off: `core.hooksPath` can point at
// files the pull request changes, and git runs `post-index-change` on each
// index write and `reference-transaction` on each ref.
function write(git, args, options) {
  return git.text([...SAFE_GIT, ...args], options);
}

// The chunk commits belong to nobody, and a fixed identity with the head's own
// date gives the same commits on every run. `log.showSignature` would put the
// signature check in front of the date.
function makeIdentity(git, head) {
  const seconds = git
    .text(["show", "-s", "--no-show-signature", "--format=%ct", head])
    .trim();

  if (!/^\d+$/.test(seconds)) {
    refuse("bad-date", `the commit date of ${head} reads as ${seconds}`);
  }

  const date = `@${seconds} +0000`;
  const who = { NAME: "pr-review", EMAIL: "pr-review@example.invalid" };

  return Object.fromEntries(
    ["AUTHOR", "COMMITTER"].flatMap((role) => [
      [`GIT_${role}_NAME`, who.NAME],
      [`GIT_${role}_EMAIL`, who.EMAIL],
      [`GIT_${role}_DATE`, date],
    ]),
  );
}

// What each changed path is at the base, by path: its mode and object, with
// mode 000000 for a path the base does not have. With -z a record is
// `:oldmode newmode oldobject newobject status NUL path NUL`.
function readBaseEntries(git, base, head) {
  const fields = git
    .text([
      "diff-tree",
      "-r",
      "-z",
      "--raw",
      "--no-renames",
      "--no-abbrev",
      base,
      head,
    ])
    .split("\0");
  const entries = new Map();

  for (let index = 0; index + 1 < fields.length; index += 2) {
    const [mode, , object] = fields[index].slice(1).split(" ");

    entries.set(fields[index + 1], { mode, object });
  }

  return entries;
}

// One `update-index --index-info` line per path: the base's entry, or mode 0,
// which removes a path the base does not have.
function makeIndexInfo(paths, entries) {
  return paths
    .map((path) => {
      const { mode, object } = entries.get(path);

      return `${mode === "000000" ? "0" : mode} ${object}\t${path}\0`;
    })
    .join("");
}

function listOthers(chunks, chunk) {
  return chunks
    .filter((other) => other !== chunk)
    .flatMap((other) => [
      `Chunk ${other.index}:`,
      ...other.files
        .slice(0, LISTED)
        .map((path) => `  ${JSON.stringify(path)}`),
      ...(other.files.length > LISTED
        ? [`  and ${other.files.length - LISTED} more`]
        : []),
    ]);
}

function makeMessage(chunks, chunk) {
  return [
    `pr-review: chunk ${chunk.index} of ${chunks.length}`,
    "",
    "This commit is one part of a larger change, split so that each part can be",
    "reviewed by itself. It is not a commit of the pull request. Its tree is the",
    "whole change. The files of its other chunks, named below, belong to the same",
    "change and are reviewed there: they are already in this tree and in its",
    "parent, as the change leaves them.",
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

// One transaction, so the refs of a head change together or not at all.
function updateRefs(git, commands) {
  if (commands.length > 0) {
    write(git, ["update-ref", "--stdin"], {
      input: commands.map((command) => `${command}\n`).join(""),
    });
  }
}

export function dropChunks(git, head) {
  const refs = chunkRefs(git, head);

  updateRefs(
    git,
    refs.map((ref) => `delete ${ref}`),
  );

  return refs;
}

// The message goes in on stdin, where its length has no limit.
function commitTree(git, tree, parent, message, env) {
  return write(git, ["commit-tree", tree, "-p", parent, "-F", "-"], {
    env,
    input: message,
  }).trim();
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
    .sort(compare);
}

// A chunk's base is the head's tree with the chunk's own files as they are at
// `base`, and its head is the head's tree. So the range from one to the other
// is the chunk alone, while everything the rest of the change adds is there to
// read.
function commitChunk(git, plan, chunk, state) {
  const env = { GIT_INDEX_FILE: state.index };

  write(git, ["read-tree", plan.head], { env });
  write(git, ["update-index", "-z", "--index-info"], {
    env,
    input: makeIndexInfo(chunk.files, state.entries),
  });

  // In a partial clone a plain write-tree would fetch every blob of the tree.
  const without = write(git, ["write-tree", "--missing-ok"], { env }).trim();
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
    [...chunk.files].sort(compare).join("\0")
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
      entries: readBaseEntries(git, plan.base, plan.head),
      headTree: git.text(["rev-parse", `${plan.head}^{tree}`]).trim(),
    };
    const built = plan.chunks.map((chunk) =>
      commitChunk(git, plan, chunk, state),
    );

    const chunks = built.map((chunk) => ({
      ...chunk,
      ref: `${REF_PREFIX}/${plan.head}/${chunk.index}`,
    }));
    const kept = new Set(chunks.map((chunk) => chunk.ref));

    updateRefs(git, [
      ...chunks.map((chunk) => `update ${chunk.ref} ${chunk.head}`),
      ...chunkRefs(git, plan.head)
        .filter((ref) => !kept.has(ref))
        .map((ref) => `delete ${ref}`),
    ]);

    return chunks;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
