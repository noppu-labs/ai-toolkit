import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { firstOf, parseArgs } from "./args.mjs";
import {
  amendFirstPass,
  amendNote,
  amendStage,
  FIRST_PASS_LEVELS,
  FIRST_PASS_STATUSES,
  FIRST_PASSES,
  loadRecord,
  parsePositiveInteger,
  writeRecord,
} from "./record.mjs";
import { refuse } from "./refusal.mjs";
import { USAGE } from "./usage.mjs";

function expectOneOf(value, allowed, what) {
  if (!allowed.includes(value)) {
    refuse(
      "bad-value",
      `${what} must be one of ${allowed.join(", ")}, got ${value}`,
    );
  }

  return value;
}

function makeFirstPass([pass, level, status], named) {
  const chunks = firstOf(named, "chunks");

  return {
    pass: expectOneOf(pass, FIRST_PASSES, "pass"),
    level:
      level === "-" ? null : expectOneOf(level, FIRST_PASS_LEVELS, "level"),
    status: expectOneOf(status, FIRST_PASS_STATUSES, "status"),
    ...(chunks === null
      ? {}
      : { chunks: parsePositiveInteger(chunks, "--chunks") }),
  };
}

// The arguments each kind of amendment takes after <record> <kind> <pr>.
const AMENDMENTS = new Map([
  [
    "first-pass",
    {
      count: 3,
      apply: (record, number, rest, named) =>
        amendFirstPass(record, number, makeFirstPass(rest, named)),
    },
  ],
  [
    "stage",
    {
      count: 1,
      apply: (record, number, [key]) => amendStage(record, number, key),
    },
  ],
  [
    "note",
    {
      count: 1,
      apply: (record, number, [text]) => amendNote(record, number, text),
    },
  ],
]);

// The note a here-document feeds, without the newline that ends it: text from
// the pull request reaches the script here and never in a shell command.
function readNoteFromStdin() {
  try {
    return readFileSync(0, "utf8").replace(/\r?\n$/, "");
  } catch (error) {
    return refuse(
      "bad-value",
      `cannot read the note from standard input: ${error.message}`,
    );
  }
}

// A note is free text, so everything after the PR is the note and nothing in
// it is read as a flag; a lone dash means the note is on standard input.
function splitArgs(args) {
  if (args[1] === "note") {
    const words = args.slice(3);

    return {
      positional: [
        ...args.slice(0, 3),
        words.length === 1 && words[0] === "-"
          ? readNoteFromStdin()
          : words.join(" "),
      ],
      named: new Map(),
    };
  }

  return parseArgs(args, { chunks: { repeat: false } });
}

export function runAmend(args) {
  const { positional, named } = splitArgs(args);
  const [recordArg, kind, prArg, ...rest] = positional;
  const amendment = AMENDMENTS.get(kind);

  if (
    amendment === undefined ||
    prArg === undefined ||
    rest.length !== amendment.count ||
    (named.size > 0 && kind !== "first-pass")
  ) {
    refuse("usage", USAGE);
  }

  const path = resolve(recordArg);
  const record = loadRecord(path);

  if (kind === "note" && rest[0].trim() === "") {
    refuse("bad-value", "a note must not be empty");
  }

  amendment.apply(record, parsePositiveInteger(prArg, "pr"), rest, named);
  writeRecord(path, record);

  return { ok: true, record: path };
}
