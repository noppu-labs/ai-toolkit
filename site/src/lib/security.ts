import type { SyncedSecurity } from "./page-manifest.ts";
import { REPO_SLUG } from "./repo.ts";

/** What every in-repo plugin shares: the repo is scored and holds one Best Practices project. */
export const IN_REPO_SECURITY = {
  scorecard: true,
  bestPractices: 13473,
} as const;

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
