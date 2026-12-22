import type { PluginEntry } from "../catalog-types.ts";
import { type InstallHost, pluginInstallHosts } from "./install-methods.ts";
import type { InRepoPageCopy, SyncedSecurity } from "./page-manifest.ts";
import type { PlatformId } from "./platforms.ts";
import type { PluginPage } from "./plugin-pages.ts";
import {
  isLanguageAgnostic,
  pluginColorClass,
  sortPlugins,
} from "./plugins.ts";
import { pluralize } from "./pluralize.ts";
import { pluginSourceUrl, REPO_SLUG } from "./repo.ts";
import {
  IN_REPO_SECURITY,
  inRepoVerifyCommand,
  type PluginSecurity,
  resolveSecurity,
} from "./security.ts";
import { pluginPath } from "./site.ts";
import { githubRepoUrl, type SyncedPlugin } from "./synced.ts";

export interface SitePluginBase {
  name: string;
  title: string;
  summary: string;
  seo: { title: string; description: string };
  version: string;
  license: string;
  repo: string;
  sourceUrl: string;
  packageName?: string;
  path: string;
  accentClass: string;
  hosts: InstallHost[];
  installNote?: string;
  platforms: PlatformId[];
  inside: string[];
  chips: string[];
  security: PluginSecurity;
}

export interface InRepoSitePlugin extends SitePluginBase {
  source: "in-repo";
  entry: PluginEntry;
  copy: InRepoPageCopy;
}

/** What the model reads from a synced plugin's page. */
export interface SyncedPageFields {
  title: string;
  summary: string;
  chips: string[];
  seo: { title: string; description: string };
  install: { hosts: InstallHost[]; note?: string | undefined };
  security?: SyncedSecurity | undefined;
}

export interface SyncedSitePlugin<P extends SyncedPageFields>
  extends SitePluginBase {
  source: "synced";
  page: P;
}

export type SitePlugin<P extends SyncedPageFields = SyncedPageFields> =
  | InRepoSitePlugin
  | SyncedSitePlugin<P>;

/** First-seen order, no duplicates. */
export function platformsOf(
  hosts: readonly { platform: PlatformId }[],
): PlatformId[] {
  return [...new Set(hosts.map((host) => host.platform))];
}

/** What a plugin ships, one label per kind that has any. */
export function insideLabels(entry: PluginEntry): string[] {
  const { workflows, hooks, agents, commands, rules } = entry.inside;
  const counts: [number, string][] = [
    [entry.skills.length, "skill"],
    [workflows.length, "workflow"],
    [hooks.length, "hook"],
    [agents.length, "agent"],
    [commands.length, "command"],
    [rules.length, "rule"],
  ];

  return counts
    .filter(([count]) => count > 0)
    .map(([count, noun]) => pluralize(count, noun));
}

/** The chips of an in-repo plugin's card and hero. */
export function entryChips(entry: PluginEntry): string[] {
  const labels = insideLabels(entry);
  if (isLanguageAgnostic(entry.name)) {
    labels.push("any language");
  }

  return labels;
}

function resolveInRepo({
  plugin: entry,
  copy,
}: PluginPage<InRepoPageCopy>): InRepoSitePlugin {
  const { name, version } = entry;
  const hosts = pluginInstallHosts(entry);
  const site: InRepoSitePlugin = {
    source: "in-repo",
    entry,
    copy,
    name,
    title: copy.title,
    summary: copy.summary ?? entry.description,
    seo: copy.seo,
    version,
    license: "MIT",
    repo: REPO_SLUG,
    sourceUrl: pluginSourceUrl(name),
    path: pluginPath(name),
    accentClass: pluginColorClass(name),
    hosts,
    platforms: platformsOf(hosts),
    inside: insideLabels(entry),
    chips: copy.chips ?? entryChips(entry),
    security: resolveSecurity(REPO_SLUG, {
      ...IN_REPO_SECURITY,
      verify: { commands: [inRepoVerifyCommand(name, version)] },
      onYourMachine: copy.security.onYourMachine,
    }),
  };
  if (entry.opencodePackage !== undefined) {
    site.packageName = entry.opencodePackage;
  }

  return site;
}

function resolveSynced<P extends SyncedPageFields>(
  plugin: SyncedPlugin<P>,
): SyncedSitePlugin<P> {
  const { name, repo, page } = plugin;
  const site: SyncedSitePlugin<P> = {
    source: "synced",
    page,
    name,
    title: page.title,
    summary: page.summary,
    seo: page.seo,
    version: plugin.version,
    license: plugin.license,
    repo,
    sourceUrl: githubRepoUrl(repo),
    path: pluginPath(name),
    accentClass: pluginColorClass(name),
    hosts: page.install.hosts,
    platforms: platformsOf(page.install.hosts),
    inside: [],
    chips: page.chips,
    security: resolveSecurity(repo, page.security),
  };
  if (plugin.package !== undefined) {
    site.packageName = plugin.package;
  }
  if (page.install.note !== undefined) {
    site.installNote = page.install.note;
  }

  return site;
}

/**
 * In-repo plugins first in the site's order, then synced ones in the order given. Throws when a
 * name is in both, since the two would share one URL.
 */
export function resolveSitePlugins<P extends SyncedPageFields>(
  inRepo: readonly PluginPage<InRepoPageCopy>[],
  synced: readonly SyncedPlugin<P>[],
): SitePlugin<P>[] {
  const repoNames = new Set(inRepo.map((page) => page.plugin.name));
  for (const plugin of synced) {
    if (repoNames.has(plugin.name)) {
      throw new Error(
        `plugin ${plugin.name} is both in this repo and synced from ${plugin.repo}`,
      );
    }
  }

  return [
    ...sortPlugins(
      inRepo.map((page) => ({ name: page.plugin.name, page })),
    ).map(({ page }) => resolveInRepo(page)),
    ...synced.map((plugin) => resolveSynced(plugin)),
  ];
}
