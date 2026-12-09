import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { firstOf, parseArgs } from "./args.mjs";
import {
  amendReport,
  crossCheckRecord,
  parseCandidatesFlags,
} from "./naming.mjs";
import { readResult } from "./read.mjs";
import {
  carryAmendments,
  describeRecordProblem,
  loadExistingRecord,
  refuseDirectory,
  writeRecord,
} from "./record.mjs";
import { refuse } from "./refusal.mjs";
import { USAGE } from "./usage.mjs";

const FLAGS = {
  dir: { repeat: false },
  record: { repeat: false },
  keep: { repeat: false, bare: true },
  candidates: { repeat: true },
};

function parseReadArgs(args) {
  const { positional, named } = parseArgs(args, FLAGS);
  const dir = firstOf(named, "dir");

  if (dir === null || positional.length !== 1) {
    refuse("usage", USAGE);
  }

  const recordPath = firstOf(named, "record") ?? resolve(dir, "run.json");

  return {
    outputFile: positional[0],
    dir: resolve(dir),
    recordPath: resolve(recordPath),
    keep: named.has("keep"),
    candidateFlags: named.get("candidates") ?? [],
  };
}

function describeError(error) {
  return String(error?.message ?? error);
}

// The record to write: with --keep, the new one carries what the orchestrator
// amended in the one already there for the same PRs at the same heads. An
// earlier record that cannot be carried is named in `warnings` and left out.
function carryEarlier(record, recordPath, keep, warnings) {
  if (!keep) {
    return record;
  }

  try {
    return carryAmendments(record, loadExistingRecord(recordPath));
  } catch (error) {
    warnings.push(`earlier record not carried over: ${describeError(error)}`);

    return record;
  }
}

// Write the run record the workflow returned; null when the workflow returned
// none or it could not be written, which is then named in `warnings`: the
// report is already good by then.
function storeRecord({ record, recordPath, keep }, warnings) {
  if (record === null) {
    return null;
  }

  try {
    refuseDirectory(recordPath);

    writeRecord(
      recordPath,
      carryEarlier(
        { ...record, transport: "output-file" },
        recordPath,
        keep,
        warnings,
      ),
    );
  } catch (error) {
    warnings.push(`run record not written: ${describeError(error)}`);

    return null;
  }

  return recordPath;
}

// The report and record with the naming rulings compared with the candidate
// files given. Nothing here may refuse: a value that cannot be used is
// skipped and named in `warnings`.
function compareNaming({ report, record }, candidateFlags) {
  if (candidateFlags.length === 0) {
    return { report, record, warnings: [] };
  }

  if (record === null) {
    return {
      report,
      record,
      warnings: [
        "--candidates was given, but the workflow returned no run record",
      ],
    };
  }

  try {
    const parsed = parseCandidatesFlags(candidateFlags, record);
    const checked = crossCheckRecord(record, parsed.requests);

    return {
      report: amendReport(report, checked.record, parsed.requests),
      record: checked.record,
      warnings: [...parsed.warnings, ...checked.warnings],
    };
  } catch (error) {
    return {
      report,
      record,
      warnings: [`naming check not compared: ${describeError(error)}`],
    };
  }
}

export function runRead(args) {
  const { outputFile, dir, recordPath, keep, candidateFlags } =
    parseReadArgs(args);
  const result = readResult(outputFile);
  const { counts } = result;
  const problem =
    result.record === null ? null : describeRecordProblem(result.record);
  const warnings =
    problem === null ? [] : [`run record not written: ${problem}`];
  const usable = problem === null ? result : { ...result, record: null };
  const compared =
    problem === null
      ? compareNaming(usable, candidateFlags)
      : { report: result.report, record: null, warnings: [] };
  const path = resolve(dir, "report.md");

  mkdirSync(dir, { recursive: true });
  writeFileSync(path, compared.report);

  warnings.push(...compared.warnings);

  return {
    ok: true,
    report: path,
    record: storeRecord(
      { record: compared.record, recordPath, keep },
      warnings,
    ),
    counts,
    warnings,
    bytes: Buffer.byteLength(compared.report),
    transport: "output-file",
  };
}
