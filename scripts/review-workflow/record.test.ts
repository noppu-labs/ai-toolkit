import { readFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { RECORD_VERSION } from "../../review/skills/pr-review/scripts/lib/workflow-result/record.mjs";
import { isJson } from "../json-schema.ts";
import { validateRecord } from "../run-record-schema.ts";
import {
  type AgentOutput,
  CANDIDATES_PATH,
  cleanFixtures,
  countOccurrences,
  EXAMPLE_PR,
  EXPECTED_CHECKS,
  HEAD_SHA,
  makeBrief,
  makePr,
  makeRuling,
  makeStageOutput,
  type RunRecord,
  runScript,
  STAGE_KEYS,
  type StageKey,
  type StageRecord,
  WHOLE_SCRIPT_TIMEOUT_MS,
} from "./helpers.ts";

const NO_REPORT_ON = "no report on";

function readPluginVersion(): string {
  const text = readFileSync(
    join(import.meta.dirname, "..", "..", "review", "package.json"),
    "utf8",
  );

  const manifest: unknown = JSON.parse(text);

  if (!isJson(manifest) || typeof manifest.version !== "string") {
    throw new Error("review/package.json has no version");
  }

  return manifest.version;
}

function stageRecord(
  record: RunRecord,
  key: StageKey,
): StageRecord | undefined {
  return record.prs[0]?.stages.find((stage) => stage.key === key);
}

const REPORTING_FIXTURES: Record<string, AgentOutput> = {
  ...cleanFixtures(EXAMPLE_PR),
  "brief:117": makeBrief({ source: "investigate" }),
  "correctness:117": makeStageOutput("correctness", {
    findings: [
      { path: "src/a.php", line: 10, text: "one. Outcome: crash." },
      { path: "src/a.php", line: 10, text: "two. Outcome: harmless." },
      { path: "src/b.php", line: 3, text: "three. Outcome: harmless." },
      { path: "src/a.php", line: 10, text: "one. Outcome: crash." },
    ],
    validated: ["pest: 412 passed"],
    skipped: [{ tool: "context7", reason: "401" }],
    checks: [
      { id: "tests", status: "ran", detail: "pest: 412 passed" },
      { id: "library-docs", status: "not_applicable", detail: "no library" },
      { id: "naming", status: "not_applicable", detail: "no functions" },
    ],
  }),
};

describe("makeRecord", () => {
  it("returns the record next to the report, report first", async () => {
    const pr = makePr({ setup: { kind: "worktree", note: "made one." } });
    const { result } = await runScript([pr], REPORTING_FIXTURES);

    expect(Object.keys(result)[0]).toBe("report");
    expect(result.record).toEqual({
      version: RECORD_VERSION,
      plugin: readPluginVersion(),
      path: "workflow",
      prs: [
        {
          number: 117,
          headSha: HEAD_SHA,
          base: "origin/main",
          brief: {
            status: "reported",
            source: "investigate",
            attested: "script",
          },
          stages: [
            {
              key: "correctness",
              status: "reported",
              attested: "script",
              findings: 3,
              anchors: ["src/a.php:10", "src/b.php:3"],
              checks: [
                {
                  id: "tests",
                  status: "ran",
                  detail: "pest: 412 passed",
                  attested: "stage",
                },
                {
                  id: "library-docs",
                  status: "not_applicable",
                  detail: "no library",
                  attested: "stage",
                },
                {
                  id: "naming",
                  status: "not_applicable",
                  detail: "no functions",
                  attested: "stage",
                },
              ],
              validated: ["pest: 412 passed"],
              skipped: [{ tool: "context7", reason: "401" }],
            },
            {
              key: "typeSafety",
              status: "reported",
              attested: "script",
              findings: 0,
              anchors: [],
              checks: [
                { id: "skill", status: "ran", detail: "", attested: "stage" },
              ],
              validated: [],
              skipped: [],
            },
            {
              key: "comments",
              status: "reported",
              attested: "script",
              findings: 0,
              anchors: [],
              checks: [
                { id: "skill", status: "ran", detail: "", attested: "stage" },
              ],
              validated: [],
              skipped: [],
            },
          ],
          notes: ["PR 117: head setup: worktree. made one."],
        },
      ],
    });
  });

  it("marks a missing expected check not_reported and says so in the roll-up", async () => {
    const { result } = await runScript([EXAMPLE_PR], {
      ...cleanFixtures(EXAMPLE_PR),
      "correctness:117": makeStageOutput("correctness", {
        checks: [{ id: "tests", status: "ran", detail: "ok" }],
      }),
    });
    const stage = stageRecord(result.record, "correctness");

    expect(stage?.checks).toEqual([
      { id: "tests", status: "ran", detail: "ok", attested: "stage" },
      {
        id: "library-docs",
        status: "not_reported",
        detail: "",
        attested: "script",
      },
      {
        id: "naming",
        status: "not_reported",
        detail: "",
        attested: "script",
      },
    ]);
    expect(result.report).toContain(
      "- correctness stage for PR 117: no report on library-docs, naming\n",
    );
  });

  it("keeps a check id nobody expected, attested by the stage", async () => {
    const { result } = await runScript([EXAMPLE_PR], {
      ...cleanFixtures(EXAMPLE_PR),
      "comments:117": makeStageOutput("comments", {
        checks: [
          { id: "skill", status: "ran", detail: "" },
          { id: "lint", status: "skipped", detail: "no config" },
        ],
      }),
    });
    const stage = stageRecord(result.record, "comments");

    expect(stage?.checks).toEqual([
      { id: "skill", status: "ran", detail: "", attested: "stage" },
      { id: "lint", status: "skipped", detail: "no config", attested: "stage" },
    ]);
    expect(result.report).not.toContain(NO_REPORT_ON);
  });

  it("treats a stage output without checks as an empty list", async () => {
    const { checks: _checks, ...bare } = makeStageOutput("typeSafety");
    const { result } = await runScript([EXAMPLE_PR], {
      ...cleanFixtures(EXAMPLE_PR),
      "typeSafety:117": bare,
    });
    const stage = stageRecord(result.record, "typeSafety");

    expect(stage?.status).toBe("reported");
    expect(stage?.checks).toEqual([
      { id: "skill", status: "not_reported", detail: "", attested: "script" },
    ]);
    expect(result.report).toContain(
      "- type safety stage for PR 117: no report on skill\n",
    );
  });

  it("records a stage that returned null as not reported", async () => {
    const { result } = await runScript([EXAMPLE_PR], {
      ...cleanFixtures(EXAMPLE_PR),
      "correctness:117": null,
    });

    expect(stageRecord(result.record, "correctness")).toEqual({
      key: "correctness",
      status: "not_reported",
      attested: "script",
      findings: null,
      anchors: [],
      checks: [
        {
          id: "tests",
          status: "not_reported",
          detail: "",
          attested: "script",
        },
        {
          id: "library-docs",
          status: "not_reported",
          detail: "",
          attested: "script",
        },
        {
          id: "naming",
          status: "not_reported",
          detail: "",
          attested: "script",
        },
      ],
      validated: [],
      skipped: [],
    });
    expect(countOccurrences(result.report, NO_REPORT_ON)).toBe(0);
  });

  it("records a dropped PR with a missing brief and three unreported stages", async () => {
    const { result } = await runScript(
      [EXAMPLE_PR],
      cleanFixtures(EXAMPLE_PR),
      {
        drop: [117],
      },
    );
    const [pr] = result.record.prs;

    expect(pr?.brief).toEqual({ status: "missing", attested: "script" });
    expect(pr?.stages.map((stage) => [stage.key, stage.status])).toEqual(
      STAGE_KEYS.map((key) => [key, "not_reported"]),
    );
    expect(pr?.notes).toEqual([
      "PR 117: the pipeline stopped before consolidation, so no stage reported",
    ]);
  });

  it("records a missing brief when the brief agent returned nothing", async () => {
    const { result } = await runScript([EXAMPLE_PR], {
      ...cleanFixtures(EXAMPLE_PR),
      "brief:117": null,
    });
    const [pr] = result.record.prs;

    expect(pr?.brief).toEqual({ status: "missing", attested: "script" });
  });

  it.each(["", "  \n\t "])(
    "records a missing brief when the brief text is blank (%j)",
    async (blank) => {
      const { result } = await runScript([EXAMPLE_PR], {
        ...cleanFixtures(EXAMPLE_PR),
        "brief:117": makeBrief({ brief: blank }),
      });
      const [pr] = result.record.prs;

      expect(pr?.brief).toEqual({ status: "missing", attested: "script" });
    },
  );

  it("matches the version in review/package.json", async () => {
    const { result } = await runScript([EXAMPLE_PR], cleanFixtures(EXAMPLE_PR));

    expect(result.record.plugin).toBe(readPluginVersion());
  });

  it("writes the record version the by-hand record writes", async () => {
    const { result } = await runScript([EXAMPLE_PR], cleanFixtures(EXAMPLE_PR));

    expect(result.record.version).toBe(RECORD_VERSION);
  });

  it("keeps the all-clear line when every check came back and nothing was skipped", async () => {
    const { result } = await runScript([EXAMPLE_PR], cleanFixtures(EXAMPLE_PR));

    expect(
      result.report.endsWith("Every stage had everything it needed.\n"),
    ).toBe(true);
  });

  it("reports the complement of the returned ids, one roll-up line per stage with a gap", {
    timeout: WHOLE_SCRIPT_TIMEOUT_MS,
  }, async () => {
    const subsetArb = (key: StageKey): fc.Arbitrary<string[]> =>
      fc.subarray(EXPECTED_CHECKS[key]);

    await fc.assert(
      fc.asyncProperty(
        subsetArb("correctness"),
        subsetArb("typeSafety"),
        subsetArb("comments"),
        async (...subsets) => {
          const [correctness = [], typeSafety = [], comments = []] = subsets;
          const returned: Record<StageKey, string[]> = {
            correctness,
            typeSafety,
            comments,
          };
          const fixtures = Object.fromEntries(
            STAGE_KEYS.map((key) => [
              `${key}:117`,
              makeStageOutput(key, {
                checks: returned[key].map((id) => ({
                  id,
                  status: "ran" as const,
                  detail: "",
                })),
              }),
            ]),
          );
          const { result } = await runScript([EXAMPLE_PR], {
            "brief:117": makeBrief(),
            ...fixtures,
          });
          const stages = result.record.prs[0]?.stages;

          for (const stage of stages ?? []) {
            const missing = stage.checks
              .filter((check) => check.status === "not_reported")
              .map((check) => check.id);

            expect(missing).toEqual(
              EXPECTED_CHECKS[stage.key].filter(
                (id) => !returned[stage.key].includes(id),
              ),
            );
          }

          const gaps = STAGE_KEYS.filter(
            (key) => returned[key].length < EXPECTED_CHECKS[key].length,
          ).length;

          expect(countOccurrences(result.report, NO_REPORT_ON)).toBe(gaps);
        },
      ),
    );
  });
});

describe("the naming record", () => {
  const ROLLUP = "naming check returned";
  const candidatePr = makePr({ candidates: CANDIDATES_PATH });

  function namingOf(record: RunRecord): unknown {
    return record.prs[0]?.naming;
  }

  function notesOf(record: RunRecord): string[] {
    return record.prs[0]?.notes ?? [];
  }

  it("keeps the rulings as returned, not cross-checked, with a roll-up line for 3", async () => {
    const rulings = [
      makeRuling(),
      makeRuling({ line: 30, name: "isReady", verdict: "flagged" }),
      makeRuling({ line: 41, name: "view", verdict: "exempt" }),
    ];
    const { result } = await runScript([candidatePr], {
      ...cleanFixtures(candidatePr),
      "correctness:117": makeStageOutput("correctness", { naming: rulings }),
    });
    const line = `PR 117: ${ROLLUP} 3 rulings, not compared with the candidate list`;

    expect(namingOf(result.record)).toEqual({ rulings, crossChecked: false });
    expect(notesOf(result.record)).toContain(line);
    expect(result.report).toContain(`- ${line}\n`);
  });

  it("says 1 ruling, not 1 rulings, for a single ruling", async () => {
    const { result } = await runScript([candidatePr], {
      ...cleanFixtures(candidatePr),
      "correctness:117": makeStageOutput("correctness", {
        naming: [makeRuling()],
      }),
    });

    expect(notesOf(result.record)).toContain(
      `PR 117: ${ROLLUP} 1 ruling, not compared with the candidate list`,
    );
  });

  it("records no rulings and a roll-up line for 0 when the output has no naming", async () => {
    const { result } = await runScript([candidatePr], {
      ...cleanFixtures(candidatePr),
      "correctness:117": makeStageOutput("correctness"),
    });

    expect(namingOf(result.record)).toEqual({
      rulings: [],
      crossChecked: false,
    });
    expect(notesOf(result.record)).toContain(
      `PR 117: ${ROLLUP} 0 rulings, not compared with the candidate list`,
    );
  });

  it("records no rulings when the correctness stage returned nothing", async () => {
    const { result } = await runScript([candidatePr], {
      ...cleanFixtures(candidatePr),
      "correctness:117": null,
    });

    expect(namingOf(result.record)).toEqual({
      rulings: [],
      crossChecked: false,
    });
  });

  it("records an empty ruling list and the 0 line when the pipeline stopped", async () => {
    const { result } = await runScript(
      [candidatePr],
      cleanFixtures(candidatePr),
      { drop: [117] },
    );

    expect(namingOf(result.record)).toEqual({
      rulings: [],
      crossChecked: false,
    });
    expect(notesOf(result.record)).toContain(
      `PR 117: ${ROLLUP} 0 rulings, not compared with the candidate list`,
    );
    expect(result.report).toContain(
      `- PR 117: ${ROLLUP} 0 rulings, not compared with the candidate list\n`,
    );
  });

  it("writes no naming object and no line for a PR without candidates, even when naming came back", async () => {
    const { result } = await runScript([EXAMPLE_PR], {
      ...cleanFixtures(EXAMPLE_PR),
      "correctness:117": makeStageOutput("correctness", {
        naming: [makeRuling()],
      }),
    });

    expect(namingOf(result.record)).toBeUndefined();
    expect(result.record.prs).toEqual([
      expect.not.objectContaining({ naming: expect.anything() }),
    ]);
    expect(result.report).not.toContain(ROLLUP);
  });

  it("reports a missing naming check id like any other", async () => {
    const { result } = await runScript([candidatePr], {
      ...cleanFixtures(candidatePr),
      "correctness:117": makeStageOutput("correctness", {
        checks: [
          { id: "tests", status: "ran", detail: "" },
          { id: "library-docs", status: "ran", detail: "" },
        ],
      }),
    });

    expect(result.report).toContain(
      "- correctness stage for PR 117: no report on naming\n",
    );
  });
});

describe("the record the workflow returns", () => {
  const candidatePr = makePr({ candidates: CANDIDATES_PATH });

  it("matches run-record.schema.json with and without a candidates file", async () => {
    const withNaming = await runScript([candidatePr], {
      ...cleanFixtures(candidatePr),
      "correctness:117": makeStageOutput("correctness", {
        naming: [makeRuling(), makeRuling({ line: 30, verdict: "flagged" })],
      }),
    });
    const without = await runScript([EXAMPLE_PR], cleanFixtures(EXAMPLE_PR));

    expect(withNaming.result.record.prs[0]?.naming).toBeDefined();
    expect(without.result.record.prs[0]?.naming).toBeUndefined();
    expect(validateRecord(withNaming.result.record)).toEqual([]);
    expect(validateRecord(without.result.record)).toEqual([]);
  });

  it("matches the schema for a blank brief, a stage that returned nothing and a dropped PR", async () => {
    const blank = await runScript([EXAMPLE_PR], {
      ...cleanFixtures(EXAMPLE_PR),
      "brief:117": makeBrief({ brief: " \n" }),
      "correctness:117": null,
    });
    const dropped = await runScript([candidatePr], cleanFixtures(candidatePr), {
      drop: [117],
    });

    expect(blank.result.record.prs[0]?.brief).toEqual({
      status: "missing",
      attested: "script",
    });
    expect(validateRecord(blank.result.record)).toEqual([]);
    expect(validateRecord(dropped.result.record)).toEqual([]);
  });
});
