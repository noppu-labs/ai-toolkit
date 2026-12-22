import fc from "fast-check";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type Mock,
  vi,
} from "vitest";
import SCRIPT from "./scripts/legacy-skills-redirect.js?raw";

interface Run {
  replace: Mock<(url: string) => void>;
  /** The root element's `visibility` after the script ran. */
  visibility: () => string;
  /** Its `visibility` at each call of `replace`. */
  hiddenAtReplace: string[];
}

/** Runs the script against a page at `search` and `hash`. */
function runPage(search: string, hash = ""): Run {
  const style = { visibility: "" };
  const hiddenAtReplace: string[] = [];
  const replace = vi.fn<(url: string) => void>(() => {
    hiddenAtReplace.push(style.visibility);
  });
  new Function("location", "document", SCRIPT)(
    { search, hash, replace },
    { documentElement: { style } },
  );

  return { replace, hiddenAtReplace, visibility: () => style.visibility };
}

/** Runs the script against a page at `search`, giving back its `location.replace`. */
function runScript(search: string): Run["replace"] {
  return runPage(search).replace;
}

describe("the legacy skills redirect script", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["?skill=pr-review", "/skills?skill=pr-review"],
    // biome-ignore lint/security/noSecrets: a query string, not a secret.
    ["?q=dto&plugin=laravel&utm=x", "/skills?plugin=laravel&q=dto"],
    ["?plugin=laravel", "/skills?plugin=laravel"],
    [
      "?skill=deep&plugin=investigate&q=x",
      "/skills?skill=deep&plugin=investigate&q=x",
    ],
    ["?q=a%20b", "/skills?q=a+b"],
  ])("sends %s to %s", (search, expected) => {
    expect(runScript(search).mock.calls).toEqual([[expected]]);
  });

  it.each(["", "?utm=x", "?q=", "?other=1&skill=", "?"])(
    "leaves %j on the home page, in view",
    (search) => {
      const run = runPage(search, "#skills");

      expect(run.replace).not.toHaveBeenCalled();
      expect(run.visibility()).toBe("");
    },
  );

  it.each([
    ["?plugin=review", "#skills", "/skills?plugin=review#skills"],
    ["?plugin=review", "", "/skills?plugin=review"],
  ])("sends %s%s to %s", (search, hash, expected) => {
    expect(runPage(search, hash).replace.mock.calls).toEqual([[expected]]);
  });

  it("hides the home page before it asks for /skills", () => {
    expect(runPage("?skill=pr-review").hiddenAtReplace).toEqual(["hidden"]);
  });

  it("shows the home page again when /skills has not arrived after 3 seconds", () => {
    const run = runPage("?skill=pr-review");

    expect(run.visibility()).toBe("hidden");
    vi.advanceTimersByTime(2999);
    expect(run.visibility()).toBe("hidden");
    vi.advanceTimersByTime(1);
    expect(run.visibility()).toBe("");
  });

  it("schedules nothing when it does not redirect", () => {
    runPage("?utm=x");

    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps only the three catalogue parameters, in a fixed order", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 12 }),
        fc.string({ minLength: 1, maxLength: 12 }),
        fc.string({ minLength: 1, maxLength: 12 }),
        (skill, plugin, q) => {
          const search = new URLSearchParams({ q, utm: "x", plugin, skill });
          const replace = runScript(`?${search.toString()}`);
          const [result = ""] = replace.mock.calls[0] ?? [];
          const names = [
            ...new URLSearchParams(result.split("?")[1] ?? "").keys(),
          ];

          expect(result.startsWith("/skills?")).toBe(true);
          expect(names).toEqual(["skill", "plugin", "q"]);
        },
      ),
    );
  });

  it("never navigates without a non-empty catalogue value", () => {
    const other = fc.tuple(
      fc.string().filter((name) => !["skill", "plugin", "q"].includes(name)),
      fc.string(),
    );
    const empty = fc.tuple(
      fc.constantFrom("skill", "plugin", "q"),
      fc.constant(""),
    );

    fc.assert(
      fc.property(fc.array(fc.oneof(other, empty)), (pairs) => {
        const search = new URLSearchParams(pairs);

        const run = runPage(`?${search.toString()}`);

        expect(run.replace).not.toHaveBeenCalled();
        expect(run.visibility()).toBe("");
      }),
    );
  });
});
