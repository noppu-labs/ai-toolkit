import { join } from "node:path";
import { pathToFileURL } from "node:url";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Chunk as BuiltChunk } from "./helpers.ts";

type ChangedFile = { path: string; lines: number };
type Chunk = Pick<BuiltChunk, "lines" | "files">;
type Limits = { splitOver?: number; budget?: number; maxChunks?: number };
type PlanModule = {
  SPLIT_OVER: number;
  CHUNK_BUDGET: number;
  MAX_CHUNKS: number;
  planChunks: (files: readonly ChangedFile[], limits?: Limits) => Chunk[];
};

const { SPLIT_OVER, CHUNK_BUDGET, MAX_CHUNKS, planChunks }: PlanModule =
  (await import(
    pathToFileURL(
      join(
        import.meta.dirname,
        "..",
        "..",
        "review",
        "skills",
        "pr-review",
        "scripts",
        "lib",
        "chunks",
        "plan.mjs",
      ),
    ).href
  )) as PlanModule;

function makeFiles(...entries: [string, number][]): ChangedFile[] {
  return entries.map(([path, lines]) => ({ path, lines }));
}

function getTotal(files: readonly ChangedFile[]): number {
  return files.reduce((sum, file) => sum + file.lines, 0);
}

describe("planChunks", () => {
  it("splits above 4000 lines, into chunks of about the cutoff at most", () => {
    expect(SPLIT_OVER).toBe(4000);
    expect(CHUNK_BUDGET).toBe(SPLIT_OVER);
  });

  it("does not split a change at the cutoff", () => {
    const files = makeFiles(["a.ts", 2000], ["b.ts", 2000]);

    expect(planChunks(files)).toEqual([]);
  });

  it("splits a change one line over the cutoff into even chunks", () => {
    const files = makeFiles(["a.ts", 2000], ["b.ts", 2001]);

    expect(planChunks(files)).toEqual([
      { lines: 2000, files: ["a.ts"] },
      { lines: 2001, files: ["b.ts"] },
    ]);
  });

  it("orders the files by path whatever order they arrive in", () => {
    const files = makeFiles(["z.ts", 40], ["a.ts", 30], ["m.ts", 40]);

    expect(planChunks(files, { splitOver: 100, budget: 60 })).toEqual([
      { lines: 70, files: ["a.ts", "m.ts"] },
      { lines: 40, files: ["z.ts"] },
    ]);
  });

  it("makes three chunks of a change a little over twice the default budget", () => {
    const files = makeFiles(["a.ts", 2700], ["b.ts", 2700], ["c.ts", 2700]);

    expect(planChunks(files).map((chunk) => chunk.lines)).toEqual([
      2700, 2700, 2700,
    ]);
  });

  it("uses one chunk per budget of lines, rounded up", () => {
    const files = makeFiles(
      ["a.ts", 50],
      ["b.ts", 50],
      ["c.ts", 50],
      ["d.ts", 50],
      ["e.ts", 50],
    );

    expect(
      planChunks(files, { splitOver: 100, budget: 100 }).map(
        (chunk) => chunk.lines,
      ),
    ).toEqual([100, 50, 100]);
  });

  it("cuts at a directory boundary that is within a quarter of the target", () => {
    const files = makeFiles(
      ["app/a.ts", 40],
      ["app/b.ts", 40],
      ["tests/a.test.ts", 30],
      ["tests/b.test.ts", 30],
      ["tests/c.test.ts", 20],
    );

    // The even cut is at 80 lines, between app/ and tests/.
    expect(planChunks(files, { splitOver: 100, budget: 80 })).toEqual([
      { lines: 80, files: ["app/a.ts", "app/b.ts"] },
      {
        lines: 80,
        files: ["tests/a.test.ts", "tests/b.test.ts", "tests/c.test.ts"],
      },
    ]);
  });

  it("prefers the directory boundary to a nearer cut inside a directory", () => {
    const files = makeFiles(
      ["app/a.ts", 70],
      ["tests/a.test.ts", 12],
      ["tests/b.test.ts", 78],
    );

    // The target is 80: the cut after tests/a.test.ts is 2 lines away, the
    // directory boundary 10 lines away, and 10 is within a quarter of 80.
    expect(planChunks(files, { splitOver: 100, budget: 80 })).toEqual([
      { lines: 70, files: ["app/a.ts"] },
      { lines: 90, files: ["tests/a.test.ts", "tests/b.test.ts"] },
    ]);
  });

  it("cuts inside a directory when no directory boundary is near the target", () => {
    const files = makeFiles(
      ["app/a.ts", 10],
      ["tests/a.test.ts", 70],
      ["tests/b.test.ts", 80],
    );

    expect(planChunks(files, { splitOver: 100, budget: 80 })).toEqual([
      { lines: 80, files: ["app/a.ts", "tests/a.test.ts"] },
      { lines: 80, files: ["tests/b.test.ts"] },
    ]);
  });

  it("never makes more than four chunks, however large the change", () => {
    const files = makeFiles(
      ...Array.from({ length: 10 }, (_, index): [string, number] => [
        `dir${index}/a.ts`,
        4000,
      ]),
    );

    expect(MAX_CHUNKS).toBe(4);
    expect(planChunks(files).map((chunk) => chunk.lines)).toEqual([
      8000, 12000, 8000, 12000,
    ]);
  });

  it("folds a chunk under a quarter of the target into its neighbour", () => {
    const files = makeFiles(
      ["a.ts", 10],
      ["big.ts", 500],
      ["c.ts", 100],
      ["d.ts", 100],
    );

    // Three chunks with a target of about 237: the even cuts leave a.ts alone
    // with 10 lines.
    expect(
      planChunks(files, { splitOver: 100, budget: 240 }).map(
        (chunk) => chunk.files,
      ),
    ).toEqual([
      ["a.ts", "big.ts"],
      ["c.ts", "d.ts"],
    ]);
  });

  it("folds a scrap into the smaller of its two neighbours", () => {
    const files = makeFiles(["a.ts", 400], ["b.ts", 20], ["c.ts", 780]);

    // Three chunks with a target of 400: the cuts fall after a.ts and after
    // b.ts, which leaves b.ts alone between 400 lines and 780.
    expect(
      planChunks(files, { splitOver: 100, budget: 400 }).map(
        (chunk) => chunk.lines,
      ),
    ).toEqual([420, 780]);
  });

  it("makes one chunk when a single large file leaves only scraps beside it", () => {
    const files = makeFiles(
      ["a/a.ts", 10],
      ["a/b.ts", 10],
      ["big.ts", 9000],
      ["c/c.ts", 10],
      ["c/d.ts", 10],
    );

    expect(planChunks(files)).toEqual([
      {
        lines: 9040,
        files: ["a/a.ts", "a/b.ts", "big.ts", "c/c.ts", "c/d.ts"],
      },
    ]);
  });

  it("does not split a file, so a large one makes its chunk larger than the budget", () => {
    const files = makeFiles(["a.ts", 50], ["big.ts", 350], ["c.ts", 200]);

    expect(planChunks(files, { splitOver: 100, budget: 200 })).toEqual([
      { lines: 50, files: ["a.ts"] },
      { lines: 350, files: ["big.ts"] },
      { lines: 200, files: ["c.ts"] },
    ]);
  });

  it("returns one chunk when a single file holds every line", () => {
    const files = makeFiles(["big.ts", 500], ["logo.png", 0]);

    expect(planChunks(files, { splitOver: 100, budget: 200 })).toEqual([
      { lines: 500, files: ["big.ts", "logo.png"] },
    ]);
  });

  it("keeps a file that counts no lines in the chunk its path falls in", () => {
    const files = makeFiles(
      ["app/a.ts", 60],
      ["app/package-lock.json", 0],
      ["tests/a.test.ts", 60],
    );

    expect(planChunks(files, { splitOver: 100, budget: 60 })).toEqual([
      { lines: 60, files: ["app/a.ts", "app/package-lock.json"] },
      { lines: 60, files: ["tests/a.test.ts"] },
    ]);
  });

  const filesArb: fc.Arbitrary<ChangedFile[]> = fc
    .uniqueArray(
      fc
        .tuple(
          fc.constantFrom("app", "app/Http", "tests", "docs"),
          fc.stringMatching(/^[a-z]{1,6}\.ts$/),
        )
        .map(([dir, name]) => `${dir}/${name}`),
      { minLength: 1, maxLength: 40 },
    )
    .chain((paths) =>
      fc
        .tuple(...paths.map(() => fc.integer({ min: 0, max: 400 })))
        .map((sizes) =>
          paths.map((path, index) => ({ path, lines: sizes[index] ?? 0 })),
        ),
    );
  const limitsArb: fc.Arbitrary<Required<Limits>> = fc.record({
    splitOver: fc.integer({ min: 0, max: 600 }),
    budget: fc.integer({ min: 1, max: 600 }),
    maxChunks: fc.integer({ min: 1, max: 8 }),
  });

  it("puts every file in exactly one chunk, in path order", () => {
    fc.assert(
      fc.property(filesArb, limitsArb, (files, limits) => {
        fc.pre(getTotal(files) > limits.splitOver);

        const chunks = planChunks(files, limits);
        const sorted = files.map((file) => file.path).sort();

        expect(chunks.flatMap((chunk) => chunk.files)).toEqual(sorted);
      }),
    );
  });

  it("leaves no chunk under a quarter of the target beside another one", () => {
    fc.assert(
      fc.property(filesArb, limitsArb, (files, limits) => {
        const chunks = planChunks(files, limits);
        const total = getTotal(files);
        const count = Math.min(
          Math.ceil(total / limits.budget),
          limits.maxChunks,
        );

        fc.pre(chunks.length > 1);

        for (const chunk of chunks) {
          expect(chunk.lines).toBeGreaterThanOrEqual(total / count / 4);
        }
      }),
    );
  });

  it("counts every line once and never makes a chunk with no lines", () => {
    fc.assert(
      fc.property(filesArb, limitsArb, (files, limits) => {
        fc.pre(getTotal(files) > limits.splitOver);

        const chunks = planChunks(files, limits);
        const sizes = new Map(files.map((file) => [file.path, file.lines]));

        for (const chunk of chunks) {
          expect(chunk.lines).toBeGreaterThan(0);
          expect(chunk.lines).toBe(
            chunk.files.reduce((sum, path) => sum + (sizes.get(path) ?? 0), 0),
          );
        }

        expect(chunks.reduce((sum, chunk) => sum + chunk.lines, 0)).toBe(
          getTotal(files),
        );
      }),
    );
  });

  it("splits exactly the changes over the cutoff", () => {
    fc.assert(
      fc.property(filesArb, limitsArb, (files, limits) => {
        const chunks = planChunks(files, limits);

        expect(chunks.length > 0).toBe(getTotal(files) > limits.splitOver);
      }),
    );
  });

  it("never makes more chunks than the budget calls for, nor one far over the target", () => {
    fc.assert(
      fc.property(filesArb, limitsArb, (files, limits) => {
        const chunks = planChunks(files, limits);
        const total = getTotal(files);
        const count = Math.min(
          Math.ceil(total / limits.budget),
          limits.maxChunks,
        );
        const target = total / count;
        const largest = Math.max(...files.map((file) => file.lines));

        expect(chunks.length).toBeLessThanOrEqual(Math.max(count, 1));

        // A chunk can take in a scrap from each side, each under a quarter of
        // the target.
        for (const chunk of chunks) {
          expect(chunk.lines).toBeLessThanOrEqual(
            target + Math.max(largest, target / 2) + target / 2,
          );
        }
      }),
    );
  });
});
