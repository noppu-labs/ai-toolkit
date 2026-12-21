import { describe, expect, it } from "vitest";
import { inRepoVerifyCommand, resolveSecurity } from "./security.ts";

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
