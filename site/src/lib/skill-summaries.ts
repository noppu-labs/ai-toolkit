import summaries from "@/locales/en/skills.json";
import type { SkillEntry } from "../catalog-types.ts";
import { firstSentence } from "./first-sentence.ts";

/** Plain-language summaries of the skills, by plugin, then skill. */
export type SkillSummaries = Readonly<
  Record<string, Readonly<Record<string, string>>>
>;

/** One-line summaries for people browsing; SKILL.md descriptions are written for agents deciding when to load a skill. */
export const SKILL_SUMMARIES: SkillSummaries = summaries;

/** A skill's summary, or the first sentence of its SKILL.md description when the locale file has none. */
export function skillSummary(
  plugin: string,
  skill: Pick<SkillEntry, "name" | "description">,
  source: SkillSummaries = SKILL_SUMMARIES,
): string {
  return source[plugin]?.[skill.name] ?? firstSentence(skill.description);
}
