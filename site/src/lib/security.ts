import type { SyncedSecurity } from "./page-manifest.ts";
import { REPO_SLUG } from "./repo.ts";
import type { SitePluginBase } from "./site-plugins.ts";

/** What every in-repo plugin shares: the repo is scored and holds one Best Practices project. */
export const IN_REPO_SECURITY = {
  scorecard: true,
  bestPractices: 13473,
} as const;

/** The command a visitor adapts to check a release of any listed project. */
export const GENERIC_VERIFY_COMMAND =
  "gh attestation verify <file> --repo <owner/repo>";

export function inRepoVerifyCommand(name: string, version: string): string {
  return `gh attestation verify ${name}-${version}.tgz --repo ${REPO_SLUG}`;
}

export interface PluginSecurity {
  repo: string;
  repoUrl: string;
  policyUrl: string;
  scorecardUrl?: string;
  bestPractices?: { id: number; url: string; baselineUrl: string };
  verify?: { commands: string[]; note?: string };
  onYourMachine: string[];
  /** False when the plugin's manifest has no `security` block. */
  declared: boolean;
}

/** Turns a plugin's declared security evidence into the links and commands a page shows. */
export function resolveSecurity(
  repo: string,
  declared: SyncedSecurity | undefined,
): PluginSecurity {
  const repoUrl = `https://github.com/${repo}`;
  const security: PluginSecurity = {
    repo,
    repoUrl,
    policyUrl: `${repoUrl}/security/policy`,
    onYourMachine: declared?.onYourMachine ?? [],
    declared: declared !== undefined,
  };
  if (declared?.scorecard === true) {
    security.scorecardUrl = `https://scorecard.dev/viewer/?uri=github.com/${repo}`;
  }
  if (declared?.bestPractices !== undefined) {
    const url = `https://www.bestpractices.dev/projects/${declared.bestPractices}`;
    security.bestPractices = {
      id: declared.bestPractices,
      url,
      baselineUrl: `${url}/baseline-1`,
    };
  }
  if (declared?.verify !== undefined) {
    security.verify = { commands: declared.verify.commands };
    if (declared.verify.note !== undefined) {
      security.verify.note = declared.verify.note;
    }
  }

  return security;
}

export interface SecurityRow {
  repo: string;
  repoUrl: string;
  plugins: { name: string; path: string }[];
  scorecardUrl?: string;
  bestPractices?: { id: number; url: string };
}

function disagreement(
  repo: string,
  what: string,
  first: string | number | undefined,
  other: string | number | undefined,
): Error {
  return new Error(
    `the plugins of ${repo} declare different ${what}: ${first ?? "none"} and ${other ?? "none"}`,
  );
}

function makeRow(plugin: SitePluginBase): SecurityRow {
  const { security } = plugin;
  const row: SecurityRow = {
    repo: security.repo,
    repoUrl: security.repoUrl,
    plugins: [{ name: plugin.name, path: plugin.path }],
  };
  if (security.scorecardUrl !== undefined) {
    row.scorecardUrl = security.scorecardUrl;
  }
  if (security.bestPractices !== undefined) {
    row.bestPractices = {
      id: security.bestPractices.id,
      url: security.bestPractices.url,
    };
  }

  return row;
}

/**
 * One row per repo, in the order its first plugin appears. The plugins of one repo must agree on
 * Scorecard and the Best Practices project; `verify` and `onYourMachine` differ per plugin and
 * are not compared.
 */
export function securityRows(
  plugins: readonly SitePluginBase[],
): SecurityRow[] {
  const rows = new Map<string, SecurityRow>();
  for (const plugin of plugins) {
    const { security } = plugin;
    const row = rows.get(security.repo);
    if (row === undefined) {
      rows.set(security.repo, makeRow(plugin));
      continue;
    }
    if (row.scorecardUrl !== security.scorecardUrl) {
      throw disagreement(
        security.repo,
        "Scorecard evidence",
        row.scorecardUrl,
        security.scorecardUrl,
      );
    }
    if (row.bestPractices?.id !== security.bestPractices?.id) {
      throw disagreement(
        security.repo,
        "Best Practices projects",
        row.bestPractices?.id,
        security.bestPractices?.id,
      );
    }
    row.plugins.push({ name: plugin.name, path: plugin.path });
  }

  return [...rows.values()];
}
