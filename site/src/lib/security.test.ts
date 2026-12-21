import { describe, expect, it } from "vitest";
import { FIXTURE_SITE_PLUGINS } from "@/test/site-plugins";
import {
  inRepoVerifyCommand,
  resolveSecurity,
  securityRows,
} from "./security.ts";
import type { SitePluginBase } from "./site-plugins.ts";

describe("resolveSecurity", () => {
  it("gives only the repo and policy links when nothing is declared", () => {
    const security = resolveSecurity(
      "noppu-labs/opencode-cache-manager",
      undefined,
    );

    expect(security).toEqual({
      repo: "noppu-labs/opencode-cache-manager",
      repoUrl: "https://github.com/noppu-labs/opencode-cache-manager",
      policyUrl:
        "https://github.com/noppu-labs/opencode-cache-manager/security/policy",
      onYourMachine: [],
      declared: false,
    });
    expect(security).not.toHaveProperty("scorecardUrl");
    expect(security).not.toHaveProperty("bestPractices");
    expect(security).not.toHaveProperty("verify");
  });

  it("resolves every link a full block declares", () => {
    const security = resolveSecurity("noppu-labs/opencode-cache-manager", {
      scorecard: true,
      bestPractices: 16186,
      verify: { commands: ["npm audit signatures"], note: "Needs npm 9." },
      onYourMachine: ["It reads one file."],
    });

    expect(security).toEqual({
      repo: "noppu-labs/opencode-cache-manager",
      repoUrl: "https://github.com/noppu-labs/opencode-cache-manager",
      policyUrl:
        "https://github.com/noppu-labs/opencode-cache-manager/security/policy",
      scorecardUrl:
        "https://scorecard.dev/viewer/?uri=github.com/noppu-labs/opencode-cache-manager",
      bestPractices: {
        id: 16186,
        url: "https://www.bestpractices.dev/projects/16186",
        baselineUrl: "https://www.bestpractices.dev/projects/16186/baseline-1",
      },
      verify: { commands: ["npm audit signatures"], note: "Needs npm 9." },
      onYourMachine: ["It reads one file."],
      declared: true,
    });
  });

  it("leaves out the Scorecard link when scorecard is false", () => {
    const security = resolveSecurity("noppu-labs/x", { scorecard: false });

    expect(security.declared).toBe(true);
    expect(security).not.toHaveProperty("scorecardUrl");
  });

  it("leaves out the verify note when none is declared", () => {
    const security = resolveSecurity("noppu-labs/x", {
      verify: { commands: ["a"] },
    });

    expect(security.verify).toEqual({ commands: ["a"] });
  });
});

describe("inRepoVerifyCommand", () => {
  it("names the tarball and the repo", () => {
    expect(inRepoVerifyCommand("review", "0.16.0")).toBe(
      "gh attestation verify review-0.16.0.tgz --repo noppu-labs/ai-toolkit",
    );
  });
});

function declaring(
  plugin: SitePluginBase,
  declared: { scorecard?: boolean; bestPractices?: number },
): SitePluginBase {
  return { ...plugin, security: resolveSecurity(plugin.repo, declared) };
}

describe("securityRows", () => {
  it("gives one row per repo, in the order its first plugin appears, with every plugin of the repo", () => {
    const rows = securityRows(FIXTURE_SITE_PLUGINS);

    expect(rows.map((row) => row.repo)).toEqual([
      "noppu-labs/ai-toolkit",
      "noppu-labs/opencode-permission-reviewer",
      "noppu-labs/opencode-cache-manager",
    ]);
    expect(rows[0]?.repoUrl).toBe("https://github.com/noppu-labs/ai-toolkit");
    expect(rows[0]?.plugins).toEqual([
      { name: "review", path: "/plugins/review" },
      { name: "investigate", path: "/plugins/investigate" },
      { name: "laravel", path: "/plugins/laravel" },
      { name: "inertia-react", path: "/plugins/inertia-react" },
    ]);
  });

  it("carries Scorecard and Best Practices for the repo that declares them, and neither for one that does not", () => {
    const [toolkit, reviewer] = securityRows(FIXTURE_SITE_PLUGINS);

    expect(toolkit?.scorecardUrl).toBe(
      "https://scorecard.dev/viewer/?uri=github.com/noppu-labs/ai-toolkit",
    );
    expect(toolkit?.bestPractices).toEqual({
      id: 13473,
      url: "https://www.bestpractices.dev/projects/13473",
    });
    expect(reviewer).not.toHaveProperty("scorecardUrl");
    expect(reviewer).not.toHaveProperty("bestPractices");
  });

  it("is empty for no plugins", () => {
    expect(securityRows([])).toEqual([]);
  });

  it("throws naming the repo when its plugins disagree on Scorecard", () => {
    const [first, second] = FIXTURE_SITE_PLUGINS.slice(0, 2);
    if (first === undefined || second === undefined) {
      throw new Error("the fixture has too few plugins");
    }

    expect(() =>
      securityRows([
        declaring(first, { scorecard: true }),
        declaring(second, { scorecard: false }),
      ]),
    ).toThrow(/noppu-labs\/ai-toolkit/);
  });

  it("throws naming the repo when its plugins disagree on the Best Practices project", () => {
    const [first, second] = FIXTURE_SITE_PLUGINS.slice(0, 2);
    if (first === undefined || second === undefined) {
      throw new Error("the fixture has too few plugins");
    }

    expect(() =>
      securityRows([
        declaring(first, { bestPractices: 1 }),
        declaring(second, { bestPractices: 2 }),
      ]),
    ).toThrow(/noppu-labs\/ai-toolkit/);
    expect(() =>
      securityRows([declaring(first, { bestPractices: 1 }), second]),
    ).toThrow(/noppu-labs\/ai-toolkit/);
  });
});
