import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

const root: string = join(import.meta.dirname, "..", "..");

const { SPLIT_OVER }: { SPLIT_OVER: number } = (await import(
  pathToFileURL(
    join(
      root,
      "review",
      "skills",
      "pr-review",
      "scripts",
      "lib",
      "chunks",
      "plan.mjs",
    ),
  ).href
)) as { SPLIT_OVER: number };

// Every text that tells a reader where the split starts.
const TEXTS: readonly string[] = [
  "review/skills/pr-review/SKILL.md",
  "review/README.md",
  "docs/ARCHITECTURE.md",
  "docs/SECURITY_ASSESSMENT.md",
  "site/src/content/plugins/review.yaml",
];

function listCutoffs(path: string): string[] {
  const text = readFileSync(join(root, path), "utf8").replace(/\s+/g, " ");

  return [...text.matchAll(/over (\d{1,3}(?:,\d{3})+) lines/g)].map(
    (match) => match[1] ?? "",
  );
}

describe("the split cutoff in prose", () => {
  for (const path of TEXTS) {
    it(`matches the script's cutoff in ${path}`, () => {
      const cutoffs = listCutoffs(path);

      expect(cutoffs.length).toBeGreaterThan(0);
      expect(new Set(cutoffs)).toEqual(
        new Set([SPLIT_OVER.toLocaleString("en-US")]),
      );
    });
  }
});
