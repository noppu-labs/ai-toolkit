import { describe, expect, it } from "vitest";
import { hookLabel } from "./hook-label";

describe("hookLabel", () => {
  it.each([
    [[], "PreToolUse"],
    [["Bash"], "PreToolUse on Bash"],
    [["Edit", "Write"], "PreToolUse on Edit and Write"],
    [["Bash", "Edit", "Write"], "PreToolUse on Bash, Edit and Write"],
  ])("labels matchers %j as %j", (matchers, expected) => {
    expect(hookLabel("PreToolUse", matchers)).toBe(expected);
  });
});
