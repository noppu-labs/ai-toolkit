import { describe, expect, it } from "vitest";
import {
  githubRepoUrl,
  joinSyncedPlugins,
  npmPackageUrl,
  OPENCODE_PATH,
} from "./synced.ts";
import type { SyncedLock } from "./synced-lock.ts";

function lockEntry(name: string): SyncedLock["plugins"][string] {
  return {
    repo: `noppu-labs/${name}`,
    package: `@noppu-labs/${name}`,
    version: "1.2.3",
    tag: "v1.2.3",
    commit: "a".repeat(40),
    license: "MIT",
    files: {},
  };
}

function lockOf(...names: string[]): SyncedLock {
  return {
    lockfileVersion: 1,
    plugins: Object.fromEntries(names.map((n) => [n, lockEntry(n)])),
  };
}

describe("platform urls", () => {
  it("builds the hub, npm and GitHub URLs", () => {
    expect(OPENCODE_PATH).toBe("/opencode");
    expect(npmPackageUrl("@noppu-labs/opencode-x")).toBe(
      "https://www.npmjs.com/package/@noppu-labs/opencode-x",
    );
    expect(githubRepoUrl("noppu-labs/opencode-x")).toBe(
      "https://github.com/noppu-labs/opencode-x",
    );
  });
});

describe("joinSyncedPlugins", () => {
  it("joins pages to the lock and puts the permission reviewer first", () => {
    const joined = joinSyncedPlugins(
      [
        { id: "opencode-cache-manager", data: "cache" },
        { id: "opencode-permission-reviewer", data: "reviewer" },
      ],
      lockOf("opencode-cache-manager", "opencode-permission-reviewer"),
    );
    expect(joined.map((p) => p.name)).toEqual([
      "opencode-permission-reviewer",
      "opencode-cache-manager",
    ]);
    expect(joined[0]).toEqual({
      name: "opencode-permission-reviewer",
      repo: "noppu-labs/opencode-permission-reviewer",
      package: "@noppu-labs/opencode-permission-reviewer",
      version: "1.2.3",
      license: "MIT",
      page: "reviewer",
    });
  });

  it("sorts plugins outside the fixed order by name, after it", () => {
    const joined = joinSyncedPlugins(
      [
        { id: "opencode-zed", data: 1 },
        { id: "opencode-cache-manager", data: 2 },
        { id: "opencode-alpha", data: 3 },
      ],
      lockOf("opencode-zed", "opencode-cache-manager", "opencode-alpha"),
    );
    expect(joined.map((p) => p.name)).toEqual([
      "opencode-cache-manager",
      "opencode-alpha",
      "opencode-zed",
    ]);
  });

  it("throws when the lock has a plugin with no entry", () => {
    expect(() =>
      joinSyncedPlugins(
        [{ id: "opencode-cache-manager", data: 1 }],
        lockOf("opencode-cache-manager", "opencode-gone"),
      ),
    ).toThrow("synced collection and synced-lock.json disagree: opencode-gone");
  });

  it("throws when an entry has no lock", () => {
    expect(() =>
      joinSyncedPlugins(
        [
          { id: "opencode-cache-manager", data: 1 },
          { id: "opencode-extra", data: 2 },
        ],
        lockOf("opencode-cache-manager"),
      ),
    ).toThrow(
      "synced collection and synced-lock.json disagree: opencode-extra",
    );
  });
});
