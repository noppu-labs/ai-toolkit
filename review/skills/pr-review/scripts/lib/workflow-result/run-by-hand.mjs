import { resolve } from "node:path";
import { firstOf, parseArgs } from "./args.mjs";
import {
  parseHeadSha,
  parsePositiveInteger,
  RECORD_VERSION,
  refuseDirectory,
  writeRecord,
} from "./record.mjs";
import { refuse } from "./refusal.mjs";
import { USAGE } from "./usage.mjs";

const FLAGS = {
  record: { repeat: false },
  transport: { repeat: false },
  pr: { repeat: true },
};

function parsePr(text) {
  const [number, headSha, ...extra] = text.split(":");

  if (headSha === undefined || extra.length > 0) {
    refuse("bad-value", `--pr must be <number>:<headSha>, got ${text}`);
  }

  return {
    number: parsePositiveInteger(number, "pr"),
    headSha: parseHeadSha(headSha),
  };
}

// The record keeps one head per PR, and amend only reads the first entry for a
// number, so a second entry for the same number would be silently ignored.
function refuseRepeatedNumber(prs) {
  const numbers = new Set(prs.map((pr) => pr.number));

  if (numbers.size !== prs.length) {
    refuse("bad-value", "--pr may name each PR number only once");
  }
}

function parseTransport(transport) {
  if (transport !== null && transport !== "notification") {
    refuse("bad-value", `--transport must be notification, got ${transport}`);
  }

  return transport === null ? {} : { transport };
}

// A marker record for a review that did not go through the workflow, so the
// run still leaves a file saying which commits it covered.
export function runByHand(args) {
  const { positional, named } = parseArgs(args, FLAGS);
  const record = firstOf(named, "record");
  const values = named.get("pr") ?? [];

  if (record === null || values.length === 0 || positional.length > 0) {
    refuse("usage", USAGE);
  }

  const prs = values.map(parsePr);

  refuseRepeatedNumber(prs);

  const path = resolve(record);

  refuseDirectory(path);

  writeRecord(path, {
    version: RECORD_VERSION,
    path: "by-hand",
    ...parseTransport(firstOf(named, "transport")),
    prs,
  });

  return { ok: true, record: path };
}
