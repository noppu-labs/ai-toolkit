import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { legacySkillsUrl } from "./legacy-links.ts";

describe("legacySkillsUrl", () => {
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
    expect(legacySkillsUrl(search)).toBe(expected);
  });

  it.each(["", "?utm=x", "?q=", "?other=1&skill=", "?"])(
    "leaves %j on the home page",
    (search) => {
      expect(legacySkillsUrl(search)).toBeNull();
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
          const result = legacySkillsUrl(`?${search.toString()}`);
          const names = [
            ...new URLSearchParams(result?.split("?")[1] ?? "").keys(),
          ];

          expect(result?.startsWith("/skills?")).toBe(true);
          expect(names).toEqual(["skill", "plugin", "q"]);
        },
      ),
    );
  });
});
