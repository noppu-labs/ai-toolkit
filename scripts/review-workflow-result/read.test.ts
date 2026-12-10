import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  makeDir,
  registerSandbox,
  run,
  wrap,
  writeOutputFile,
} from "./helpers.ts";

registerSandbox();

describe("read", () => {
  it("writes the report byte for byte and prints its size", () => {
    const dir = makeDir("bytes");
    const report = "total: $order->total <b>bold</b> café\n";
    const file = writeOutputFile(dir, wrap({ report, counts: [] }));
    const out = join(dir, "out");
    const outcome = run(dir, "read", file, "--dir", out);

    expect(outcome.status).toBe(0);
    expect(outcome.json).toMatchObject({
      ok: true,
      report: join(out, "report.md"),
      bytes: Buffer.byteLength(report),
      transport: "output-file",
    });
    expect(readFileSync(join(out, "report.md"))).toEqual(Buffer.from(report));
  });

  it("prints counts as given and a null record", () => {
    const dir = makeDir("counts");
    const counts = [{ stage: "correctness", n: 3 }];
    const file = writeOutputFile(dir, wrap({ report: "r", counts }));
    const outcome = run(dir, "read", file, "--dir", join(dir, "o"));

    expect(outcome.json.counts).toEqual(counts);
    expect(outcome.json.record).toBeNull();
  });

  it("prints null counts when the result has none", () => {
    const dir = makeDir("nocounts");
    const file = writeOutputFile(dir, wrap({ report: "r" }));
    const outcome = run(dir, "read", file, "--dir", join(dir, "o"));

    expect(outcome.json.counts).toBeNull();
  });

  it("accepts --dir before the file", () => {
    const dir = makeDir("order");
    const file = writeOutputFile(dir, wrap({ report: "r" }));
    const outcome = run(dir, "read", "--dir", join(dir, "o"), file);

    expect(outcome.status).toBe(0);
  });

  it("creates the directory when it does not exist", () => {
    const dir = makeDir("mkdir");
    const file = writeOutputFile(dir, wrap({ report: "r" }));
    const out = join(dir, "a", "b");

    run(dir, "read", file, "--dir", out);

    expect(existsSync(join(out, "report.md"))).toBe(true);
  });

  it("replaces a symbolic link at report.md and leaves its target alone", () => {
    const dir = makeDir("report-link");
    const out = join(dir, "out");
    const victim = join(dir, "victim.txt");
    const file = writeOutputFile(dir, wrap({ report: "fresh" }));

    mkdirSync(out);
    writeFileSync(victim, "untouched");
    symlinkSync(victim, join(out, "report.md"));

    const outcome = run(dir, "read", file, "--dir", out);

    expect(outcome.status).toBe(0);
    expect(readFileSync(victim, "utf8")).toBe("untouched");
    expect(lstatSync(join(out, "report.md")).isSymbolicLink()).toBe(false);
    expect(readFileSync(join(out, "report.md"), "utf8")).toBe("fresh");
  });

  it("refuses a directory at report.md", () => {
    const dir = makeDir("report-dir");
    const out = join(dir, "out");
    const file = writeOutputFile(dir, wrap({ report: "r" }));

    mkdirSync(join(out, "report.md"), { recursive: true });

    const outcome = run(dir, "read", file, "--dir", out);

    expect(outcome.status).toBe(1);
    expect(outcome.json).toMatchObject({ ok: false, reason: "bad-value" });
  });

  describe("refusals", () => {
    const cases: [string, string, (dir: string) => string][] = [
      [
        "symlink",
        "a symlink",
        (dir: string): string => {
          const target = writeOutputFile(dir, wrap({ report: "r" }));
          const link = join(dir, "link.output");

          symlinkSync(target, link);

          return link;
        },
      ],
      [
        "not-a-file",
        "a directory",
        (dir: string): string => {
          const sub = join(dir, "sub");

          mkdirSync(sub);

          return sub;
        },
      ],
      [
        "unreadable",
        "a missing path",
        (dir: string): string => join(dir, "missing"),
      ],
      [
        "not-json",
        "a file cut mid-string",
        (dir: string): string =>
          writeOutputFile(dir, '{"result":{"report":"cut off'),
      ],
      [
        "no-report",
        "an empty object",
        (dir: string): string => writeOutputFile(dir, {}),
      ],
      [
        "no-report",
        "a null result",
        (dir: string): string => writeOutputFile(dir, { result: null }),
      ],
      [
        "no-report",
        "a numeric report",
        (dir: string): string =>
          writeOutputFile(dir, { result: { report: 7 } }),
      ],
    ];

    it.each(cases)("refuses with %s for %s", (reason, _name, prepare) => {
      const dir = makeDir(reason);
      const out = join(dir, "out");
      const outcome = run(dir, "read", prepare(dir), "--dir", out);

      expect(outcome.status).toBe(1);
      expect(outcome.json).toMatchObject({ ok: false, reason });
      expect(existsSync(join(out, "report.md"))).toBe(false);
    });
  });

  it("refuses when --dir is missing", () => {
    const dir = makeDir("usage");
    const file = writeOutputFile(dir, wrap({ report: "r" }));
    const outcome = run(dir, "read", file);

    expect(outcome.status).toBe(1);
    expect(outcome.json).toMatchObject({ ok: false, reason: "usage" });
  });

  it("refuses an unknown subcommand", () => {
    const outcome = run(makeDir("unknown"), "bogus");

    expect(outcome.status).toBe(1);
    expect(outcome.json).toMatchObject({ ok: false, reason: "usage" });
  });

  it("reads back any report it was given", () => {
    const dir = makeDir("prop");
    const out = join(dir, "out");

    fc.assert(
      fc.property(
        fc.oneof(fc.string(), fc.string({ unit: "binary" })),
        (report) => {
          const file = writeOutputFile(dir, wrap({ report }));

          run(dir, "read", file, "--dir", out);

          expect(readFileSync(join(out, "report.md"), "utf8")).toBe(report);
        },
      ),
      { numRuns: 25 },
    );
  });
});
