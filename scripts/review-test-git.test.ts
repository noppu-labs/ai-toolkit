import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { makeSandbox, type Sandbox } from "./review-test-git.ts";

const sandbox: Sandbox = makeSandbox("review-test-git-");

afterAll(() => {
  sandbox.dispose();
});

describe("makeSandbox", () => {
  it("refuses a directory that does not exist", () => {
    const missing: string = join(sandbox.root, "missing");

    expect(() => sandbox.git(missing, "status")).toThrow(
      `refusing to run in ${missing}: it does not exist`,
    );
  });

  it("refuses a directory outside its root", () => {
    const other: Sandbox = makeSandbox("review-test-git-other-");

    try {
      expect(() => sandbox.git(other.root, "status")).toThrow(
        `refusing to run in ${other.root}: it is outside ${sandbox.root}`,
      );
    } finally {
      other.dispose();
    }
  });

  it("names the git command that failed", () => {
    const dir: string = sandbox.makeDir("plain");

    expect(() => sandbox.git(dir, "rev-parse", "HEAD")).toThrow(
      /^git rev-parse HEAD failed: fatal: /,
    );
  });
});
