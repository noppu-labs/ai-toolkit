import { describe, expect, it } from "vitest";
import { firstSentence } from "./first-sentence.ts";

describe("firstSentence", () => {
  it.each([
    ["Thin controllers. Use when creating them.", "Thin controllers."],
    ["Is it typed? Check the diff.", "Is it typed?"],
    ["Uses PHP 8.x patterns. Use when reviewing.", "Uses PHP 8.x patterns."],
    ["  No full stop at all  ", "No full stop at all"],
  ])("cuts %j to %j", (text, expected) => {
    expect(firstSentence(text)).toBe(expected);
  });
});
