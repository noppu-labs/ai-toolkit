import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "astro/zod";

export type Fetcher = typeof fetch;
export type GitRunner = (args: readonly string[]) => Promise<string>;

export const MAX_FILE_BYTES = 1_048_576;

const COMMIT_PATTERN = /^[0-9a-f]{40}$/;
const SHORT_COMMIT_LENGTH = 7;
const NPM_REGISTRY = "https://registry.npmjs.org";
const distTagsSchema = z.object({ latest: z.string().min(1) });
const execFileAsync = promisify(execFile);

/** The `latest` dist-tag of an npm package. */
export async function npmLatestVersion(
  pkg: string,
  fetcher: Fetcher,
): Promise<string> {
  const url = `${NPM_REGISTRY}/-/package/${pkg.replaceAll("/", "%2F")}/dist-tags`;
  const response = await fetcher(url);
  if (response.status !== 200) {
    throw new Error(`${pkg}: npm registry returned ${response.status}`);
  }
  return distTagsSchema.parse(await response.json()).latest;
}

const bestPracticesSchema = z.object({ repo_url: z.string().min(1) }).loose();

/** The `repo_url` a Best Practices project is registered for. */
export async function bestPracticesRepoUrl(
  id: number,
  fetcher: Fetcher,
): Promise<string> {
  const response = await fetcher(
    `https://www.bestpractices.dev/projects/${id}.json`,
  );
  if (response.status !== 200) {
    throw new Error(`Best Practices project ${id} returned ${response.status}`);
  }
  const parsed = bestPracticesSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error(`Best Practices project ${id} has no repo_url`);
  }
  return parsed.data.repo_url;
}

const RELEASE_TAG_PATTERN = /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const REDIRECT = 302;
const MOVED_STATUSES: readonly number[] = [301, 308];

function releaseTagOf(repo: string, location: string): string | undefined {
  let url: URL;
  try {
    url = new URL(location);
  } catch {
    return undefined;
  }
  const prefix = `/${repo}/releases/tag/`.toLowerCase();
  if (
    url.protocol !== "https:" ||
    url.hostname !== "github.com" ||
    !url.pathname.toLowerCase().startsWith(prefix)
  ) {
    return undefined;
  }
  return url.pathname.slice(prefix.length);
}

/** The tag of a repo's latest published GitHub release, read from where `/releases/latest` redirects. */
export async function latestReleaseTag(
  repo: string,
  fetcher: Fetcher,
): Promise<string> {
  const response = await fetcher(`https://github.com/${repo}/releases/latest`, {
    redirect: "manual",
  });
  if (MOVED_STATUSES.includes(response.status)) {
    throw new Error(
      `${repo}: github.com answered ${response.status}; has the repo moved?`,
    );
  }
  if (response.status !== REDIRECT) {
    throw new Error(
      `${repo}: no published GitHub release (${response.status})`,
    );
  }
  const location = response.headers.get("location") ?? "";
  const tag = releaseTagOf(repo, location);
  if (tag === undefined) {
    throw new Error(
      `${repo}: latest release redirected to ${location === "" ? "no location" : location}`,
    );
  }
  if (!RELEASE_TAG_PATTERN.test(tag)) {
    throw new Error(`${repo}: latest release tag ${tag} is not vX.Y.Z`);
  }
  return tag;
}

function refCommit(lines: readonly string[], ref: string): string | undefined {
  const match = lines.find((line) => line.endsWith(`\t${ref}`));
  return match?.split("\t")[0];
}

/** The commit a tag, a branch or a commit hash names. */
export async function resolveCommit(
  repo: string,
  ref: string,
  git: GitRunner,
): Promise<string> {
  if (COMMIT_PATTERN.test(ref)) {
    return ref;
  }
  const output = await git([
    "ls-remote",
    `https://github.com/${repo}`,
    `refs/tags/${ref}`,
    `refs/tags/${ref}^{}`,
    `refs/heads/${ref}`,
  ]);
  const lines = output.split("\n");
  const commit =
    refCommit(lines, `refs/tags/${ref}^{}`) ??
    refCommit(lines, `refs/tags/${ref}`) ??
    refCommit(lines, `refs/heads/${ref}`);
  if (commit === undefined) {
    throw new Error(`${repo}: no tag or branch named ${ref}`);
  }
  return commit;
}

/** A file of a repo at a commit, as raw bytes. */
export async function fetchRepoFile(
  repo: string,
  commit: string,
  path: string,
  fetcher: Fetcher,
): Promise<Uint8Array> {
  const response = await fetcher(
    `https://raw.githubusercontent.com/${repo}/${commit}/${path}`,
  );
  if (response.status !== 200) {
    throw new Error(
      `${repo}@${commit.slice(0, SHORT_COMMIT_LENGTH)}: ${path} returned ${response.status}`,
    );
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > MAX_FILE_BYTES) {
    throw new Error(`${repo}: ${path} is over 1 MiB`);
  }
  return bytes;
}

export const defaultGit: GitRunner = async (
  args: readonly string[],
): Promise<string> => {
  const { stdout } = await execFileAsync("git", [...args]);
  return stdout;
};
