#!/usr/bin/env node

// List the functions and methods a change adds, so that a review stage can
// rule on each one. Reads `git diff -U0 <BASE>...<HEAD>` and matches
// declarations on the added lines of PHP, TypeScript, JavaScript and Python
// files; it lists, and never judges a name. One JSON object on stdout; exit 0
// with { "ok": true, "base", "head", "count", "candidates": [...] }, 1 when it
// refuses or fails with { "ok": false, "reason": "...", "detail": "..." }. The
// object opens on one line and each candidate takes one line after it, so a
// reader can page through a long list; it is still one JSON document. With
// --out the full document goes to the file (its parent directory is created)
// and stdout is only { "ok": true, "count", "out" }, `out` being the path as
// given; a refusal or failure still prints the refusal object.
//
// Usage (run anywhere inside the working tree):
//   node added-functions.mjs <BASE> <HEAD> [--out <file>]
//
// Each candidate is { path, line, name, language, kind, returnType, signature }
// sorted by path and then line; `line` is the line in HEAD where the
// declaration starts. A call or a control statement is not listed; a
// constructor, a magic method and a test helper are. Nothing is written to the
// repository.

import {
  lstatSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";
import { readAddedLines } from "./lib/added-functions/diff.mjs";
import {
  findCandidates,
  getLanguage,
} from "./lib/added-functions/signatures.mjs";
import { makeContext, Refusal, refuse } from "./lib/head-setup/context.mjs";

const USAGE = "usage: added-functions.mjs <BASE> <HEAD> [--out <file>]";

function readArguments(argv) {
  const refs = [];
  let out = null;

  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--out" && out === null && index + 1 < argv.length) {
      out = argv[index + 1];
      index += 1;
    } else if (argv[index].startsWith("--")) {
      refuse("usage", USAGE);
    } else {
      refs.push(argv[index]);
    }
  }

  if (refs.length !== 2) {
    refuse("usage", USAGE);
  }

  return { base: refs[0], head: refs[1], out };
}

function resolveCommit(git, ref) {
  const result = ref.startsWith("-")
    ? { status: 1 }
    : git.run(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);

  if (result.status !== 0) {
    refuse("bad-ref", `${ref} is not a commit in this clone`);
  }

  return result.stdout.trim();
}

function readPatch(git, base, head) {
  const result = git.run([
    "-c",
    "core.quotePath=false",
    "diff",
    "-U0",
    "--inter-hunk-context=0",
    "--find-renames",
    "--no-relative",
    "--no-color",
    "--no-ext-diff",
    "--no-textconv",
    "--src-prefix=a/",
    "--dst-prefix=b/",
    `${base}...${head}`,
  ]);

  if (result.status !== 0) {
    refuse("git-failed", result.stderr.trim() || "git diff failed");
  }

  return result.stdout;
}

// The lines of a file at the head, or null when git cannot show it.
function makeHeadReader(git, head, path) {
  return () => {
    const result = git.run(["show", `${head}:${path}`]);

    return result.status === 0 ? result.stdout.split("\n") : null;
  };
}

function compareCandidates(a, b) {
  if (a.path !== b.path) {
    return a.path < b.path ? -1 : 1;
  }

  return a.line - b.line;
}

function listCandidates(git, head, patch) {
  const candidates = [];

  for (const { path, added } of readAddedLines(patch)) {
    const language = getLanguage(path);

    if (language !== null) {
      candidates.push(
        ...findCandidates(
          path,
          language,
          added,
          makeHeadReader(git, head, path),
        ),
      );
    }
  }

  return candidates.sort(compareCandidates);
}

// One JSON document: the opening keys on the first line, then one compact
// candidate per line.
function formatResult({ ok, base, head, count, candidates }) {
  const opening = JSON.stringify({ ok, base, head, count }).slice(0, -1);
  const lines = candidates.map((candidate) => JSON.stringify(candidate));

  return `${opening},"candidates":[\n${lines.join(",\n")}${lines.length > 0 ? "\n" : ""}]}\n`;
}

function run(argv) {
  const { base, head, out } = readArguments(argv);
  const { git } = makeContext();
  const baseSha = resolveCommit(git, base);
  const headSha = resolveCommit(git, head);
  const patch = readPatch(git, baseSha, headSha);
  const candidates = listCandidates(git, headSha, patch);
  const result = { ok: true, base, head, count: candidates.length, candidates };

  if (out !== null) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, formatResult(result));
  }

  return result;
}

// The path after `--out`, read apart from the argument checks so that a refusal
// can still clear it.
function findOutPath(argv) {
  const index = argv.indexOf("--out");

  return index !== -1 && index + 1 < argv.length ? argv[index + 1] : null;
}

// The shape formatResult writes. A refusal is never written to --out, so only
// a successful document counts.
function isResultDocument(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    value.ok === true &&
    typeof value.base === "string" &&
    typeof value.head === "string" &&
    typeof value.count === "number" &&
    Array.isArray(value.candidates)
  );
}

// A refused or failed run leaves no result document from an earlier run
// behind. Anything else at that path is not this script's to delete: a
// directory, a symlink, an unparseable file or JSON of another shape. A
// missing file is fine.
function removeStaleOut(out) {
  try {
    if (out !== null && lstatSync(out).isFile()) {
      if (isResultDocument(JSON.parse(readFileSync(out, "utf8")))) {
        rmSync(out, { force: true });
      }
    }
  } catch {
    // Nothing at that path, not JSON, or it cannot be removed: the refusal
    // still prints.
  }
}

function formatOutput(result, out) {
  if (!result.ok) {
    return `${JSON.stringify(result, null, 2)}\n`;
  }

  return out === null
    ? formatResult(result)
    : `${JSON.stringify({ ok: true, count: result.count, out })}\n`;
}

function main() {
  const argv = process.argv.slice(2);
  let result = null;

  try {
    result = run(argv);
  } catch (error) {
    removeStaleOut(findOutPath(argv));

    result =
      error instanceof Refusal
        ? { ok: false, reason: error.reason, detail: error.message }
        : {
            ok: false,
            reason: "error",
            detail: String(error?.message ?? error),
          };
  }

  process.stdout.write(formatOutput(result, findOutPath(argv)));

  return result.ok ? 0 : 1;
}

process.exitCode = main();
