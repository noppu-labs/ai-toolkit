#!/usr/bin/env node

// Read what a workflow returned from the task output file the harness writes,
// since the notification that carries it is cut at about 8 KB, and keep the
// run record it returned: write it, amend it, or mark a run that skipped the
// workflow (schema: references/run-record.schema.json). One JSON object
// on stdout; exit 0 on success, 1 when it refuses or fails with
// { "ok": false, "reason": "...", "detail": "..." }.
//
// Usage:
//   node workflow-result.mjs read <output-file> --dir <dir> [--record <path>]
//                               [--keep] [--candidates <pr>=<file>]...
//   node workflow-result.mjs amend <record> first-pass|stage|note <pr> ...
//     (a note of - alone is read from standard input)
//   node workflow-result.mjs by-hand --record <path> --pr <number>:<headSha>

import { Refusal, refuse } from "./lib/workflow-result/refusal.mjs";
import { runAmend } from "./lib/workflow-result/run-amend.mjs";
import { runByHand } from "./lib/workflow-result/run-by-hand.mjs";
import { runRead } from "./lib/workflow-result/run-read.mjs";
import { USAGE } from "./lib/workflow-result/usage.mjs";

const COMMANDS = new Map([
  ["read", runRead],
  ["amend", runAmend],
  ["by-hand", runByHand],
]);

function run(argv) {
  const [name, ...args] = argv;
  const command = COMMANDS.get(name);

  if (command === undefined) {
    refuse("usage", USAGE);
  }

  return command(args);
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
