import { createHash } from "node:crypto";
import { imageMetadata } from "astro/assets/utils";
import { z } from "astro/zod";
import { parse } from "yaml";
import {
  MANIFEST_PATH,
  manifestImages,
  type RawSyncedManifest,
  rawSyncedManifestSchema,
  YAML_OPTIONS,
} from "../../src/lib/page-manifest.ts";
import { type LockEntry, lockEntrySchema } from "../../src/lib/synced-lock.ts";
import { imageRepoPath } from "./paths.ts";
import {
  bestPracticesRepoUrl,
  type Fetcher,
  fetchRepoFile,
  type GitRunner,
  latestReleaseTag,
  npmLatestVersion,
  resolveCommit,
} from "./sources.ts";
import { svgHasActiveContent } from "./svg.ts";

export interface FetchedPlugin {
  entry: LockEntry;
  files: Map<string, Uint8Array>;
}

interface Deps {
  fetcher: Fetcher;
  git: GitRunner;
}

interface Source {
  repo: string;
  package?: string | undefined;
}

interface FetchedImage {
  field: "image.src" | "howItWorks.figure.src";
  repoPath: string;
  bytes: Uint8Array;
}

const MIN_HERO_WIDTH = 1200;
const MIN_HERO_HEIGHT = 600;

const packageJsonSchema = z.object({
  name: z.string(),
  version: z.string(),
  license: z.string().min(1),
});

const decoder = new TextDecoder();

function hash(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function assertRepoName(name: string, repo: string): void {
  if (repo.split("/")[1] !== name) {
    throw new Error(`${name}: repo ${repo} is not named ${name}`);
  }
}

function readPackageJson(
  name: string,
  source: Source,
  tag: string,
  ref: string | undefined,
  bytes: Uint8Array,
): z.infer<typeof packageJsonSchema> {
  const pkg = packageJsonSchema.parse(JSON.parse(decoder.decode(bytes)));
  const expected = source.package ?? name;
  if (pkg.name !== expected) {
    throw new Error(
      `${name}: package.json name is ${pkg.name}, expected ${expected}`,
    );
  }
  if (ref === undefined && `v${pkg.version}` !== tag) {
    throw new Error(
      `${name}: package.json version is ${pkg.version}, tag is ${tag}`,
    );
  }
  return pkg;
}

function readManifest(name: string, bytes: Uint8Array): RawSyncedManifest {
  const result = rawSyncedManifestSchema.safeParse(
    parse(decoder.decode(bytes), YAML_OPTIONS),
  );
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path.map(String).join(".") ?? "";
    throw new Error(`${name}: ${where}: ${issue?.message ?? "invalid"}`);
  }
  return result.data;
}

function normalizeRepoUrl(url: string): string {
  return url
    .toLowerCase()
    .replace(/\/$/, "")
    .replace(/\.git$/, "");
}

/** Fails when the manifest's Best Practices project belongs to another repo. */
async function assertBestPractices(
  name: string,
  repo: string,
  manifest: RawSyncedManifest,
  fetcher: Fetcher,
): Promise<void> {
  const id = manifest.security?.bestPractices;
  if (id === undefined) {
    return;
  }
  const expected = `https://github.com/${repo}`;
  let actual: string;
  try {
    actual = await bestPracticesRepoUrl(id, fetcher);
  } catch (error) {
    throw new Error(
      `${name}: security.bestPractices: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  if (normalizeRepoUrl(actual) !== normalizeRepoUrl(expected)) {
    throw new Error(
      `${name}: security.bestPractices: project ${id} is for ${actual}, not ${expected}`,
    );
  }
}

function anchoredPath(
  name: string,
  field: FetchedImage["field"],
  path: string,
): string {
  try {
    return imageRepoPath(path, field);
  } catch (error) {
    throw new Error(`${name}: ${(error as Error).message}`, { cause: error });
  }
}

function fetchImages(
  name: string,
  manifest: RawSyncedManifest,
  read: (path: string) => Promise<Uint8Array>,
): Promise<FetchedImage[]> {
  return Promise.all(
    manifestImages(manifest).map(async ({ field, path }) => {
      const repoPath = anchoredPath(name, field, path);
      try {
        return { field, repoPath, bytes: await read(repoPath) };
      } catch (error) {
        throw new Error(`${name}: ${field}: ${(error as Error).message}`, {
          cause: error,
        });
      }
    }),
  );
}

async function assertHeroSize(
  name: string,
  images: readonly FetchedImage[],
): Promise<void> {
  const hero = images.find((image) => image.field === "image.src");
  if (hero === undefined) {
    return;
  }
  const { width, height } = await imageMetadata(hero.bytes, hero.repoPath);
  if (width < MIN_HERO_WIDTH || height < MIN_HERO_HEIGHT) {
    throw new Error(`${name}: image.src: must be at least 1200 × 600`);
  }
}

function assertFigureIsInert(
  name: string,
  images: readonly FetchedImage[],
): void {
  const figure = images.find(
    (image) => image.field === "howItWorks.figure.src",
  );
  if (
    figure?.repoPath.toLowerCase().endsWith(".svg") === true &&
    svgHasActiveContent(figure.bytes)
  ) {
    throw new Error(`${name}: howItWorks.figure.src: SVG has active content`);
  }
}

/** The plugin's lock entry, checked so the sync never writes one `--check` cannot read. */
function lockEntry(
  name: string,
  source: Source,
  details: {
    pkg: z.infer<typeof packageJsonSchema>;
    tag: string;
    commit: string;
    ref: string | undefined;
    files: Map<string, Uint8Array>;
  },
): LockEntry {
  const { pkg, tag, commit, ref, files } = details;
  const result = lockEntrySchema.safeParse({
    repo: source.repo,
    ...(source.package === undefined ? {} : { package: source.package }),
    version: pkg.version,
    tag,
    commit,
    license: pkg.license,
    ...(ref === undefined ? {} : { ref }),
    files: Object.fromEntries(
      [...files].map(([path, bytes]) => [path, hash(bytes)]),
    ),
  });
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path.map(String).join(".") ?? "";
    throw new Error(
      `${name}: lock entry ${where}: ${issue?.message ?? "invalid"}`,
    );
  }
  return result.data;
}

/** The tag of the plugin's latest release: npm's `latest` when it has a package, else its GitHub release. */
async function releaseTag(source: Source, fetcher: Fetcher): Promise<string> {
  if (source.package === undefined) {
    return latestReleaseTag(source.repo, fetcher);
  }
  return `v${await npmLatestVersion(source.package, fetcher)}`;
}

/** Reads one plugin at its release (or `ref`) and checks everything the page needs. */
export async function fetchPlugin(
  name: string,
  source: Source,
  deps: Deps,
  ref?: string,
): Promise<FetchedPlugin> {
  assertRepoName(name, source.repo);
  const tag = ref ?? (await releaseTag(source, deps.fetcher));
  const commit = await resolveCommit(source.repo, tag, deps.git);
  const read = (path: string): Promise<Uint8Array> =>
    fetchRepoFile(source.repo, commit, path, deps.fetcher);
  const pkg = readPackageJson(
    name,
    source,
    tag,
    ref,
    await read("package.json"),
  );
  const manifestBytes = await read(MANIFEST_PATH);
  const manifest = readManifest(name, manifestBytes);
  await assertBestPractices(name, source.repo, manifest, deps.fetcher);
  const images = await fetchImages(name, manifest, read);
  await assertHeroSize(name, images);
  assertFigureIsInert(name, images);
  const files = new Map<string, Uint8Array>([
    [MANIFEST_PATH, manifestBytes],
    ...images.map((image): [string, Uint8Array] => [
      image.repoPath,
      image.bytes,
    ]),
  ]);
  const entry = lockEntry(name, source, { pkg, tag, commit, ref, files });
  return { entry, files };
}
