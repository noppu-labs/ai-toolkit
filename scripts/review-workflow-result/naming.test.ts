import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  amendReport,
  makeNamingCheck,
} from "../../review/skills/pr-review/scripts/lib/workflow-result/naming.mjs";
import {
  makeDir,
  makeWorkflowRecord,
  readRecord,
  registerSandbox,
  run,
  validateRecord,
  wrap,
  writeOutputFile,
} from "./helpers.ts";

registerSandbox();

type RecordShape = {
  prs: { naming: Record<string, unknown> & { unruled: unknown[] } }[];
};

type Location = { path: string; line: number; name: string };

const SECTION = "## Not available in this run";
const SENTINEL = "Every stage had everything it needed.";

function makeLocation(name: string, line = 1): Location {
  return { path: "a.php", line, name };
}

function makeRuling(
  name: string,
  verdict = "ok",
  line = 1,
): Record<string, unknown> {
  return { ...makeLocation(name, line), verdict, reason: "r" };
}

function makeNamingLine(number: number, count: number): string {
  return `- PR ${number}: naming check returned ${count} rulings, not compared with the candidate list`;
}

// A workflow result whose PR 1 carries rulings and whose report ends with the
// given lines under the section heading.
function makeResult(
  rulings: Record<string, unknown>[],
  sectionLines: string[],
  anchors = ["a.php:1"],
): object {
  const record = makeWorkflowRecord() as {
    prs: { stages: { key: string }[] }[];
  };

  record.prs = record.prs.map((pr, index) =>
    index > 0
      ? pr
      : {
          ...pr,
          naming: { rulings, crossChecked: false },
          stages: pr.stages.map((stage) =>
            stage.key === "correctness" ? { ...stage, anchors } : stage,
          ),
        },
  );

  return wrap({
    report: ["# Review", "", SECTION, ...sectionLines].join("\n"),
    counts: [],
    record,
  });
}

function writeCandidates(dir: string, candidates: unknown): string {
  const path = join(dir, "candidates.json");

  writeFileSync(path, JSON.stringify({ ok: true, candidates }));

  return path;
}

function readOnce(
  label: string,
  body: object,
  candidates: unknown,
  flag = "1",
): {
  json: Record<string, unknown>;
  report: string;
  record: RecordShape;
} {
  const dir = makeDir(label);
  const file = writeOutputFile(dir, body);
  const list = writeCandidates(dir, candidates);
  const out = join(dir, "out");
  const outcome = run(
    dir,
    "read",
    file,
    "--dir",
    out,
    "--candidates",
    `${flag}=${list}`,
  );
  const record = outcome.json.record as string | null;

  return {
    json: outcome.json,
    report: readFileSync(join(out, "report.md"), "utf8"),
    record: readRecord(record as string) as unknown as RecordShape,
  };
}

describe("makeNamingCheck", () => {
  it("counts ruled and unruled candidates", () => {
    const check = makeNamingCheck(
      [makeLocation("a"), makeLocation("b", 2)],
      [makeRuling("a")],
      [],
    );

    expect(check).toMatchObject({
      candidates: 2,
      ruled: 1,
      unruled: [makeLocation("b", 2)],
      crossChecked: true,
      attested: "script",
    });
  });

  it("counts two candidates with one name on different lines apart", () => {
    const check = makeNamingCheck(
      [makeLocation("a", 1), makeLocation("a", 2)],
      [makeRuling("a", "ok", 2)],
      [],
    );

    expect(check.unruled).toEqual([makeLocation("a", 1)]);
  });

  it("ignores a ruling that matches no candidate", () => {
    const check = makeNamingCheck(
      [makeLocation("a")],
      [makeRuling("zzz", "flagged")],
      [],
    );

    expect(check).toMatchObject({ ruled: 0, flagged: 0 });
  });

  it("counts duplicate rulings once", () => {
    const check = makeNamingCheck(
      [makeLocation("a")],
      [makeRuling("a"), makeRuling("a")],
      [],
    );

    expect(check).toMatchObject({ candidates: 1, ruled: 1, unruled: [] });
  });

  it("lists a flagged ruling without an anchor and not one with", () => {
    const rulings = [
      makeRuling("a", "flagged", 1),
      makeRuling("b", "flagged", 2),
    ];
    const check = makeNamingCheck(
      [makeLocation("a", 1), makeLocation("b", 2)],
      rulings,
      ["a.php:1"],
    );

    expect(check.flagged).toBe(2);
    expect(check.flaggedWithoutFinding).toEqual([makeLocation("b", 2)]);
  });

  it("splits any generated candidates into ruled and unruled", () => {
    const name = fc.constantFrom("a", "b", "c", "d");
    const location = fc.record({
      path: fc.constantFrom("x.php", "y.php"),
      line: fc.integer({ min: 1, max: 4 }),
      name,
    });

    fc.assert(
      fc.property(
        fc.array(location, { maxLength: 12 }),
        fc.array(location, { maxLength: 12 }),
        (candidates, given) => {
          const rulings = given.map((item) => ({
            ...item,
            verdict: "ok",
            reason: "r",
          }));
          const check = makeNamingCheck(candidates, rulings, []);

          expect(check.ruled + check.unruled.length).toBe(check.candidates);
        },
      ),
    );
  });
});

describe("read --candidates", () => {
  it("drops the roll-up line and restores the sentinel when all are ruled", () => {
    const body = makeResult([makeRuling("a")], [makeNamingLine(1, 1)]);
    const { report, record } = readOnce("all", body, [makeLocation("a")]);

    expect(report).toBe(["# Review", "", SECTION, SENTINEL].join("\n"));
    expect(record.prs[0]?.naming).toMatchObject({
      crossChecked: true,
      attested: "script",
      candidates: 1,
      ruled: 1,
    });
    expect(validateRecord(record)).toEqual([]);
  });

  it("keeps the section's other lines when the line is dropped", () => {
    const body = makeResult(
      [makeRuling("a")],
      ["- `context7`: wanted by correctness.", makeNamingLine(1, 1)],
    );
    const { report } = readOnce("other", body, [makeLocation("a")]);

    expect(report).toBe(
      ["# Review", "", SECTION, "- `context7`: wanted by correctness."].join(
        "\n",
      ),
    );
  });

  it("names the unruled functions in candidate order", () => {
    const body = makeResult([makeRuling("a")], [makeNamingLine(1, 1)]);
    const { report } = readOnce("two", body, [
      makeLocation("z", 3),
      makeLocation("a"),
      makeLocation("b", 2),
    ]);

    expect(report).toContain(
      "- PR 1: naming check ruled on 1 of 3 added functions; not ruled: z, b",
    );
  });

  it("lists twenty names and counts the rest", () => {
    const candidates = Array.from({ length: 25 }, (_, i) =>
      makeLocation(`f${i}`, i + 1),
    );
    const body = makeResult([], [makeNamingLine(1, 0)]);
    const { report, record } = readOnce("many", body, candidates);
    const names = candidates
      .slice(0, 20)
      .map((item) => item.name)
      .join(", ");

    expect(report).toContain(
      `ruled on 0 of 25 added functions; not ruled: ${names}, and 5 more`,
    );
    expect(record.prs[0]?.naming.unruled).toHaveLength(25);
  });

  it("appends the line when the report has no roll-up line", () => {
    const body = makeResult([], [SENTINEL]);
    const { report } = readOnce("append", body, [makeLocation("a")]);

    expect(report).toBe(
      [
        "# Review",
        "",
        SECTION,
        "- PR 1: naming check ruled on 0 of 1 added functions; not ruled: a",
      ].join("\n"),
    );
  });

  it("writes nothing for a report without a line when all are ruled", () => {
    const body = makeResult([makeRuling("a")], [SENTINEL]);
    const { report } = readOnce("quiet", body, [makeLocation("a")]);

    expect(report).toBe(["# Review", "", SECTION, SENTINEL].join("\n"));
  });

  it("leaves the PR alone when its record has no naming object", () => {
    const body = makeResult([], [makeNamingLine(1, 0)]);
    const dir = makeDir("none");
    const file = writeOutputFile(dir, body);
    const list = writeCandidates(dir, [makeLocation("a")]);
    const outcome = run(
      dir,
      "read",
      file,
      "--dir",
      join(dir, "o"),
      "--candidates",
      `2=${list}`,
    );

    expect(outcome.status).toBe(0);
    expect(readRecord(outcome.json.record as string).prs).toHaveLength(2);
    expect(outcome.json.warnings).toEqual([
      "PR 2: --candidates was given, but the workflow ran without a list",
    ]);
  });

  it("keeps the line and reports a reason for an unreadable file", () => {
    const body = makeResult([makeRuling("a")], [makeNamingLine(1, 1)]);
    const dir = makeDir("unreadable");
    const file = writeOutputFile(dir, body);
    const outcome = run(
      dir,
      "read",
      file,
      "--dir",
      join(dir, "o"),
      "--candidates",
      `1=${join(dir, "missing.json")}`,
    );
    const record = readRecord(
      outcome.json.record as string,
    ) as unknown as RecordShape;

    expect(outcome.status).toBe(0);
    expect(record.prs[0]?.naming.crossChecked).toBe(false);
    expect(record.prs[0]?.naming.reason).toContain("missing.json");
    expect(validateRecord(record)).toEqual([]);
  });

  it("keeps the line when the file has no candidates array", () => {
    const body = makeResult([], [makeNamingLine(1, 0)]);
    const dir = makeDir("shape");
    const file = writeOutputFile(dir, body);
    const list = join(dir, "c.json");

    writeFileSync(list, JSON.stringify({ ok: false }));

    const outcome = run(
      dir,
      "read",
      file,
      "--dir",
      join(dir, "o"),
      "--candidates",
      `1=${list}`,
    );
    const record = readRecord(
      outcome.json.record as string,
    ) as unknown as RecordShape;

    expect(record.prs[0]?.naming.crossChecked).toBe(false);
  });

  it.each([
    ["x=file", "--candidates x=file: not <pr>=<file>"],
    ["file", "--candidates file: not <pr>=<file>"],
    ["0=file", "--candidates 0=file: not <pr>=<file>"],
    ["3=file", "--candidates names PR 3, which the record does not hold"],
  ])("skips %s with a warning and still writes the report", (flag, warning) => {
    const line = makeNamingLine(1, 0);
    const dir = makeDir("bad");
    const file = writeOutputFile(dir, makeResult([], [line]));
    const out = join(dir, "o");
    const outcome = run(dir, "read", file, "--dir", out, "--candidates", flag);

    expect(outcome.status).toBe(0);
    expect(outcome.json.warnings).toEqual([warning]);
    expect(readFileSync(join(out, "report.md"), "utf8")).toBe(
      ["# Review", "", SECTION, line].join("\n"),
    );
  });

  it("warns and writes the report when the workflow returned no record", () => {
    const dir = makeDir("norecord");
    const file = writeOutputFile(dir, wrap({ report: "r" }));
    const outcome = run(
      dir,
      "read",
      file,
      "--dir",
      join(dir, "o"),
      "--candidates",
      "1=x",
    );

    expect(outcome.status).toBe(0);
    expect(outcome.json.warnings).toEqual([
      "--candidates was given, but the workflow returned no run record",
    ]);
    expect(existsSync(join(dir, "o", "report.md"))).toBe(true);
  });

  it("uses the first file for a PR named twice and warns once", () => {
    const body = makeResult([], [makeNamingLine(1, 0)]);
    const dir = makeDir("twice");
    const file = writeOutputFile(dir, body);
    const first = writeCandidates(dir, [makeLocation("a")]);
    const second = join(dir, "second.json");

    writeFileSync(second, JSON.stringify({ candidates: [makeLocation("q")] }));

    const out = join(dir, "o");
    const outcome = run(
      dir,
      "read",
      file,
      "--dir",
      out,
      "--candidates",
      `1=${first}`,
      "--candidates",
      `1=${second}`,
    );
    const report = readFileSync(join(out, "report.md"), "utf8");

    expect(outcome.json.warnings).toEqual([
      "--candidates names PR 1 twice; the first file is used",
    ]);
    expect(report.match(/naming check ruled/g)).toHaveLength(1);
    expect(report).toContain("not ruled: a");
  });

  it("warns about an unreadable candidates file", () => {
    const body = makeResult([], [makeNamingLine(1, 0)]);
    const dir = makeDir("warnfile");
    const file = writeOutputFile(dir, body);
    const outcome = run(
      dir,
      "read",
      file,
      "--dir",
      join(dir, "o"),
      "--candidates",
      `1=${join(dir, "gone.json")}`,
    );

    expect(outcome.json.warnings).toEqual([
      expect.stringMatching(/^PR 1: candidates file not read: .*gone\.json/),
    ]);
  });

  it("prints an empty warnings list when nothing is skipped", () => {
    const dir = makeDir("nowarn");
    const file = writeOutputFile(dir, wrap({ report: "r" }));
    const outcome = run(dir, "read", file, "--dir", join(dir, "o"));

    expect(outcome.json.warnings).toEqual([]);
  });

  it("refuses --candidates with no value as usage", () => {
    const dir = makeDir("novalue");
    const file = writeOutputFile(dir, wrap({ report: "r" }));
    const outcome = run(
      dir,
      "read",
      file,
      "--dir",
      join(dir, "o"),
      "--candidates",
    );

    expect(outcome.json.reason).toBe("usage");
  });

  it("lists a flagged ruling without an anchor in the record", () => {
    const body = makeResult(
      [makeRuling("a", "flagged")],
      [makeNamingLine(1, 1)],
      [],
    );
    const { record } = readOnce("unanchored", body, [makeLocation("a")]);

    expect(record.prs[0]?.naming).toMatchObject({
      flagged: 1,
      flaggedWithoutFinding: [makeLocation("a")],
    });
  });

  describe("the record's own notes", () => {
    function withNamingNote(rulings: Record<string, unknown>[]): object {
      const body = makeResult(rulings, [makeNamingLine(1, rulings.length)]);
      const record = (
        body as { result: { record: { prs: { notes: string[] }[] } } }
      ).result.record;

      record.prs[0]?.notes.push(makeNamingLine(1, rulings.length).slice(2));

      return body;
    }

    it("drops the matching note when every function was ruled", () => {
      const { record } = readOnce(
        "notes-all",
        withNamingNote([makeRuling("a")]),
        [makeLocation("a")],
      );

      expect((record.prs[0] as unknown as { notes: string[] }).notes).toEqual([
        "PR 1: a note",
      ]);
      expect(validateRecord(record)).toEqual([]);
    });

    it("rewrites the matching note like the report line when some went unruled", () => {
      const { report, record } = readOnce(
        "notes-some",
        withNamingNote([makeRuling("a")]),
        [makeLocation("a"), makeLocation("b", 2)],
      );
      const line =
        "PR 1: naming check ruled on 1 of 2 added functions; not ruled: b";

      expect((record.prs[0] as unknown as { notes: string[] }).notes).toEqual([
        "PR 1: a note",
        line,
      ]);
      expect(report).toContain(`- ${line}`);
    });

    it("leaves the note alone when the candidates file cannot be read", () => {
      const body = withNamingNote([makeRuling("a")]);
      const dir = makeDir("notes-unread");
      const file = writeOutputFile(dir, body);
      const outcome = run(
        dir,
        "read",
        file,
        "--dir",
        join(dir, "o"),
        "--candidates",
        `1=${join(dir, "missing.json")}`,
      );
      const record = readRecord(outcome.json.record as string) as unknown as {
        prs: { notes: string[] }[];
      };

      expect(record.prs[0]?.notes).toEqual([
        "PR 1: a note",
        makeNamingLine(1, 1).slice(2),
      ]);
    });
  });

  it("keeps an amended note and recomputes the cross-check on a second read", () => {
    const body = makeResult([makeRuling("a")], [makeNamingLine(1, 1)]);
    const dir = makeDir("second");
    const file = writeOutputFile(dir, body);
    const list = writeCandidates(dir, [
      makeLocation("a"),
      makeLocation("b", 2),
    ]);
    const out = join(dir, "o");
    const recordPath = join(out, "run.json");
    const flag = ["--candidates", `1=${list}`];

    run(dir, "read", file, "--dir", out, ...flag);
    run(dir, "amend", recordPath, "note", "1", "kept note");
    writeCandidates(dir, [makeLocation("a")]);
    run(dir, "read", file, "--dir", out, "--keep", ...flag);

    const record = readRecord(recordPath) as unknown as RecordShape & {
      prs: { orchestratorNotes: { text: string }[] }[];
    };

    expect(record.prs[0]?.orchestratorNotes[0]?.text).toBe("kept note");
    expect(record.prs[0]?.naming).toMatchObject({ candidates: 1, unruled: [] });
  });
});

describe("the record written by read --candidates", () => {
  it.each([[null], [""], ["3"], [true], [[]], [1.5]])(
    "validates when a candidate's line is %j",
    (line) => {
      const body = makeResult([makeRuling("a", "flagged")], [], []);
      const { record } = readOnce("badline", body, [
        { path: "a.php", line, name: "g" },
        makeLocation("a"),
      ]);

      expect(validateRecord(record)).toEqual([]);
      expect(record.prs[0]?.naming.candidates).toBe(line === "3" ? 2 : 1);
    },
  );

  it.each(["03", " 3"])("matches an anchor for the line %j", (line) => {
    const check = makeNamingCheck(
      [{ path: "a.php", line, name: "g" }],
      [{ ...makeRuling("g", "flagged", 3) }],
      ["a.php:3"],
    );

    expect(check.flaggedWithoutFinding).toEqual([]);
  });

  it("writes a line given as a numeric string as a number", () => {
    const check = makeNamingCheck(
      [{ path: "a.php", line: "3", name: "g" }],
      [],
      [],
    );

    expect(check.unruled).toEqual([makeLocation("g", 3)]);
  });

  it("writes rulings that are not an array as an empty array", () => {
    const body = makeResult([], [makeNamingLine(1, 0)]);
    const naming = (
      body as { result: { record: { prs: { naming: object }[] } } }
    ).result.record.prs[0];

    if (naming) {
      naming.naming = { rulings: "none", crossChecked: false };
    }

    const { record } = readOnce("norulings", body, [makeLocation("a")]);

    expect(record.prs[0]?.naming.rulings).toEqual([]);
    expect(validateRecord(record)).toEqual([]);
  });
});

describe("read --candidates warnings", () => {
  it("warns when a ruling matches no candidate", () => {
    const body = makeResult([makeRuling("zzz")], [makeNamingLine(1, 1)]);
    const { json } = readOnce("stray", body, [makeLocation("a")]);

    expect(json.warnings).toEqual([
      "PR 1: 1 naming ruling matches no candidate in the list",
    ]);
  });

  it("warns when the candidate list is empty and rulings exist", () => {
    const body = makeResult(
      [makeRuling("a"), makeRuling("b", "ok", 2)],
      [makeNamingLine(1, 2)],
    );
    const { json } = readOnce("empty", body, []);

    expect(json.warnings).toEqual([
      "PR 1: 2 naming rulings match no candidate in the list",
    ]);
  });

  it("does not warn when every ruling matches a candidate", () => {
    const body = makeResult([makeRuling("a")], [makeNamingLine(1, 1)]);
    const { json } = readOnce("matched", body, [makeLocation("a")]);

    expect(json.warnings).toEqual([]);
  });
});

describe("amendReport", () => {
  const request = [{ number: 1, path: "x" }];
  const crossChecked = (unruled: Location[]): object => ({
    prs: [
      {
        number: 1,
        naming: {
          crossChecked: true,
          candidates: 3,
          ruled: 1,
          unruled,
          flaggedWithoutFinding: [],
          unsure: [],
        },
      },
    ],
  });

  it("keeps a following section in place and the body's blank lines", () => {
    const report = [
      "# R",
      SECTION,
      "- other",
      "",
      "- more",
      "",
      "## Appendix",
      "",
      "text",
    ].join("\n");
    const out = amendReport(report, crossChecked([makeLocation("b")]), request);

    expect(out).toBe(
      [
        "# R",
        SECTION,
        "- other",
        "",
        "- more",
        "- PR 1: naming check ruled on 1 of 3 added functions; not ruled: b",
        "",
        "## Appendix",
        "",
        "text",
      ].join("\n"),
    );
  });

  it("returns the report unchanged when no request was cross-checked", () => {
    const report = `# R\n${SECTION}\n`;

    expect(amendReport(report, { prs: [] }, [])).toBe(report);
    expect(
      amendReport(
        report,
        { prs: [{ number: 1, naming: { crossChecked: false } }] },
        request,
      ),
    ).toBe(report);
  });
});

describe("the flagged and unsure roll-up", () => {
  const OPEN = "PR 1: naming check left open: ";

  it("lists unsure rulings and flagged ones with no finding", () => {
    const check = makeNamingCheck(
      [makeLocation("a", 1), makeLocation("b", 2)],
      [makeRuling("a", "flagged", 1), makeRuling("b", "unsure", 2)],
      [],
    );

    expect(check.unsure).toEqual([makeLocation("b", 2)]);
    expect(check.flaggedWithoutFinding).toEqual([makeLocation("a", 1)]);
  });

  it("puts the line in the report and the notes, once across two reads", () => {
    const rulings = [
      makeRuling("a", "flagged", 1),
      makeRuling("b", "unsure", 2),
    ];
    const body = makeResult(rulings, [makeNamingLine(1, 2)], []);
    const dir = makeDir("open");
    const file = writeOutputFile(dir, body);
    const list = writeCandidates(dir, [
      makeLocation("a", 1),
      makeLocation("b", 2),
    ]);
    const out = join(dir, "o");
    const flag = ["--candidates", `1=${list}`];
    const line = `${OPEN}flagged a with no finding; unsure: b`;

    run(dir, "read", file, "--dir", out, ...flag);
    run(dir, "read", file, "--dir", out, "--keep", ...flag);

    const record = readRecord(join(out, "run.json")) as unknown as {
      prs: { notes: string[] }[];
    };

    expect(readFileSync(join(out, "report.md"), "utf8")).toContain(`- ${line}`);
    expect(record.prs[0]?.notes.filter((n) => n.startsWith(OPEN))).toEqual([
      line,
    ]);
    expect(validateRecord(record)).toEqual([]);
  });

  it.each([
    [[makeRuling("a", "flagged")], `${OPEN}flagged a with no finding`],
    [[makeRuling("a", "unsure")], `${OPEN}unsure: a`],
  ])("omits the empty part", (rulings, line) => {
    const body = makeResult(rulings, [makeNamingLine(1, 1)], []);
    const { report } = readOnce("part", body, [makeLocation("a")]);

    expect(report).toContain(`- ${line}`);
  });

  it("writes no line when nothing is flagged without a finding or unsure", () => {
    const body = makeResult([makeRuling("a", "flagged")], [], ["a.php:1"]);
    const { report } = readOnce("none", body, [makeLocation("a")]);

    expect(report).not.toContain(OPEN);
  });

  it("caps the names listed", () => {
    const names = Array.from({ length: 25 }, (_, i) => `f${i}`);
    const rulings = names.map((name, i) => makeRuling(name, "unsure", i + 1));
    const body = makeResult(rulings, [], []);
    const { report } = readOnce(
      "cap",
      body,
      names.map((name, i) => makeLocation(name, i + 1)),
    );

    expect(report).toContain(
      `unsure: ${names.slice(0, 20).join(", ")}, and 5 more`,
    );
  });
});
