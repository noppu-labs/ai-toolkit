import { describe, expect, it } from "vitest";
import {
  commitOf,
  newWorld,
  setBestPractices,
  setLatestRelease,
} from "./fixtures.ts";
import {
  bestPracticesRepoUrl,
  fetchRepoFile,
  latestReleaseTag,
  MAX_FILE_BYTES,
  npmLatestVersion,
  resolveCommit,
} from "./sources.ts";

describe("npmLatestVersion", () => {
  it("reads latest from the dist-tags of a scoped package", async () => {
    const world = newWorld();
    world.routes.set(
      "https://registry.npmjs.org/-/package/@noppu-labs%2Fopencode-x/dist-tags",
      { body: JSON.stringify({ latest: "1.2.3" }) },
    );
    await expect(
      npmLatestVersion("@noppu-labs/opencode-x", world.fetcher),
    ).resolves.toBe("1.2.3");
  });

  it("throws on a registry error", async () => {
    const world = newWorld();
    world.routes.set(
      "https://registry.npmjs.org/-/package/opencode-x/dist-tags",
      { body: "oops", status: 500 },
    );
    await expect(npmLatestVersion("opencode-x", world.fetcher)).rejects.toThrow(
      "opencode-x: npm registry returned 500",
    );
  });
});

describe("latestReleaseTag", () => {
  const repo = "noppu-labs/orca-x";
  const url = `https://github.com/${repo}/releases/latest`;

  it("reads the tag from the redirect of the latest release", async () => {
    const world = newWorld();
    setLatestRelease(world, repo, "v0.10.0");
    await expect(latestReleaseTag(repo, world.fetcher)).resolves.toBe(
      "v0.10.0",
    );
  });

  it("accepts a prerelease version tag", async () => {
    const world = newWorld();
    setLatestRelease(world, repo, "v1.0.0-rc.1");
    await expect(latestReleaseTag(repo, world.fetcher)).resolves.toBe(
      "v1.0.0-rc.1",
    );
  });

  it("asks without following the redirect", async () => {
    const world = newWorld();
    setLatestRelease(world, repo, "v0.10.0");
    const calls: [unknown, RequestInit | undefined][] = [];
    const fetcher = ((input: string, init?: RequestInit) => {
      calls.push([input, init]);
      return world.fetcher(input, init);
    }) as typeof fetch;
    await latestReleaseTag(repo, fetcher);
    expect(calls).toEqual([[url, { redirect: "manual" }]]);
  });

  const tagUrl = (tag: string): string =>
    `https://github.com/${repo}/releases/tag/${tag}`;

  it.each([
    [
      "a 404",
      { body: "", status: 404 },
      `${repo}: no published GitHub release (404)`,
    ],
    [
      "a 200",
      { body: "page", status: 200 },
      `${repo}: no published GitHub release (200)`,
    ],
    [
      "a 301",
      { body: "", status: 301 },
      `${repo}: github.com answered 301; has the repo moved?`,
    ],
    [
      "a 308",
      { body: "", status: 308 },
      `${repo}: github.com answered 308; has the repo moved?`,
    ],
    [
      "a redirect to the releases list",
      {
        body: "",
        status: 302,
        headers: { location: `https://github.com/${repo}/releases` },
      },
      `${repo}: latest release redirected to https://github.com/${repo}/releases`,
    ],
    [
      "a redirect to a tag that is not a version",
      { body: "", status: 302, headers: { location: tagUrl("nightly") } },
      `${repo}: latest release tag nightly is not vX.Y.Z`,
    ],
    [
      "a redirect for another repo",
      {
        body: "",
        status: 302,
        headers: {
          location: "https://github.com/other/repo/releases/tag/v1.0.0",
        },
      },
      `${repo}: latest release redirected to https://github.com/other/repo/releases/tag/v1.0.0`,
    ],
    [
      "a redirect to another host",
      {
        body: "",
        status: 302,
        headers: {
          location: `https://example.com/${repo}/releases/tag/v1.0.0`,
        },
      },
      `${repo}: latest release redirected to https://example.com/${repo}/releases/tag/v1.0.0`,
    ],
    [
      "a tag that contains the tag path",
      {
        body: "",
        status: 302,
        headers: { location: tagUrl("x/releases/tag/v1.0.0") },
      },
      `${repo}: latest release tag x/releases/tag/v1.0.0 is not vX.Y.Z`,
    ],
    [
      "a redirect with no location",
      { body: "", status: 302 },
      `${repo}: latest release redirected to no location`,
    ],
  ])("throws for %s", async (_label, reply, message) => {
    const world = newWorld();
    world.routes.set(url, reply);
    await expect(latestReleaseTag(repo, world.fetcher)).rejects.toThrow(
      message,
    );
  });
});

describe("resolveCommit", () => {
  const repo = "noppu-labs/opencode-x";

  it("prefers the peeled commit of an annotated tag", async () => {
    const world = newWorld();
    world.refs.set(`${repo} refs/tags/v1.0.0`, commitOf("a"));
    world.refs.set(`${repo} refs/tags/v1.0.0^{}`, commitOf("b"));
    await expect(resolveCommit(repo, "v1.0.0", world.git)).resolves.toBe(
      commitOf("b"),
    );
  });

  it("falls back to the tag, then to the branch", async () => {
    const world = newWorld();
    world.refs.set(`${repo} refs/tags/v1.0.0`, commitOf("a"));
    world.refs.set(`${repo} refs/heads/feat/y`, commitOf("c"));
    await expect(resolveCommit(repo, "v1.0.0", world.git)).resolves.toBe(
      commitOf("a"),
    );
    await expect(resolveCommit(repo, "feat/y", world.git)).resolves.toBe(
      commitOf("c"),
    );
  });

  it("passes a 40-character hex ref through without asking git", async () => {
    const git = (): Promise<string> => Promise.reject(new Error("no git"));
    await expect(resolveCommit(repo, commitOf("d"), git)).resolves.toBe(
      commitOf("d"),
    );
  });

  it("throws when nothing matches", async () => {
    await expect(resolveCommit(repo, "nope", newWorld().git)).rejects.toThrow(
      `${repo}: no tag or branch named nope`,
    );
  });
});

describe("fetchRepoFile", () => {
  const repo = "noppu-labs/opencode-x";
  const commit = commitOf("e");
  const url = `https://raw.githubusercontent.com/${repo}/${commit}/docs/a.png`;

  it("returns the bytes", async () => {
    const world = newWorld();
    world.routes.set(url, { body: "abc" });
    const bytes = await fetchRepoFile(
      repo,
      commit,
      "docs/a.png",
      world.fetcher,
    );
    expect(new TextDecoder().decode(bytes)).toBe("abc");
  });

  it("throws on a non-200 status", async () => {
    await expect(
      fetchRepoFile(repo, commit, "docs/a.png", newWorld().fetcher),
    ).rejects.toThrow(`${repo}@eeeeeee: docs/a.png returned 404`);
  });

  it("accepts exactly 1 MiB and rejects one byte more", async () => {
    const world = newWorld();
    world.routes.set(url, { body: new Uint8Array(MAX_FILE_BYTES) });
    await expect(
      fetchRepoFile(repo, commit, "docs/a.png", world.fetcher),
    ).resolves.toHaveLength(MAX_FILE_BYTES);
    world.routes.set(url, { body: new Uint8Array(MAX_FILE_BYTES + 1) });
    await expect(
      fetchRepoFile(repo, commit, "docs/a.png", world.fetcher),
    ).rejects.toThrow(`${repo}: docs/a.png is over 1 MiB`);
  });
});

describe("bestPracticesRepoUrl", () => {
  it("reads repo_url from the project's JSON", async () => {
    const world = newWorld();
    setBestPractices(world, 17318, "https://github.com/noppu-labs/orca-x");
    await expect(bestPracticesRepoUrl(17318, world.fetcher)).resolves.toBe(
      "https://github.com/noppu-labs/orca-x",
    );
  });

  it("throws on a non-200 answer", async () => {
    await expect(
      bestPracticesRepoUrl(17318, newWorld().fetcher),
    ).rejects.toThrow("Best Practices project 17318 returned 404");
  });

  it("throws when the body has no repo_url", async () => {
    const world = newWorld();
    setBestPractices(world, 17318, undefined);
    await expect(bestPracticesRepoUrl(17318, world.fetcher)).rejects.toThrow(
      "Best Practices project 17318 has no repo_url",
    );
  });

  it("throws when repo_url is not a string", async () => {
    const world = newWorld();
    world.routes.set("https://www.bestpractices.dev/projects/17318.json", {
      body: JSON.stringify({ repo_url: 7 }),
    });
    await expect(bestPracticesRepoUrl(17318, world.fetcher)).rejects.toThrow(
      "Best Practices project 17318 has no repo_url",
    );
  });
});
