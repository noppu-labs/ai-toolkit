import { describe, expect, it } from "vitest";
import {
  SKILL_SUMMARIES,
  type SkillSummaries,
  skillSummary,
} from "./skill-summaries.ts";

describe("locales/en/skills.json", () => {
  it("keeps every summary to one plain, non-empty line", () => {
    const summaries = Object.values(SKILL_SUMMARIES).flatMap((skills) =>
      Object.values(skills),
    );
    for (const summary of summaries) {
      expect(summary.trim()).not.toBe("");
      expect(summary).not.toMatch(/\n/);
    }
  });
});

describe("skillSummary", () => {
  const source: SkillSummaries = { review: { "pr-review": "Reviews a PR." } };

  it("uses the locale summary when there is one", () => {
    expect(
      skillSummary(
        "review",
        { name: "pr-review", description: "Orchestrate a review. Use when…" },
        source,
      ),
    ).toBe("Reviews a PR.");
  });

  it("falls back to the first sentence of the SKILL.md description", () => {
    expect(
      skillSummary(
        "review",
        { name: "new-skill", description: "Does a new thing. Use when…" },
        source,
      ),
    ).toBe("Does a new thing.");
    expect(
      skillSummary(
        "unknown",
        { name: "x", description: "Plugin not in the file. More." },
        source,
      ),
    ).toBe("Plugin not in the file.");
  });
});
