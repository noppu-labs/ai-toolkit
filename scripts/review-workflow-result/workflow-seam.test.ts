import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CANDIDATES_PATH,
  cleanFixtures,
  makePr,
  makeRuling,
  makeStageOutput,
  runScript,
} from "../review-workflow/helpers.ts";
import { validateRecord } from "../run-record-schema.ts";
import {
  makeDir,
  readRecord,
  registerSandbox,
  run,
  wrap,
  writeOutputFile,
} from "./helpers.ts";

registerSandbox();

const ROLLUP = "naming check returned";

describe("the workflow's record read back", () => {
  it("stays valid when stages return properties the schemas do not forbid", async () => {
    const pr = makePr({ candidates: CANDIDATES_PATH });
    const ruling = {
      ...makeRuling({ name: "skipNotification" }),
      proposed: "skipsNotification",
    };
    const { result } = await runScript([pr], {
      ...cleanFixtures(pr),
      "correctness:117": makeStageOutput("correctness", {
        naming: [ruling],
        skipped: [
          { tool: "context7", reason: "401", severity: "high" } as never,
        ],
      }),
    });
    const dir = makeDir("seam");
    const list = join(dir, "candidates.json");
    const out = join(dir, "out");

    writeFileSync(
      list,
      JSON.stringify({
        ok: true,
        candidates: [
          { path: ruling.path, line: ruling.line, name: ruling.name },
          { path: ruling.path, line: 40, name: "other" },
        ],
      }),
    );

    const outcome = run(
      dir,
      "read",
      writeOutputFile(dir, wrap(result)),
      "--dir",
      out,
      "--candidates",
      `117=${list}`,
    );
    const record = readRecord(outcome.json.record as string);
    const report = readFileSync(join(out, "report.md"), "utf8");
    const written = result.report
      .split("\n")
      .find((line) => line.includes(ROLLUP));

    expect(outcome.json).toMatchObject({ ok: true, warnings: [] });
    expect(validateRecord(record)).toEqual([]);
    expect(written).toBeDefined();
    expect(report).not.toContain(written as string);
    expect(report).toContain("naming check ruled on 1 of 2 added functions");
  });
});
