import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CANDIDATES_PATH,
  cleanFixtures,
  countOccurrences,
  EXAMPLE_FIXTURES,
  EXAMPLE_PR,
  fencedAfter,
  findPrompt,
  flatten,
  HEAD_SHA,
  makePr,
  readNamingRule,
  readSkill,
  runScript,
  STAGE_KEYS,
  STAGE_MARKERS,
  skill,
  source,
} from "./helpers.ts";

describe("PR head resolution", () => {
  it("names no head ref built from headRefName in the skill or the workflow", () => {
    expect(skill).not.toMatch(/origin\/<headRefName>/);
    expect(source).not.toMatch(/origin\/<headRefName>/);
  });

  it.each([
    ["a pull ref", "pr-review/117"],
    // biome-ignore lint/security/noSecrets: a commit SHA fixture, not a secret
    ["a bare SHA", "59867ee01a72ef9bd06c524fa9650d4cdc74b9ac"],
  ])(
    "fills <HEAD> with headSha when head is %s, in the brief's in-place check and worktree fallback",
    async (_label, head) => {
      const run = await runScript([{ ...EXAMPLE_PR, head }], EXAMPLE_FIXTURES);
      const prompt = findPrompt(run, "brief:117").prompt;

      expect(prompt).toContain(
        `\`git rev-parse HEAD\` equals \`git rev-parse ${HEAD_SHA}\``,
      );
      expect(prompt).toContain(
        `git worktree add <scratch>/pr-review-<number> ${HEAD_SHA}`,
      );
      expect(prompt).not.toContain("<HEAD>");
    },
  );

  // `refs/pr-review/<n>` is shared by every worktree of a clone, so a second
  // review of the same PR can move it while this run's agents still read it.
  it("never hands the movable head ref to the brief or a stage", async () => {
    const run = await runScript([EXAMPLE_PR], EXAMPLE_FIXTURES);

    expect(run.prompts).toHaveLength(4);

    for (const { label, prompt } of run.prompts) {
      expect(prompt, label).not.toContain(EXAMPLE_PR.head);
      expect(prompt.replace(/\s+/g, " "), label).toContain(
        `Base ref origin/main, head ref ${EXAMPLE_PR.headSha}.`,
      );
    }
  });
});

describe("head guard", () => {
  const guard: string =
    readSkill("skills", "correctness-review")
      .split("\n")
      .find((line) => line.startsWith("- Read files as they are at the head."))
      ?.slice(2) ?? "";

  it("starts from the sentence correctness-review states", () => {
    expect(guard).toBe(
      "Read files as they are at the head. When the working tree is not a clean checkout of `<head>`, read them with `git show <head>:<path>` and search them with `git grep <pattern> <head>`.",
    );
  });

  it.each(["type-safety-review", "comment-audit", "pr-comments"])(
    "is worded the same in %s",
    (name) => {
      expect(flatten(readSkill("skills", name))).toContain(guard);
    },
  );

  it.each([
    "Correctness stage, the first pass:",
    ...Object.values(STAGE_MARKERS),
  ])('is a paragraph of its own in the template under "%s"', (marker) => {
    const paragraphs = fencedAfter(marker).split("\n\n");

    expect(paragraphs.map(flatten)).toContain(guard);
  });

  it("reaches every stage prompt of the workflow with the head filled in", async () => {
    const run = await runScript([EXAMPLE_PR], EXAMPLE_FIXTURES);
    const filled = guard.replaceAll("<head>", EXAMPLE_PR.headSha);

    for (const key of STAGE_KEYS) {
      expect(
        findPrompt(run, `${key}:117`).prompt.replace(/\s+/g, " "),
      ).toContain(filled);
    }
  });

  it("is in all four templates of the OpenCode pr-review", () => {
    const override = flatten(readSkill("opencode", "skills", "pr-review"));

    expect(countOccurrences(override, guard)).toBe(4);
    expect(countOccurrences(flatten(skill), guard)).toBe(4);
  });
});

describe("correctness-review naming check", () => {
  const correctness: string = readSkill("skills", "correctness-review");

  it("excludes naming in the drop rule except a name that contradicts its signature", () => {
    expect(correctness).toMatch(
      /^ {2}- style, naming, formatting, and design preference, except a name that contradicts its signature/m,
    );
  });

  it("grades a contradicting name as a harmless Convention finding in the reading rules", () => {
    const readingRules = correctness.slice(
      correctness.indexOf("## Reading rules"),
      correctness.indexOf("## Angles"),
    );

    expect(readingRules).toMatch(/contradicts[\s\S]*harmless[\s\S]*Convention/);
  });

  it("flags a boolean name only when the method changes no state", () => {
    expect(correctness).toMatch(
      /returns a boolean, changes no state, and its name reads as a command/,
    );
    expect(correctness).toMatch(/reports whether it succeeded keeps its verb/);
  });
});

describe("type-safety-review PHP-6 wiring", () => {
  const typeSafety: string = readSkill("skills", "type-safety-review");
  const php: string = readFileSync(
    join(
      import.meta.dirname,
      "..",
      "..",
      "review",
      "skills",
      "type-safety-review",
      "references",
      "php.md",
    ),
    "utf8",
  );
  const taxonomy: string = readFileSync(
    join(
      import.meta.dirname,
      "..",
      "..",
      "review",
      "skills",
      "pr-comments",
      "references",
      "taxonomy.md",
    ),
    "utf8",
  );

  it("lists PHP-1 to PHP-6 in the rules, the counts, and the severity tiers", () => {
    expect(typeSafety).toContain("Rule ids are `PHP-1` through `PHP-6`");
    expect(typeSafety).toContain("every id from `PHP-1` to `PHP-6`");
    expect(typeSafety).toContain("6. A simplification (`PHP-6`).");
  });

  it("reports a rule it did not apply, with the reason", () => {
    expect(typeSafety).toContain("and any rule not applied, with the reason");
  });

  it("maps PHP-6 to the Simplification label", () => {
    expect(taxonomy).toMatch(/^\| `PHP-6` .*\| Simplification \|$/m);
  });

  it("gates PHP-6 on the lower of the platform and required PHP versions", () => {
    expect(php).toContain(
      "take the lower of `config.platform.php` and the lowest version `require.php` allows",
    );
  });

  it("keeps callables a framework resolves, serialises, or compares, and constant expressions", () => {
    expect(php).toMatch(/resolves through its container/);
    expect(php).toMatch(/serialised/);
    expect(php).toContain(
      "or part of a constant expression (an attribute argument, a constant, a property or parameter default)",
    );
  });

  it("keeps a closure whose return value the receiver reads and the rewrite would change", () => {
    expect(php).toContain("`Collection::each()` stops at the first `false`");
    expect(php).toContain(
      "A target that returns `void`, or a receiver that ignores the return value",
    );
  });

  it("does not propose a first-class callable as the argument of call_user_func", () => {
    expect(php).not.toContain("`call_user_func`");
  });

  it("keeps closures whose receiver is nullsafe or evaluated per call", () => {
    expect(php).toMatch(/nullsafe/);
    expect(php).toMatch(/evaluated on every call/);
  });

  it("allows static and function callables in constant expressions from PHP 8.5", () => {
    expect(php).toContain(
      "When the project's minimum is PHP 8.5 or higher, a first-class callable of a function or a static method does compile there and stays a finding",
    );
  });

  it("keeps a readonly non-nullable receiver a finding", () => {
    expect(php).toMatch(/readonly property with a non-nullable type/);
  });

  it("uses a built-in example that really receives an extra argument", () => {
    expect(php).toContain("->filter(is_numeric(...))");
    expect(php).not.toContain("->map(strtoupper(...))");
  });
});

describe("workflow result file", () => {
  const start = skill.indexOf("### Workflow path");
  const workflowPath = skill.slice(start, skill.indexOf("\n### ", start + 1));
  const firstPass = skill.slice(
    skill.indexOf("### Correctness, first pass: `code-review`"),
  );

  it("reads the workflow's report through workflow-result.mjs", () => {
    expect(workflowPath).toContain("workflow-result.mjs read");
  });

  it("takes the report for step 4 from the report file", () => {
    expect(workflowPath).toMatch(/read the `report` file it prints/);
  });

  it("names the fallback line for a notification read", () => {
    expect(workflowPath).toContain(
      "The workflow's report was read from its notification (<reason>)",
    );
  });

  it("limits the .output warning to a background subagent", () => {
    expect(firstPass).not.toContain(
      "Never read or copy the task's `.output` file",
    );
    expect(firstPass).toContain("a background subagent's `.output` file");
  });
});

describe("run record", () => {
  const start = skill.indexOf("### Workflow path");
  const workflowPath = skill.slice(start, skill.indexOf("\n### ", start + 1));
  const stepFour = skill.slice(
    skill.indexOf("## Step 4: consolidate"),
    skill.indexOf("## Step 5"),
  );

  it.each([
    "record=",
    "--record",
    "amend",
    "first-pass",
    "by-hand",
    "--transport notification",
  ])("names %s in the workflow path", (term) => {
    expect(workflowPath).toContain(term);
  });

  it("falls back to the notification when the script prints nothing", () => {
    expect(workflowPath).toMatch(/prints nothing or cannot run/);
  });

  it("ends the report with the record line", () => {
    expect(stepFour).toContain("Run record: <path>");
  });

  it("keeps a failing amend from stopping the review", () => {
    expect(workflowPath).toMatch(/never stops the review/);
  });

  it("leaves ## Input without the record argument", () => {
    const from = skill.indexOf("## Input");
    const to = skill.indexOf("## Step 1");
    const input = skill.slice(from, to);

    expect(from).toBeGreaterThanOrEqual(0);
    expect(to).toBeGreaterThan(from);
    expect(input).not.toContain("record");
  });

  it("points the prose-path fallback at the by-hand record", () => {
    const at = skill.indexOf("The Workflow tool exists only in Claude Code");
    const fallback = skill.slice(at, skill.indexOf("\n\n", at));

    expect(fallback).toContain("by-hand");
    expect(fallback).toContain("record=");
  });

  it("has a rule for a null record", () => {
    expect(workflowPath).toContain("`null`");
    expect(workflowPath).toContain("the workflow returned no run record");
  });

  it("describes the by-hand record as a marker without stage detail", () => {
    expect(workflowPath).toContain("has no stage detail");
    expect(workflowPath).not.toContain("says only that the stages ran by hand");
  });

  it("returns the record next to the report and the counts", () => {
    expect(workflowPath).toContain("returns `{ report, counts, record }`");
    expect(skill).not.toContain("returns `{ report, counts }`");
  });

  it("feeds an amend note on standard input from a quoted here-document", () => {
    expect(workflowPath).toContain(
      "workflow-result.mjs amend '<record>' note <pr> - <<'REVIEW_NOTE'\n<text>\nREVIEW_NOTE",
    );
    expect(workflowPath).toContain(
      "A quoted here-document passes the text unchanged",
    );
    expect(workflowPath).not.toMatch(/note <pr> '<text>'/);
  });

  it("covers every line this run adds to the roll-up in the note rule", () => {
    expect(workflowPath).toContain("the not-listed line of step 1");
    expect(workflowPath).toContain("each string in `warnings`");
    expect(workflowPath).toContain("the notification-fallback line");
  });

  it("times the first-pass amend for a pass that finished before the record existed", () => {
    expect(workflowPath).toContain(
      "or right after `read` (or `by-hand`) printed the record path when the pass finished before the record existed",
    );
  });

  it("tells the orchestrator how a record that was not written shows up", () => {
    expect(workflowPath).toContain("`run record not written: <detail>`");
    expect(workflowPath).toContain(
      "it prints `ok: true` and writes the report",
    );
  });

  it("states the by-hand record rule once, before the paths split", () => {
    const stepStart = skill.indexOf("## Step 3: run the passes");
    const rule = skill.indexOf(
      "When `record=<path>` was given and the stages run by hand",
    );

    expect(rule).toBeGreaterThan(stepStart);
    expect(rule).toBeLessThan(skill.indexOf("### Workflow path"));
    expect(skill.slice(rule, skill.indexOf("\n\n", rule))).toContain(
      "end the report with the `Run record:` line",
    );
  });

  it("lets the merge add the lines other sections ask for", () => {
    expect(stepFour).toContain(
      "add the stack-top lines, the cleanup lines, and the lines step 1 and the Workflow path section ask for there too.",
    );
    expect(stepFour).not.toContain("add only the stack-top lines");
  });

  it("states the final-line rule for both paths", () => {
    expect(workflowPath).toMatch(/`by-hand` printed `ok: true`/);
    expect(stepFour).toContain("on the by-hand path too");
  });
});

describe("the naming rule", () => {
  it("is the correctness-review bullet, word for word", async () => {
    const pr = makePr({ candidates: CANDIDATES_PATH });
    const run = await runScript([pr], cleanFixtures(pr));
    const bullet = readNamingRule();

    expect(bullet.split("\n").length).toBeGreaterThan(4);
    expect(findPrompt(run, "correctness:117").prompt).toContain(
      `\n\n${bullet}\n\n`,
    );
  });
});

describe("the naming rule's convention exemption", () => {
  it("names the files the stage can read, in both copies", async () => {
    const pr = makePr({ candidates: CANDIDATES_PATH });
    const run = await runScript([pr], cleanFixtures(pr));
    const prompt = findPrompt(run, "correctness:117").prompt;
    const wording =
      "when the repository's CLAUDE.md or AGENTS.md sets a different naming convention";

    expect(readNamingRule()).toContain(wording);
    expect(prompt).toContain(wording);
    expect(prompt).not.toContain("instruction files read above");
  });
});

describe("naming candidates", () => {
  const start = skill.indexOf("### List the added functions");
  const listing = skill.slice(start, skill.indexOf("\n### ", start + 1));
  const workflowStart = skill.indexOf("### Workflow path");
  const workflowPath = skill.slice(
    workflowStart,
    skill.indexOf("\n### ", workflowStart + 1),
  );

  it("says read compares the rulings, and states the known misses as the script behaves", () => {
    expect(listing).toContain(
      "`read` later compares the stage's naming rulings",
    );
    expect(listing).not.toContain("the stage later compares");
    expect(listing).toContain(
      "a TypeScript interface member or a method whose `{` is on the next line when it has no written return type",
    );
  });

  it("describes the list script and its output file in its own subsection", () => {
    expect(start).toBeGreaterThan(-1);
    expect(listing).toContain("added-functions.mjs");
    expect(listing).toContain("--out");
  });

  it("sits after sizing and before the head is set up", () => {
    expect(start).toBeGreaterThan(skill.indexOf("### Size each PR"));
    expect(start).toBeLessThan(skill.indexOf("### Set up the head"));
  });

  it("falls back to no list and says so in the report", () => {
    expect(listing).toContain("## Not available in this run");
  });

  it("names the candidates arg and the read flag on the workflow path", () => {
    expect(workflowPath).toContain("`candidates`");
    expect(workflowPath).toContain("--candidates '<number>=");
    expect(workflowPath).toContain("`warnings`");
  });

  it("asks for an absolute candidates path and shows an example", () => {
    expect(workflowPath).toContain("the absolute path of that PR's file");
    expect(workflowPath).toContain('"candidates": "<dir>/candidates-117.json"');
    expect(workflowPath).toContain("written out as an absolute path");
  });

  it("repeats the candidates arguments when read runs again after a relaunch", () => {
    expect(workflowPath).toMatch(
      /After a relaunch, run `read` again with .*the same `--candidates` arguments, and add `--keep`/,
    );
  });

  it("quotes the candidates path in the read example", () => {
    expect(workflowPath).toContain(
      "--candidates '117=<dir>/candidates-117.json'",
    );
  });

  it("keeps added-functions.mjs out of the OpenCode skill", () => {
    expect(readSkill("opencode", "skills", "pr-review")).not.toContain(
      "added-functions.mjs",
    );
  });
});
