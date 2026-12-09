import {
  chmodSync,
  existsSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  RECORD_VERSION,
  writeRecord,
} from "../../review/skills/pr-review/scripts/lib/workflow-result/record.mjs";
import type { Json } from "../json-schema.ts";
import { validateRecord } from "../run-record-schema.ts";
import {
  getRecordPath,
  makeDir,
  makeWorkflowRecord,
  type Outcome,
  type PrShape,
  type RecordShape,
  readRecord,
  registerSandbox,
  run,
  runWithInput,
  SHA_A,
  SHA_B,
  wrap,
  writeOutputFile,
} from "./helpers.ts";

registerSandbox();

function prOf(record: RecordShape, number: number): PrShape {
  const pr = record.prs.find((item) => item.number === number);

  if (pr === undefined) {
    throw new Error(`no PR ${number} in the record`);
  }

  return pr;
}

function readInto(label: string): { dir: string; record: string } {
  const dir = makeDir(label);
  const file = writeOutputFile(
    dir,
    wrap({ report: "r", record: makeWorkflowRecord() }),
  );
  const outcome = run(dir, "read", file, "--dir", dir);

  return { dir, record: getRecordPath(outcome) };
}

function amendByHand(dir: string, record: string): void {
  run(
    dir,
    "amend",
    record,
    "first-pass",
    "1",
    "code-review",
    "high",
    "reported",
  );
  run(dir, "amend", record, "stage", "1", "comments");
}

function writeRecordOutput(dir: string): string {
  return writeOutputFile(
    dir,
    wrap({ report: "r", record: makeWorkflowRecord() }),
  );
}

const NOT_WRITTEN = expect.stringMatching(/^run record not written: /);

function readWithoutRecord(
  dir: string,
  out: string,
  ...extra: string[]
): Outcome {
  return run(dir, "read", writeRecordOutput(dir), "--dir", out, ...extra);
}

describe("read", () => {
  it("writes the record to run.json beside the report with its transport", () => {
    const dir = makeDir("read-record");
    const file = writeOutputFile(
      dir,
      wrap({ report: "r", record: makeWorkflowRecord() }),
    );
    const outcome = run(dir, "read", file, "--dir", join(dir, "out"));
    const path = join(dir, "out", "run.json");
    const record = readRecord(path);

    expect(outcome.status).toBe(0);
    expect(outcome.json.record).toBe(path);
    expect(record).toMatchObject({
      ...makeWorkflowRecord(),
      transport: "output-file",
    });
    expect(validateRecord(record)).toEqual([]);
  });

  it("writes the record where --record says, creating its directories", () => {
    const dir = makeDir("read-record-flag");
    const file = writeOutputFile(
      dir,
      wrap({ report: "r", record: makeWorkflowRecord() }),
    );
    const path = join(dir, "x", "y", "z.json");
    const outcome = run(dir, "read", file, "--dir", dir, "--record", path);

    expect(outcome.json.record).toBe(path);
    expect(validateRecord(readRecord(path))).toEqual([]);
    expect(existsSync(join(dir, "run.json"))).toBe(false);
  });

  it("succeeds with a null record and writes none when the result has none", () => {
    const dir = makeDir("read-no-record");
    const file = writeOutputFile(dir, wrap({ report: "r" }));
    const outcome = run(dir, "read", file, "--dir", dir);

    expect(outcome.status).toBe(0);
    expect(outcome.json.record).toBeNull();
    expect(existsSync(join(dir, "run.json"))).toBe(false);
  });

  it("leaves no temporary file beside the record", () => {
    const { dir } = readInto("read-tmp");

    expect(readdirSync(dir).filter((name) => name.endsWith(".tmp"))).toEqual(
      [],
    );
  });

  it("keeps a first pass, a hand stage and a note across a second read", () => {
    const { dir, record } = readInto("read-carry");
    const file = writeOutputFile(
      dir,
      wrap({ report: "r2", record: makeWorkflowRecord() }),
    );

    amendByHand(dir, record);
    run(dir, "amend", record, "note", "1", "ran it by hand");
    run(dir, "amend", record, "note", "2", "other pr");

    const outcome = run(dir, "read", file, "--dir", dir, "--keep");
    const after = prOf(readRecord(record), 1);

    expect(outcome.status).toBe(0);
    expect(after.firstPass).toEqual({
      pass: "code-review",
      level: "high",
      status: "reported",
      attested: "orchestrator",
    });
    expect(
      after.stages?.find((stage) => stage.key === "comments"),
    ).toMatchObject({ by: "hand", attested: "orchestrator" });
    expect(after.stages?.find((stage) => stage.key === "correctness")).toEqual(
      prOf(makeWorkflowRecord(), 1).stages?.[0],
    );
    expect(after.orchestratorNotes).toEqual([
      { text: "ran it by hand", attested: "orchestrator" },
    ]);
    expect(prOf(readRecord(record), 2).orchestratorNotes).toEqual([
      { text: "other pr", attested: "orchestrator" },
    ]);
    expect(validateRecord(readRecord(record))).toEqual([]);
  });

  it("carries amendments only for PRs the new record holds", () => {
    const { dir, record } = readInto("read-carry-prs");
    const fresh = makeWorkflowRecord();
    const file = writeOutputFile(
      dir,
      wrap({
        report: "r",
        record: { ...fresh, prs: fresh.prs.slice(0, 1) },
      }),
    );

    run(dir, "amend", record, "note", "1", "kept");
    run(dir, "amend", record, "note", "2", "dropped");
    run(dir, "read", file, "--dir", dir, "--keep");

    const after = readRecord(record);

    expect(after.prs.length).toBe(1);
    expect(prOf(after, 1).orchestratorNotes).toEqual([
      { text: "kept", attested: "orchestrator" },
    ]);
  });

  it("carries nothing over without --keep, even for the same PR number", () => {
    const { dir, record } = readInto("read-nokeep");
    const file = writeOutputFile(
      dir,
      wrap({ report: "r2", record: makeWorkflowRecord() }),
    );

    amendByHand(dir, record);
    run(dir, "amend", record, "note", "1", "an earlier run's note");

    const outcome = run(dir, "read", file, "--dir", dir);
    const after = prOf(readRecord(record), 1);

    expect(outcome.status).toBe(0);
    expect(after.firstPass).toBeUndefined();
    expect(after.orchestratorNotes).toBeUndefined();
    expect(after.stages?.some((stage) => stage.by === "hand")).toBe(false);
    expect(validateRecord(readRecord(record))).toEqual([]);
  });

  it("carries amendments with --keep only for a PR whose head is unchanged", () => {
    const { dir, record } = readInto("read-keep-head");
    const fresh = makeWorkflowRecord();
    const moved = {
      ...fresh,
      prs: fresh.prs.map((pr, index) =>
        index === 0 ? { ...pr, headSha: "c".repeat(40) } : pr,
      ),
    };

    const file = writeOutputFile(dir, wrap({ report: "r2", record: moved }));

    run(dir, "amend", record, "note", "1", "for the old head");
    run(dir, "amend", record, "note", "2", "for the same head");
    run(dir, "read", file, "--dir", dir, "--keep");

    const after = readRecord(record);

    expect(prOf(after, 1).orchestratorNotes).toBeUndefined();
    expect(prOf(after, 2).orchestratorNotes).toEqual([
      { text: "for the same head", attested: "orchestrator" },
    ]);
  });

  it("refuses --keep given a value as usage", () => {
    const dir = makeDir("read-keep-value");
    const file = writeOutputFile(dir, wrap({ report: "r" }));
    const outcome = run(dir, "read", file, "--dir", dir, "--keep", "yes");

    expect(outcome.json).toMatchObject({ ok: false, reason: "usage" });
  });

  it("writes the report and warns when --record is a directory", () => {
    const dir = makeDir("read-record-dir");
    const out = join(dir, "out");
    const outcome = readWithoutRecord(dir, out, "--record", dir);

    expect(outcome.status).toBe(0);
    expect(outcome.json).toMatchObject({ ok: true, record: null });
    expect(outcome.json.warnings).toEqual([NOT_WRITTEN]);
    expect(readFileSync(join(out, "report.md"), "utf8")).toBe("r");
  });

  it("writes the report and warns when the record path cannot be written", () => {
    const dir = makeDir("read-record-blocked");
    const out = join(dir, "out");
    const blocker = join(dir, "blocker");

    writeFileSync(blocker, "a file, not a directory");

    const outcome = readWithoutRecord(
      dir,
      out,
      "--record",
      join(blocker, "x", "run.json"),
    );

    expect(outcome.status).toBe(0);
    expect(outcome.json).toMatchObject({ ok: true, record: null });
    expect(outcome.json.warnings).toEqual([NOT_WRITTEN]);
    expect(existsSync(join(out, "report.md"))).toBe(true);
  });

  it.each([
    ["prs is not a list", { version: "1.0.0", path: "workflow", prs: "x" }],
    [
      "a PR's stages is not a list",
      {
        ...makeWorkflowRecord(),
        prs: [{ number: 1, headSha: SHA_A, stages: "x" }],
      },
    ],
  ])("writes the report and warns when %s", (_name, record) => {
    const dir = makeDir("read-bad-record");
    const out = join(dir, "out");
    const file = writeOutputFile(dir, wrap({ report: "r", record }));
    const outcome = run(
      dir,
      "read",
      file,
      "--dir",
      out,
      "--candidates",
      `1=${join(dir, "none.json")}`,
    );

    expect(outcome.status).toBe(0);
    expect(outcome.json).toMatchObject({ ok: true, record: null });
    expect(outcome.json.warnings).toEqual([NOT_WRITTEN]);
    expect(readFileSync(join(out, "report.md"), "utf8")).toBe("r");
    expect(existsSync(join(out, "run.json"))).toBe(false);
  });

  it("writes the new record and warns when the earlier one cannot be carried", () => {
    const dir = makeDir("read-bad-earlier");
    const path = join(dir, "run.json");
    const file = writeOutputFile(
      dir,
      wrap({ report: "r", record: makeWorkflowRecord() }),
    );

    writeFileSync(
      path,
      JSON.stringify({
        version: "1.0.0",
        path: "workflow",
        prs: [{ number: 1, headSha: SHA_A, stages: "x", firstPass: {} }],
      }),
    );

    const outcome = run(dir, "read", file, "--dir", dir, "--keep");

    expect(outcome.status).toBe(0);
    expect(outcome.json).toMatchObject({ ok: true, record: path });
    expect(outcome.json.warnings).toEqual([
      expect.stringMatching(/^PR 1: earlier amendments not carried over: /),
    ]);
    expect(validateRecord(readRecord(path))).toEqual([]);
  });

  it("replaces a file that does not parse", () => {
    const dir = makeDir("read-garbage");
    const path = join(dir, "run.json");
    const file = writeOutputFile(
      dir,
      wrap({ report: "r", record: makeWorkflowRecord() }),
    );

    writeFileSync(path, "{ not json");

    const outcome = run(dir, "read", file, "--dir", dir);

    expect(outcome.status).toBe(0);
    expect(validateRecord(readRecord(path))).toEqual([]);
  });
});

describe("read carry-over and stale records", () => {
  function makeRecordWithoutStages(): Json {
    const record = makeWorkflowRecord();
    const second = record.prs[1];

    return {
      ...record,
      prs: [{ number: 1, headSha: SHA_A }, second],
    };
  }

  it("carries amendments of a PR that has no stages and of the others", () => {
    const dir = makeDir("carry-nostages");
    const file = writeOutputFile(
      dir,
      wrap({ report: "r", record: makeRecordWithoutStages() }),
    );
    const record = getRecordPath(run(dir, "read", file, "--dir", dir));

    run(dir, "amend", record, "note", "1", "kept one");
    run(dir, "amend", record, "note", "2", "kept two");

    const outcome = run(dir, "read", file, "--dir", dir, "--keep");
    const after = readRecord(record);

    expect(outcome.json.warnings).toEqual([]);
    expect(prOf(after, 1).orchestratorNotes).toEqual([
      { text: "kept one", attested: "orchestrator" },
    ]);
    expect(prOf(after, 1).stages).toBeUndefined();
    expect(prOf(after, 2).orchestratorNotes).toEqual([
      { text: "kept two", attested: "orchestrator" },
    ]);
  });

  it("carries a bad PR's neighbours and warns for the PR that cannot be carried", () => {
    const dir = makeDir("carry-badpr");
    const file = writeRecordOutput(dir);
    const record = getRecordPath(run(dir, "read", file, "--dir", dir));

    run(dir, "amend", record, "note", "2", "kept two");

    const earlier = readRecord(record);

    const first: Json = prOf(earlier, 1);

    first.stages = { length: 1 };
    first.orchestratorNotes = [{ text: "a", attested: "orchestrator" }];
    writeFileSync(record, JSON.stringify(earlier));

    const outcome = run(dir, "read", file, "--dir", dir, "--keep");

    expect(outcome.json.warnings).toEqual([
      expect.stringMatching(/^PR 1: earlier amendments not carried over: /),
    ]);
    expect(prOf(readRecord(record), 2).orchestratorNotes).toEqual([
      { text: "kept two", attested: "orchestrator" },
    ]);
  });

  it.each([
    ["null", null],
    ["a string", "x"],
    ["a list", []],
    ["an unattested object", { pass: "code-review", attested: "script" }],
  ])("does not carry a first pass that is %s", (_name, firstPass) => {
    const dir = makeDir("carry-firstpass");
    const file = writeRecordOutput(dir);
    const record = getRecordPath(run(dir, "read", file, "--dir", dir));
    const earlier = readRecord(record);

    prOf(earlier, 1).firstPass = firstPass;
    writeFileSync(record, JSON.stringify(earlier));
    run(dir, "read", file, "--dir", dir, "--keep");

    const after = readRecord(record);

    expect(prOf(after, 1).firstPass).toBeUndefined();
    expect(validateRecord(after)).toEqual([]);
  });

  it.each([
    ["is truncated", '{ "prs": [ {'],
    ["is not an object", "[1]"],
    ["has no prs list", '{"version": "1.0.0"}'],
  ])("warns under --keep when the earlier record %s", (_name, body) => {
    const dir = makeDir("carry-unreadable");
    const path = join(dir, "run.json");

    writeFileSync(path, body);

    const outcome = run(
      dir,
      "read",
      writeRecordOutput(dir),
      "--dir",
      dir,
      "--keep",
    );

    expect(outcome.json.warnings).toEqual([
      expect.stringMatching(/^earlier record unreadable, nothing carried/),
    ]);
    expect(validateRecord(readRecord(path))).toEqual([]);
  });

  it("does not warn under --keep when there is no earlier record", () => {
    const dir = makeDir("carry-absent");
    const outcome = run(
      dir,
      "read",
      writeRecordOutput(dir),
      "--dir",
      dir,
      "--keep",
    );

    expect(outcome.json.warnings).toEqual([]);
  });

  it.each([
    ["a string", "oops"],
    ["a list", []],
    ["a number", 3],
  ])("warns when the workflow's record is %s", (_name, record) => {
    const dir = makeDir("record-not-object");
    const file = writeOutputFile(dir, wrap({ report: "r", record }));
    const outcome = run(dir, "read", file, "--dir", join(dir, "o"));

    expect(outcome.json).toMatchObject({ ok: true, record: null });
    expect(outcome.json.warnings).toEqual([
      "the workflow returned a record that is not an object",
    ]);
  });

  function makeNoRecordFile(dir: string, record?: unknown): string {
    return writeOutputFile(dir, wrap({ report: "second", record }));
  }

  it("removes the record of an earlier run when this read writes none, so amend cannot act on it", () => {
    const { dir, record } = readInto("stale-removed");
    const outcome = run(dir, "read", makeNoRecordFile(dir), "--dir", dir);

    expect(outcome.json).toMatchObject({ ok: true, record: null });
    expect(outcome.json.warnings).toEqual([
      expect.stringContaining(`removed the run record from an earlier run`),
    ]);
    expect(outcome.json.warnings).toEqual([expect.stringContaining(record)]);
    expect(existsSync(record)).toBe(false);
    expect(run(dir, "amend", record, "note", "1", "t").json).toMatchObject({
      ok: false,
      reason: "no-record",
    });
  });

  it("removes it as well when the workflow's record is unusable", () => {
    const { dir, record } = readInto("stale-unusable");
    const outcome = run(
      dir,
      "read",
      makeNoRecordFile(dir, { prs: "x" }),
      "--dir",
      dir,
    );

    expect(outcome.json.warnings).toEqual([
      expect.stringMatching(/^run record not written: /),
      expect.stringContaining("removed the run record"),
    ]);
    expect(existsSync(record)).toBe(false);
  });

  it("keeps it under --keep and warns that it is from an earlier run", () => {
    const { dir, record } = readInto("stale-kept");
    const before = readFileSync(record, "utf8");
    const outcome = run(
      dir,
      "read",
      makeNoRecordFile(dir),
      "--dir",
      dir,
      "--keep",
    );

    expect(outcome.json.warnings).toEqual([
      expect.stringContaining("from an earlier run"),
    ]);
    expect(readFileSync(record, "utf8")).toBe(before);
  });

  describe.skipIf(process.getuid?.() === 0)(
    "when the earlier record cannot be removed",
    () => {
      function runLocked(label: string, workflowRecord?: unknown): Outcome {
        const { dir, record } = readInto(label);
        const output = makeNoRecordFile(dir, workflowRecord);
        const out = makeDir(`${label}-out`);

        chmodSync(dir, 0o555);

        try {
          return run(out, "read", output, "--dir", out, "--record", record);
        } finally {
          chmodSync(dir, 0o755);
        }
      }

      it("still prints ok with a warning when the workflow returned no record", () => {
        const outcome = runLocked("stale-locked");

        expect(outcome.status).toBe(0);
        expect(outcome.json).toMatchObject({ ok: true, record: null });
        expect(outcome.json.warnings).toEqual([
          expect.stringMatching(
            /^could not remove the run record from an earlier run: /,
          ),
        ]);
      });

      it("ends the same way when the new record cannot be written either", () => {
        const outcome = runLocked("stale-locked-write", makeWorkflowRecord());

        expect(outcome.status).toBe(0);
        expect(outcome.json).toMatchObject({ ok: true, record: null });
        expect(outcome.json.warnings).toEqual([
          expect.stringMatching(/^run record not written: /),
          expect.stringMatching(
            /^could not remove the run record from an earlier run: /,
          ),
        ]);
      });
    },
  );

  it("never removes a file that is not a run record", () => {
    const dir = makeDir("stale-not-record");
    const path = join(dir, "run.json");

    writeFileSync(path, "not a record");

    const outcome = run(dir, "read", makeNoRecordFile(dir), "--dir", dir);

    expect(outcome.json.warnings).toEqual([]);
    expect(readFileSync(path, "utf8")).toBe("not a record");
  });

  it("leaves a directory at the record path alone", () => {
    const dir = makeDir("stale-dir");
    const out = join(dir, "out");
    const outcome = run(
      dir,
      "read",
      makeNoRecordFile(dir),
      "--dir",
      out,
      "--record",
      dir,
    );

    expect(outcome.status).toBe(0);
    expect(outcome.json.warnings).toEqual([]);
    expect(existsSync(dir)).toBe(true);
  });
});

describe("amend first-pass", () => {
  it("sets the first pass of one PR and prints the record path", () => {
    const { dir, record } = readInto("fp-set");
    const outcome = run(
      dir,
      "amend",
      record,
      "first-pass",
      "2",
      "correctness-review",
      "xhigh",
      "not_reported",
      "--chunks",
      "3",
    );
    const after = readRecord(record);

    expect(outcome).toMatchObject({
      status: 0,
      json: { ok: true, record },
    });
    expect(prOf(after, 2).firstPass).toEqual({
      pass: "correctness-review",
      level: "xhigh",
      status: "not_reported",
      chunks: 3,
      attested: "orchestrator",
    });
    expect(prOf(after, 1).firstPass).toBeUndefined();
    expect(validateRecord(after)).toEqual([]);
  });

  it("stores a dash level as null and leaves chunks out when not given", () => {
    const { dir, record } = readInto("fp-dash");

    run(
      dir,
      "amend",
      record,
      "first-pass",
      "1",
      "code-review",
      "-",
      "reported",
    );

    const firstPass = prOf(readRecord(record), 1).firstPass;

    expect(firstPass).toEqual({
      pass: "code-review",
      level: null,
      status: "reported",
      attested: "orchestrator",
    });
    expect(validateRecord(readRecord(record))).toEqual([]);
  });

  const badValues: [string, string[]][] = [
    ["an unknown pass", ["1", "lint", "high", "reported"]],
    ["an unknown level", ["1", "code-review", "max", "reported"]],
    ["an unknown status", ["1", "code-review", "high", "done"]],
    ["a pr that is not a number", ["one", "code-review", "high", "reported"]],
    ["a zero pr", ["0", "code-review", "high", "reported"]],
    [
      "a zero chunk count",
      ["1", "code-review", "high", "reported", "--chunks", "0"],
    ],
    [
      "a fractional chunk count",
      ["1", "code-review", "high", "reported", "--chunks", "1.5"],
    ],
  ];

  it.each(badValues)("refuses %s with bad-value", (_name, args) => {
    const { dir, record } = readInto("fp-bad");
    const before = readRecord(record);
    const outcome = run(dir, "amend", record, "first-pass", ...args);

    expect(outcome.status).toBe(1);
    expect(outcome.json).toMatchObject({ ok: false, reason: "bad-value" });
    expect(readRecord(record)).toEqual(before);
  });

  it("refuses a PR the record does not hold with unknown-pr", () => {
    const { dir, record } = readInto("fp-unknown");
    const outcome = run(
      dir,
      "amend",
      record,
      "first-pass",
      "9",
      "code-review",
      "high",
      "reported",
    );

    expect(outcome.json).toMatchObject({ ok: false, reason: "unknown-pr" });
  });

  it("refuses a missing argument with usage", () => {
    const { dir, record } = readInto("fp-usage");
    const outcome = run(dir, "amend", record, "first-pass", "1", "code-review");

    expect(outcome.json).toMatchObject({ ok: false, reason: "usage" });
  });
});

describe("amend stage", () => {
  it("replaces the stage with a hand stage whose checks are not reported", () => {
    const { dir, record } = readInto("stage-set");
    const outcome = run(dir, "amend", record, "stage", "1", "correctness");
    const after = readRecord(record);
    const pr = prOf(after, 1);

    expect(outcome.json).toEqual({ ok: true, record });
    expect(pr.stages?.[0]).toEqual({
      key: "correctness",
      status: "reported",
      by: "hand",
      attested: "orchestrator",
      findings: null,
      anchors: [],
      checks: [
        {
          id: "tests",
          status: "not_reported",
          detail: "",
          attested: "orchestrator",
        },
        {
          id: "library-docs",
          status: "not_reported",
          detail: "",
          attested: "orchestrator",
        },
        {
          id: "naming",
          status: "not_reported",
          detail: "",
          attested: "orchestrator",
        },
      ],
      validated: [],
      skipped: [],
    });
    expect(pr.stages?.[1]).toEqual(prOf(makeWorkflowRecord(), 1).stages?.[1]);
    expect(prOf(after, 2)).toEqual(prOf(makeWorkflowRecord(), 2));
    expect(validateRecord(after)).toEqual([]);
  });

  it("refuses a stage the PR does not hold with unknown-stage", () => {
    const { dir, record } = readInto("stage-unknown");
    const outcome = run(dir, "amend", record, "stage", "1", "style");

    expect(outcome.status).toBe(1);
    expect(outcome.json).toMatchObject({ ok: false, reason: "unknown-stage" });
  });

  it("refuses a PR the record does not hold with unknown-pr", () => {
    const { dir, record } = readInto("stage-pr");
    const outcome = run(dir, "amend", record, "stage", "9", "comments");

    expect(outcome.json).toMatchObject({ ok: false, reason: "unknown-pr" });
  });
});

describe("amend note", () => {
  it("appends each note to the PR", () => {
    const { dir, record } = readInto("note-append");

    run(dir, "amend", record, "note", "1", "first");
    run(dir, "amend", record, "note", "1", "second");

    const after = readRecord(record);

    expect(prOf(after, 1).orchestratorNotes).toEqual([
      { text: "first", attested: "orchestrator" },
      { text: "second", attested: "orchestrator" },
    ]);
    expect(prOf(after, 1).notes).toEqual(["PR 1: a note"]);
    expect(validateRecord(after)).toEqual([]);
  });

  it("stores any note text it is given", () => {
    const { dir, record } = readInto("note-prop");

    fc.assert(
      fc.property(
        // A lone "-" asks for the note on standard input.
        fc.string().filter((text) => text.trim() !== "" && text !== "-"),
        (text) => {
          run(dir, "amend", record, "note", "2", text);

          const notes = prOf(readRecord(record), 2).orchestratorNotes as Array<{
            text: string;
          }>;

          expect(notes.at(-1)?.text).toBe(text);
        },
      ),
      { numRuns: 15 },
    );
  });

  it.each(["--no-docs was used", "--", "-x"])("takes %s literally", (text) => {
    const { dir, record } = readInto("note-dash");
    const outcome = run(dir, "amend", record, "note", "1", text);

    expect(outcome.status).toBe(0);
    expect(prOf(readRecord(record), 1).orchestratorNotes).toEqual([
      { text, attested: "orchestrator" },
    ]);
  });

  it("joins several words after the PR with one space", () => {
    const { dir, record } = readInto("note-words");

    run(dir, "amend", record, "note", "1", "--a", "b");

    expect(prOf(readRecord(record), 1).orchestratorNotes).toEqual([
      { text: "--a b", attested: "orchestrator" },
    ]);
  });

  it.each([[""], ["   "], []])(
    "refuses the empty note %j with bad-value",
    (...words) => {
      const { dir, record } = readInto("note-empty");
      const outcome = run(dir, "amend", record, "note", "1", ...words);

      expect(outcome.json).toMatchObject({ ok: false, reason: "bad-value" });
      expect(prOf(readRecord(record), 1).orchestratorNotes).toBeUndefined();
    },
  );

  it.each([
    ["it's a path", "src/o'brien.php"],
    ["a command substitution", "$(touch pwned) and `id`"],
    ["a double quote and a backslash", 'say "x" \\ y'],
  ])("takes %s from standard input unchanged", (_name, text) => {
    const { dir, record } = readInto("note-stdin");
    const outcome = runWithInput(
      dir,
      `${text}\n`,
      "amend",
      record,
      "note",
      "1",
      "-",
    );

    expect(outcome.json).toMatchObject({ ok: true });
    expect(prOf(readRecord(record), 1).orchestratorNotes).toEqual([
      { text, attested: "orchestrator" },
    ]);
    expect(existsSync(join(dir, "pwned"))).toBe(false);
  });

  it("removes only the last newline of a note read from standard input", () => {
    const { dir, record } = readInto("note-stdin-lines");

    runWithInput(dir, "one\ntwo\n\n", "amend", record, "note", "1", "-");

    expect(prOf(readRecord(record), 1).orchestratorNotes).toEqual([
      { text: "one\ntwo\n", attested: "orchestrator" },
    ]);
  });

  it.each([[""], ["\n"], ["  \n"]])(
    "refuses the empty note %j on standard input with bad-value",
    (input) => {
      const { dir, record } = readInto("note-stdin-empty");
      const outcome = runWithInput(
        dir,
        input,
        "amend",
        record,
        "note",
        "1",
        "-",
      );

      expect(outcome.json).toMatchObject({ ok: false, reason: "bad-value" });
      expect(prOf(readRecord(record), 1).orchestratorNotes).toBeUndefined();
    },
  );

  it("reads standard input only for a lone dash, so words with a dash stay literal", () => {
    const { dir, record } = readInto("note-stdin-dash");

    runWithInput(dir, "ignored\n", "amend", record, "note", "1", "-", "x");

    expect(prOf(readRecord(record), 1).orchestratorNotes).toEqual([
      { text: "- x", attested: "orchestrator" },
    ]);
  });

  it("refuses a PR the record does not hold with unknown-pr", () => {
    const { dir, record } = readInto("note-pr");
    const outcome = run(dir, "amend", record, "note", "9", "text");

    expect(outcome.json).toMatchObject({ ok: false, reason: "unknown-pr" });
  });
});

describe("amend", () => {
  it("refuses a missing record with no-record", () => {
    const dir = makeDir("amend-missing");
    const outcome = run(dir, "amend", join(dir, "run.json"), "note", "1", "t");

    expect(outcome.status).toBe(1);
    expect(outcome.json).toMatchObject({ ok: false, reason: "no-record" });
  });

  it.each([
    ["text that is not JSON", "{ nope"],
    ["JSON that is not a record", '{"prs": 3}'],
  ])("refuses %s with no-record and leaves it alone", (_name, body) => {
    const dir = makeDir("amend-garbage");
    const path = join(dir, "run.json");

    writeFileSync(path, body);

    const outcome = run(dir, "amend", path, "note", "1", "t");

    expect(outcome.json).toMatchObject({ ok: false, reason: "no-record" });
    expect(readdirSync(dir)).toEqual(["run.json"]);
  });

  it.each([
    ["an unknown kind", ["bogus", "1"]],
    ["a missing kind", []],
    ["a stage with extra arguments", ["stage", "1", "comments", "more"]],
  ])("refuses %s with usage", (_name, args) => {
    const { dir, record } = readInto("amend-usage");
    const outcome = run(dir, "amend", record, ...args);

    expect(outcome.json).toMatchObject({ ok: false, reason: "usage" });
  });
});

describe("writeRecord", () => {
  it("replaces a stale temporary file left at its predictable name", () => {
    const dir = makeDir("write-stale");
    const path = join(dir, "run.json");

    writeFileSync(`${path}.${process.pid}.tmp`, "stale");
    writeRecord(path, { version: "1.0.0" });

    expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({
      version: "1.0.0",
    });
    expect(readdirSync(dir).filter((name) => name.endsWith(".tmp"))).toEqual(
      [],
    );
  });

  it("does not write through a symbolic link planted at the temporary name", () => {
    const dir = makeDir("write-link");
    const path = join(dir, "run.json");
    const victim = join(dir, "victim.txt");

    writeFileSync(victim, "untouched");
    symlinkSync(victim, `${path}.${process.pid}.tmp`);
    writeRecord(path, { version: "1.0.0" });

    expect(readFileSync(victim, "utf8")).toBe("untouched");
    expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({
      version: "1.0.0",
    });
  });
});

describe("by-hand", () => {
  it("writes a marker record for the PRs given", () => {
    const dir = makeDir("hand-write");
    const path = join(dir, "sub", "run.json");
    const outcome = run(
      dir,
      "by-hand",
      "--record",
      path,
      "--pr",
      `1:${SHA_A}`,
      "--pr",
      `2:${SHA_B}`,
    );
    const record = readRecord(path);

    expect(outcome).toMatchObject({
      status: 0,
      json: { ok: true, record: path },
    });
    expect(record).toEqual({
      version: RECORD_VERSION,
      path: "by-hand",
      prs: [
        { number: 1, headSha: SHA_A },
        { number: 2, headSha: SHA_B },
      ],
    });
    expect(validateRecord(record)).toEqual([]);
  });

  it("records the transport when one is given", () => {
    const dir = makeDir("hand-transport");
    const path = join(dir, "run.json");

    run(
      dir,
      "by-hand",
      "--record",
      path,
      "--transport",
      "notification",
      "--pr",
      `3:${SHA_A}`,
    );

    const record = readRecord(path);

    expect(record.transport).toBe("notification");
    expect(validateRecord(record)).toEqual([]);
  });

  it("overwrites a record already there", () => {
    const { dir, record } = readInto("hand-overwrite");

    run(dir, "by-hand", "--record", record, "--pr", `7:${SHA_B}`);

    expect(readRecord(record)).toEqual({
      version: "1.0.0",
      path: "by-hand",
      prs: [{ number: 7, headSha: SHA_B }],
    });
  });

  const badValues: [string, string[]][] = [
    ["a short sha", ["--pr", "1:abc123"]],
    ["an uppercase sha", ["--pr", `1:${"A".repeat(40)}`]],
    ["a pr with no sha", ["--pr", "1"]],
    ["a pr that is not a number", ["--pr", `x:${SHA_A}`]],
    ["a pr with a third part", ["--pr", `1:${SHA_A}:z`]],
    ["an unknown transport", ["--transport", "pigeon", "--pr", `1:${SHA_A}`]],
    [
      "a repeated pr number with the same sha",
      ["--pr", `1:${SHA_A}`, "--pr", `1:${SHA_A}`],
    ],
    [
      "a repeated pr number with two shas",
      ["--pr", `1:${SHA_A}`, "--pr", `1:${SHA_B}`],
    ],
  ];

  it.each(badValues)(
    "refuses %s with bad-value and writes nothing",
    (_name, args) => {
      const dir = makeDir("hand-bad");
      const path = join(dir, "run.json");
      const outcome = run(dir, "by-hand", "--record", path, ...args);

      expect(outcome.status).toBe(1);
      expect(outcome.json).toMatchObject({ ok: false, reason: "bad-value" });
      expect(existsSync(path)).toBe(false);
    },
  );

  it.each([
    ["no --record", ["--pr", `1:${SHA_A}`]],
    ["no --pr", ["--record", "x.json"]],
    ["a stray argument", ["--record", "x.json", "--pr", `1:${SHA_A}`, "extra"]],
    [
      "an unknown flag",
      ["--record", "x.json", "--pr", `1:${SHA_A}`, "--bogus", "1"],
    ],
  ])("refuses %s with usage", (_name, args) => {
    const outcome = run(makeDir("hand-usage"), "by-hand", ...args);

    expect(outcome.json).toMatchObject({ ok: false, reason: "usage" });
  });

  it.each(["--toString", "--constructor", "--valueOf", "--__proto__"])(
    "refuses the inherited name %s as an unknown flag",
    (flag) => {
      const dir = makeDir("hand-inherited");
      const path = join(dir, "run.json");
      const outcome = run(
        dir,
        "by-hand",
        "--record",
        path,
        "--pr",
        `1:${SHA_A}`,
        flag,
        "x",
      );

      expect(outcome.status).toBe(1);
      expect(outcome.json).toMatchObject({ ok: false, reason: "usage" });
      expect(existsSync(path)).toBe(false);
    },
  );
});

describe("paths and flags", () => {
  it("refuses a directory as the by-hand record path", () => {
    const dir = makeDir("dir-hand");
    const outcome = run(dir, "by-hand", "--record", dir, "--pr", `1:${SHA_A}`);

    expect(outcome.json).toMatchObject({ ok: false, reason: "bad-value" });
  });

  it("refuses a directory as the amend target with no-record", () => {
    const dir = makeDir("dir-amend");
    const outcome = run(dir, "amend", dir, "note", "1", "t");

    expect(outcome.json).toMatchObject({ ok: false, reason: "no-record" });
  });

  it("works with spaces in the record path and --dir", () => {
    const dir = makeDir("spaces");
    const out = join(dir, "my out");
    const path = join(dir, "my records", "run file.json");
    const file = writeOutputFile(
      dir,
      wrap({ report: "r", record: makeWorkflowRecord() }),
    );
    const outcome = run(dir, "read", file, "--dir", out, "--record", path);
    const amended = run(dir, "amend", path, "note", "1", "t");

    expect(outcome.json).toMatchObject({ ok: true, record: path });
    expect(amended.json).toMatchObject({ ok: true, record: path });
    expect(existsSync(join(out, "report.md"))).toBe(true);
  });

  it.each([
    ["a flag with no value", ["--pr", `1:${SHA_A}`, "--record"]],
    ["a flag whose value is another flag", ["--record", "--pr", `1:${SHA_A}`]],
  ])("refuses %s with usage", (_name, args) => {
    const outcome = run(makeDir("flag-value"), "by-hand", ...args);

    expect(outcome.json).toMatchObject({ ok: false, reason: "usage" });
  });
});

describe("record version", () => {
  function withVersion(version: string | number): unknown {
    return { ...makeWorkflowRecord(), version };
  }

  it("is a MAJOR.MINOR.PATCH string the schema accepts", () => {
    expect(RECORD_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(validateRecord(withVersion(RECORD_VERSION))).toEqual([]);
  });

  it.each([
    ["a number", 1],
    ["two parts", "1.0"],
    ["a leading zero", "01.0.0"],
    ["a pre-release suffix", "1.0.0-rc.1"],
  ])("is refused by the schema as %s", (_, version) => {
    expect(validateRecord(withVersion(version))).not.toEqual([]);
  });
});
