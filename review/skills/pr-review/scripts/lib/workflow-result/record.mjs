import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";
import { Refusal, refuse } from "./refusal.mjs";

// The run record's format version; run-record.schema.json says when each part
// is raised.
export const RECORD_VERSION = "1.0.0";

export const FIRST_PASSES = ["code-review", "correctness-review"];
export const FIRST_PASS_LEVELS = ["high", "xhigh"];
export const FIRST_PASS_STATUSES = ["reported", "not_reported"];

const PR_NUMBER = /^[1-9][0-9]*$/;
const HEAD_SHA = /^[0-9a-f]{40}$/;

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parsePositiveInteger(text, what) {
  if (!PR_NUMBER.test(text)) {
    refuse("bad-value", `${what} must be a positive integer, got ${text}`);
  }

  return Number(text);
}

export function parseHeadSha(text) {
  if (!HEAD_SHA.test(text)) {
    refuse("bad-value", `headSha must be 40 lowercase hex digits, got ${text}`);
  }

  return text;
}

// A path that is a directory can never be written as a file; refuse it before
// anything else is.
export function refuseDirectory(path) {
  try {
    if (statSync(path).isDirectory()) {
      refuse("bad-value", `${path} is a directory, not a file`);
    }
  } catch (error) {
    if (error instanceof Refusal) {
      throw error;
    }
  }
}

// Create the file and never open one that is there, a symbolic link included;
// a stale file left at the name by an earlier run is removed once and the
// write tried again.
function writeExclusive(path, text) {
  try {
    writeFileSync(path, text, { flag: "wx" });
  } catch (error) {
    if (error.code !== "EEXIST") {
      throw error;
    }

    rmSync(path, { force: true });
    writeFileSync(path, text, { flag: "wx" });
  }
}

// Write a file whole: a temporary file beside the target, renamed over it, so
// a reader sees the old file or the new one and never half of either, and a
// symbolic link at the target is replaced, never written through.
export function writeFileWhole(path, text) {
  const temporary = `${path}.${process.pid}.tmp`;

  mkdirSync(dirname(path), { recursive: true });

  try {
    writeExclusive(temporary, text);
    renameSync(temporary, path);
  } catch (error) {
    rmSync(temporary, { force: true });

    throw error;
  }
}

export function writeRecord(path, record) {
  writeFileWhole(path, `${JSON.stringify(record, null, 2)}\n`);
}

function parseRecord(path) {
  try {
    const value = JSON.parse(readFileSync(path, "utf8"));

    return isObject(value) && Array.isArray(value.prs) ? value : null;
  } catch {
    return null;
  }
}

// Whether the file at the path parses as a run record.
export function isRunRecord(path) {
  return parseRecord(path) !== null;
}

// The record an earlier read wrote. `record` is null when there is none to
// carry over, and `unreadable` tells a file that is there but is no run record
// from no file at all.
export function loadExistingRecord(path) {
  const record = parseRecord(path);

  return { record, unreadable: record === null && existsSync(path) };
}

export function loadRecord(path) {
  const record = parseRecord(path);

  if (record === null) {
    refuse("no-record", `${path} is missing or holds no run record`);
  }

  return record;
}

// What a record must hold for it to be written and carried: a list of PR
// objects, each with a list of stages when it has any. The detail names what
// is wrong, or is null.
export function describeRecordProblem(record) {
  if (!Array.isArray(record.prs)) {
    return "the record's prs is not a list";
  }

  const bad = record.prs.find(
    (pr) =>
      !isObject(pr) || (pr.stages !== undefined && !Array.isArray(pr.stages)),
  );

  return bad === undefined
    ? null
    : "a PR in the record is not an object with a list of stages";
}

function carryPr(pr, earlier) {
  const carried = { ...pr };

  if (
    isObject(earlier.firstPass) &&
    earlier.firstPass.attested === "orchestrator"
  ) {
    carried.firstPass = earlier.firstPass;
  }

  const byHand = (earlier.stages ?? []).filter((stage) => stage.by === "hand");

  if (pr.stages !== undefined) {
    carried.stages = pr.stages.map(
      (stage) => byHand.find((kept) => kept.key === stage.key) ?? stage,
    );
  }

  const notes = (earlier.orchestratorNotes ?? []).filter(
    (note) => note.attested === "orchestrator",
  );

  if (notes.length > 0) {
    carried.orchestratorNotes = [...(pr.orchestratorNotes ?? []), ...notes];
  }

  return carried;
}

// A new workflow record, with what the orchestrator amended in the record
// already on disk kept for the PRs the new one also covers at the same head:
// an amendment describes a review of one commit. A PR whose earlier
// amendments cannot be carried keeps its new form and is named in `warnings`,
// so it never costs the other PRs theirs.
export function carryAmendments(record, earlier) {
  const warnings = [];

  if (earlier === null) {
    return { record, warnings };
  }

  const prs = record.prs.map((pr) => {
    const before = earlier.prs.find(
      (item) => item?.number === pr.number && item.headSha === pr.headSha,
    );

    if (!isObject(before)) {
      return pr;
    }

    try {
      return carryPr(pr, before);
    } catch (error) {
      warnings.push(
        `PR ${pr.number}: earlier amendments not carried over: ${error.message}`,
      );

      return pr;
    }
  });

  return { record: { ...record, prs }, warnings };
}

function findPr(record, number) {
  const pr = record.prs.find((item) => item?.number === number);

  if (pr === undefined) {
    refuse("unknown-pr", `the record holds no PR ${number}`);
  }

  return pr;
}

export function amendFirstPass(record, number, firstPass) {
  findPr(record, number).firstPass = {
    ...firstPass,
    attested: "orchestrator",
  };
}

export function amendStage(record, number, key) {
  const pr = findPr(record, number);
  const index = (pr.stages ?? []).findIndex((stage) => stage.key === key);

  if (index === -1) {
    refuse("unknown-stage", `PR ${number} holds no stage ${key}`);
  }

  pr.stages[index] = {
    key,
    status: "reported",
    by: "hand",
    attested: "orchestrator",
    findings: null,
    anchors: [],
    checks: (pr.stages[index].checks ?? []).map((check) => ({
      id: check.id,
      status: "not_reported",
      detail: "",
      attested: "orchestrator",
    })),
    validated: [],
    skipped: [],
  };
}

export function amendNote(record, number, text) {
  const pr = findPr(record, number);

  pr.orchestratorNotes = [
    ...(pr.orchestratorNotes ?? []),
    { text, attested: "orchestrator" },
  ];
}
