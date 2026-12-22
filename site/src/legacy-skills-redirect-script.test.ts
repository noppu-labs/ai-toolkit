import fc from "fast-check";
import { describe, expect, it, type Mock, vi } from "vitest";
import SCRIPT from "./scripts/legacy-skills-redirect.js?raw";

/** Runs the script against a page at `search`, giving back its `location.replace`. */
function runScript(search: string): Mock<(url: string) => void> {
  const replace = vi.fn<(url: string) => void>();
  new Function("location", SCRIPT)({ search, replace });

  return replace;
}

describe("the legacy skills redirect script", () => {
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
    "leaves %j on the home page",
    (search) => {
      expect(runScript(search)).not.toHaveBeenCalled();
    },
  );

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

        expect(runScript(`?${search.toString()}`)).not.toHaveBeenCalled();
      }),
    );
  });
});
