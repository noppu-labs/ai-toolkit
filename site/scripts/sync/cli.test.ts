import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { main } from "./cli.ts";
import {
  commitOf,
  newWorld,
  pluginFiles,
  release,
  releaseFiles,
  releaseWithoutNpm,
  setRepo,
  type World,
} from "./fixtures.ts";

const SEED = {
  lockfileVersion: 1,
  plugins: {
    "opencode-x": {
      repo: "noppu-labs/opencode-x",
      package: "@noppu-labs/opencode-x",
    },
    "opencode-y": {
      repo: "noppu-labs/opencode-y",
      package: "@noppu-labs/opencode-y",
    },
  },
};

let siteDir = "";
let logs: string[] = [];

afterEach(() => {
  if (siteDir !== "") {
    rmSync(siteDir, { recursive: true, force: true });
    siteDir = "";
  }
});

function setup(seed: object = SEED): World {
  siteDir = mkdtempSync(join(tmpdir(), "synced-cli-"));
  writeFileSync(join(siteDir, "synced-lock.json"), JSON.stringify(seed));
  logs = [];
  const world = newWorld();
  release(world, "opencode-x", "1.2.3", commitOf("a"));
  release(world, "opencode-y", "2.0.0", commitOf("b"));
  return world;
}

function run(world: World, ...argv: string[]): Promise<number> {
  return main(argv, {
    fetcher: world.fetcher,
    git: world.git,
    siteDir,
    log: (line: string): void => {
      logs.push(line);
    },
  });
}

const lockPath = (): string => join(siteDir, "synced-lock.json");
const lockOf = (): { plugins: Record<string, Record<string, unknown>> } =>
  JSON.parse(readFileSync(lockPath(), "utf8"));
const copy = (name: string, path: string): string =>
  join(siteDir, "src/content/synced", name, path);

describe("main sync", () => {
  it("writes both plugins and the lock on a first sync", async () => {
    const world = setup();
    expect(await run(world)).toBe(0);
    const lock = lockOf();
    expect(lock.plugins["opencode-x"]).toMatchObject({
      version: "1.2.3",
      commit: commitOf("a"),
    });
    expect(lock.plugins["opencode-y"]).toMatchObject({ version: "2.0.0" });
    expect(existsSync(copy("opencode-x", "docs/toolkit-page.yaml"))).toBe(true);
    expect(
      existsSync(copy("opencode-y", "docs/images/social-preview.png")),
    ).toBe(true);
    expect(logs).toEqual([
      `opencode-x: new -> 1.2.3@${commitOf("a").slice(0, 7)}`,
      `opencode-y: new -> 2.0.0@${commitOf("b").slice(0, 7)}`,
    ]);
    expect(await run(world, "--check")).toBe(0);
  });

  it("leaves the lock untouched on an identical second run", async () => {
    const world = setup();
    await run(world);
    const bytes = readFileSync(lockPath(), "utf8");
    const past = new Date(Date.now() - 60_000);
    utimesSync(lockPath(), past, past);
    const mtime = statSync(lockPath()).mtimeMs;
    logs = [];
    expect(await run(world)).toBe(0);
    expect(readFileSync(lockPath(), "utf8")).toBe(bytes);
    expect(statSync(lockPath()).mtimeMs).toBe(mtime);
    expect(logs).toEqual(["opencode-x: up to date", "opencode-y: up to date"]);
  });

  it("returns 1 for a failing plugin but still writes the other one", async () => {
    const world = setup();
    world.routes.set(
      "https://registry.npmjs.org/-/package/@noppu-labs%2Fopencode-x/dist-tags",
      { body: "boom", status: 500 },
    );
    expect(await run(world)).toBe(1);
    const lock = lockOf();
    expect(lock.plugins["opencode-y"]).toMatchObject({ version: "2.0.0" });
    expect(lock.plugins["opencode-x"]).not.toHaveProperty("version");
    expect(logs.join("\n")).toContain("opencode-x: failed");
  });

  it("records a ref, which --check then rejects", async () => {
    const world = setup();
    setRepo(
      world,
      "noppu-labs/opencode-x",
      "feat/y",
      commitOf("c"),
      pluginFiles("opencode-x", "1.2.3"),
    );
    expect(await run(world, "--ref", "opencode-x=feat/y")).toBe(0);
    expect(lockOf().plugins["opencode-x"]).toMatchObject({
      ref: "feat/y",
      tag: "feat/y",
    });
    logs = [];
    expect(await run(world, "--check")).toBe(1);
    expect(logs.join("\n")).toContain("opencode-x: pinned to ref feat/y");
  });

  it("drops the ref when the release tag points at the same commit", async () => {
    const world = setup();
    setRepo(
      world,
      "noppu-labs/opencode-x",
      "feat/y",
      commitOf("a"),
      pluginFiles("opencode-x", "1.2.3"),
    );
    await run(world, "--ref", "opencode-x=feat/y");
    expect(lockOf().plugins["opencode-x"]).toHaveProperty("ref");
    expect(await run(world)).toBe(0);
    const entry = lockOf().plugins["opencode-x"];
    expect(entry).not.toHaveProperty("ref");
    expect(entry).toMatchObject({ tag: "v1.2.3" });
    expect(await run(world, "--check")).toBe(0);
  });

  it("writes the summary only when something changed", async () => {
    const world = setup();
    const summary = join(siteDir, "summary.md");
    await run(world, "--summary", summary);
    expect(readFileSync(summary, "utf8")).toContain("| opencode-x | new |");
    rmSync(summary);
    await run(world, "--summary", summary);
    expect(existsSync(summary)).toBe(false);
  });

  it("rejects a --ref for an unknown plugin and unknown flags", async () => {
    const world = setup();
    expect(await run(world, "--ref", "opencode-q=main")).toBe(1);
    expect(await run(world, "--ref", "nonsense")).toBe(1);
    expect(await run(world, "--bogus")).toBe(1);
  });
});

describe("main --check", () => {
  it("reports edited content", async () => {
    const world = setup();
    await run(world);
    writeFileSync(copy("opencode-x", "docs/toolkit-page.yaml"), "edited");
    logs = [];
    expect(await run(world, "--check")).toBe(1);
    expect(logs.join("\n")).toContain("docs/toolkit-page.yaml differs");
  });
});

describe("main sync of a source without an npm package", () => {
  const seed = {
    lockfileVersion: 1,
    plugins: { "orca-x": { repo: "noppu-labs/orca-x" } },
  };

  function setupBare(): World {
    const world = setup(seed);
    releaseWithoutNpm(world, "orca-x", "0.8.1", commitOf("a"));
    return world;
  }

  it("writes a lock entry with no package key", async () => {
    const world = setupBare();
    expect(await run(world)).toBe(0);
    const entry = lockOf().plugins["orca-x"];
    expect(entry).toMatchObject({ version: "0.8.1", tag: "v0.8.1" });
    expect(entry).not.toHaveProperty("package");
    expect(await run(world, "--check")).toBe(0);
  });

  it("records a ref for it, which --check then rejects", async () => {
    const world = setupBare();
    setRepo(
      world,
      "noppu-labs/orca-x",
      "feat/y",
      commitOf("c"),
      releaseFiles("orca-x", "0.8.1"),
    );
    expect(await run(world, "--ref", "orca-x=feat/y")).toBe(0);
    const entry = lockOf().plugins["orca-x"];
    expect(entry).toMatchObject({ ref: "feat/y", tag: "feat/y" });
    expect(entry).not.toHaveProperty("package");
    logs = [];
    expect(await run(world, "--check")).toBe(1);
    expect(logs.join("\n")).toContain("orca-x: pinned to ref feat/y");
  });
});
