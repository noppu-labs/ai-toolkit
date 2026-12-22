import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  rawSyncedManifestSchema,
  YAML_OPTIONS,
} from "../../src/lib/page-manifest.ts";
import { fetchPlugin } from "./fetch-plugin.ts";
import {
  BEST_PRACTICES_FIXTURE_ID,
  commitOf,
  FIGURE_PATH,
  figureSvg,
  fixtureManifest,
  fixtureManifestV2,
  HERO_PATH,
  newWorld,
  pluginFiles,
  png,
  release,
  releaseFiles,
  releaseWithoutNpm,
  setBestPractices,
  setRepo,
  sha256,
  type World,
  withoutNpm,
} from "./fixtures.ts";

const NAME = "opencode-x";
const SOURCE = {
  repo: `noppu-labs/${NAME}`,
  package: `@noppu-labs/${NAME}`,
};

function run(world: World, ref?: string): ReturnType<typeof fetchPlugin> {
  return fetchPlugin(NAME, SOURCE, world, ref);
}

function released(
  files: Record<string, string | Uint8Array> = {},
  version = "1.2.3",
): World {
  const world = newWorld();
  release(world, NAME, version, commitOf("a"));
  setRepo(world, SOURCE.repo, `v${version}`, commitOf("a"), {
    ...pluginFiles(NAME, version),
    ...files,
  });
  return world;
}

describe("fetchPlugin", () => {
  it("reads the release and hashes every file", async () => {
    const { entry, files } = await run(released());
    expect(entry).toEqual({
      repo: SOURCE.repo,
      package: SOURCE.package,
      version: "1.2.3",
      tag: "v1.2.3",
      commit: commitOf("a"),
      license: "MIT",
      files: {
        "docs/toolkit-page.yaml": sha256(
          new TextEncoder().encode(fixtureManifest()),
        ),
        [HERO_PATH]: sha256(png(1200, 630)),
        [FIGURE_PATH]: sha256(new TextEncoder().encode(figureSvg())),
      },
    });
    expect([...files.keys()]).toEqual([
      "docs/toolkit-page.yaml",
      HERO_PATH,
      FIGURE_PATH,
    ]);
  });

  it("records a ref and uses it as the tag", async () => {
    const world = released();
    setRepo(
      world,
      SOURCE.repo,
      "feat/y",
      commitOf("b"),
      pluginFiles(NAME, "1.2.3"),
    );
    const { entry } = await run(world, "feat/y");
    expect(entry).toMatchObject({
      ref: "feat/y",
      tag: "feat/y",
      commit: commitOf("b"),
      version: "1.2.3",
    });
  });

  it("rejects a ref whose package.json version the lock cannot record", async () => {
    const world = released();
    setRepo(
      world,
      SOURCE.repo,
      "feat/y",
      commitOf("b"),
      pluginFiles(NAME, "next"),
    );
    await expect(run(world, "feat/y")).rejects.toThrow(
      `${NAME}: lock entry version: `,
    );
  });

  it("rejects a repo whose name differs from the plugin name", async () => {
    await expect(fetchPlugin("opencode-y", SOURCE, released())).rejects.toThrow(
      "opencode-y: ",
    );
  });

  it("rejects a package.json with another name", async () => {
    const world = released({
      "package.json": JSON.stringify({
        name: "other",
        version: "1.2.3",
        license: "MIT",
      }),
    });
    await expect(run(world)).rejects.toThrow(
      `${NAME}: package.json name is other, expected ${SOURCE.package}`,
    );
  });

  it("rejects a version that does not match the tag", async () => {
    const world = released({
      "package.json": JSON.stringify({
        name: SOURCE.package,
        version: "1.2.4",
        license: "MIT",
      }),
    });
    await expect(run(world)).rejects.toThrow(
      `${NAME}: package.json version is 1.2.4, tag is v1.2.3`,
    );
  });

  it("names the plugin and the field of a schema error", async () => {
    const world = released({
      "docs/toolkit-page.yaml": fixtureManifest().replace(
        /^ {2}title: .*$/m,
        "  title: short",
      ),
    });
    await expect(run(world)).rejects.toThrow(`${NAME}: seo.title:`);
  });

  it("fetches and locks a version 2 manifest like a version 1 one", async () => {
    const manifest = fixtureManifestV2();
    const world = released({ "docs/toolkit-page.yaml": manifest });
    setBestPractices(
      world,
      BEST_PRACTICES_FIXTURE_ID,
      `https://github.com/${SOURCE.repo}`,
    );
    const { entry, files } = await run(world);
    expect(entry.files["docs/toolkit-page.yaml"]).toBe(
      sha256(new TextEncoder().encode(manifest)),
    );
    expect([...files.keys()]).toEqual([
      "docs/toolkit-page.yaml",
      HERO_PATH,
      FIGURE_PATH,
    ]);
  });

  it("names the field of a version 2 host without a platform", async () => {
    const world = released({
      "docs/toolkit-page.yaml": fixtureManifestV2({ platform: false }),
    });
    await expect(run(world)).rejects.toThrow(
      `${NAME}: install.hosts.0.platform:`,
    );
  });

  it("names the path of a missing image", async () => {
    const world = released();
    world.routes.delete(
      `https://raw.githubusercontent.com/${SOURCE.repo}/${commitOf("a")}/${FIGURE_PATH}`,
    );
    await expect(run(world)).rejects.toThrow(`${FIGURE_PATH} returned 404`);
  });

  it("rejects a hero image under 1200 x 600", async () => {
    const world = released({ [HERO_PATH]: png(100, 50) });
    await expect(run(world)).rejects.toThrow(
      `${NAME}: image.src: must be at least 1200 × 600`,
    );
  });

  it("rejects an image path that leaves docs/", async () => {
    const world = released({
      "docs/toolkit-page.yaml": fixtureManifest().replace(
        "images/social-preview.png",
        "../../package.json",
      ),
    });
    await expect(run(world)).rejects.toThrow(
      `${NAME}: image.src: ../../package.json`,
    );
  });

  it("rejects an SVG figure with active content", async () => {
    const world = released({ [FIGURE_PATH]: figureSvg('onload="x()"') });
    await expect(run(world)).rejects.toThrow(
      `${NAME}: howItWorks.figure.src: SVG has active content`,
    );
  });

  it("names the field of an image that is missing or over 1 MiB", async () => {
    const world = released();
    world.routes.delete(
      `https://raw.githubusercontent.com/${SOURCE.repo}/${commitOf("a")}/${FIGURE_PATH}`,
    );
    await expect(run(world)).rejects.toThrow(
      `${NAME}: howItWorks.figure.src: `,
    );
    const big = released({ [HERO_PATH]: new Uint8Array(1_048_577) });
    await expect(run(big)).rejects.toThrow(`${NAME}: image.src: `);
    await expect(run(big)).rejects.toThrow("is over 1 MiB");
  });
});

describe("fetchPlugin without an npm package", () => {
  const name = "orca-x";
  const source = { repo: `noppu-labs/${name}` };

  function run(world: World): ReturnType<typeof fetchPlugin> {
    return fetchPlugin(name, source, {
      fetcher: withoutNpm(world),
      git: world.git,
    });
  }

  function shipped(files: Record<string, string | Uint8Array> = {}): World {
    const world = newWorld();
    releaseWithoutNpm(world, name, "0.8.1", commitOf("a"));
    setRepo(world, source.repo, "v0.8.1", commitOf("a"), {
      ...releaseFiles(name, "0.8.1"),
      ...files,
    });
    return world;
  }

  it("takes the version from the latest release and writes no package key", async () => {
    const { entry } = await run(shipped());
    expect(entry).toMatchObject({
      repo: source.repo,
      version: "0.8.1",
      tag: "v0.8.1",
      commit: commitOf("a"),
      license: "MIT",
    });
    expect("package" in entry).toBe(false);
  });

  it("rejects a package.json with another name", async () => {
    const world = shipped({
      "package.json": JSON.stringify({
        name: "orca-x-y",
        version: "0.8.1",
        license: "MIT",
      }),
    });
    await expect(run(world)).rejects.toThrow(
      `${name}: package.json name is orca-x-y, expected ${name}`,
    );
  });

  it("rejects a package.json without a license", async () => {
    const world = shipped({
      "package.json": JSON.stringify({ name, version: "0.8.1" }),
    });
    await expect(run(world)).rejects.toThrow(/license/);
  });

  it("fails with the plugin name when the repo has no release", async () => {
    await expect(run(newWorld())).rejects.toThrow(
      `${source.repo}: no published GitHub release (404)`,
    );
  });
});

describe("fetchPlugin Best Practices check", () => {
  const withProject = (repoUrl: string | undefined): World => {
    const world = released({ "docs/toolkit-page.yaml": fixtureManifestV2() });
    setBestPractices(world, BEST_PRACTICES_FIXTURE_ID, repoUrl);
    return world;
  };

  it.each([
    "https://github.com/noppu-labs/opencode-x",
    "https://github.com/Noppu-Labs/opencode-x/",
    "https://github.com/noppu-labs/opencode-x.git",
  ])("accepts %s", async (repoUrl) => {
    await expect(run(withProject(repoUrl))).resolves.toBeDefined();
  });

  it("names the project and both URLs when it is for another repo", async () => {
    await expect(
      run(withProject("https://github.com/noppu-labs/other")),
    ).rejects.toThrow(
      `${NAME}: security.bestPractices: project ${BEST_PRACTICES_FIXTURE_ID} is for https://github.com/noppu-labs/other, not https://github.com/${SOURCE.repo}`,
    );
  });

  it("fails the plugin when the project is unreadable", async () => {
    await expect(run(withProject(undefined))).rejects.toThrow(
      `${NAME}: security.bestPractices: `,
    );
  });

  it("fails the plugin when bestpractices.dev answers 404", async () => {
    await expect(
      run(released({ "docs/toolkit-page.yaml": fixtureManifestV2() })),
    ).rejects.toThrow(
      `${NAME}: security.bestPractices: Best Practices project ${BEST_PRACTICES_FIXTURE_ID} returned 404`,
    );
  });

  it("never asks bestpractices.dev for a version 1 manifest or one without a project", async () => {
    const asked: string[] = [];
    const watching = (world: World): World => ({
      ...world,
      fetcher: ((input: string | URL | Request) => {
        asked.push(String(input));
        return world.fetcher(input);
      }) as typeof fetch,
    });
    const noProject = fixtureManifestV2().replace(
      `  bestPractices: ${BEST_PRACTICES_FIXTURE_ID}\n`,
      "",
    );
    await run(watching(released()));
    await run(watching(released({ "docs/toolkit-page.yaml": noProject })));
    expect(
      asked.filter((url) => new URL(url).hostname === "www.bestpractices.dev"),
    ).toEqual([]);
  });
});

describe("fixtureManifestV2", () => {
  it("parses as a version 2 manifest whose hosts are all OpenCode", () => {
    const manifest = rawSyncedManifestSchema.parse(
      parse(fixtureManifestV2(), YAML_OPTIONS),
    );
    expect(manifest.install.hosts.length).toBeGreaterThan(0);
    expect(manifest.install.hosts.map((host) => host.platform)).toEqual(
      manifest.install.hosts.map(() => "opencode"),
    );
  });

  it("leaves the hosts untagged, so the schema rejects it, without platform", () => {
    expect(
      rawSyncedManifestSchema.safeParse(
        parse(fixtureManifestV2({ platform: false }), YAML_OPTIONS),
      ).success,
    ).toBe(false);
  });
});
