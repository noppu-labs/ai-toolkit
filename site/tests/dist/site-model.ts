import { fileURLToPath } from "node:url";
import { buildCatalog } from "../../scripts/build-catalog.ts";
import { readSyncedPlugins } from "../../scripts/opencode/content.ts";
import { readPluginCopy } from "../../scripts/plugin-copy.ts";
import type { Catalog } from "../../src/catalog-types.ts";
import type { OpenCodePlugin } from "../../src/lib/opencode.ts";
import type {
  InRepoPageCopy,
  RawSyncedManifest,
} from "../../src/lib/page-manifest.ts";
import {
  joinPluginPages,
  type PluginPage,
} from "../../src/lib/plugin-pages.ts";
import {
  resolveSitePlugins,
  type SitePlugin,
} from "../../src/lib/site-plugins.ts";

export const REPO_ROOT: string = fileURLToPath(
  new URL("../../..", import.meta.url),
);
export const SITE_DIR: string = fileURLToPath(
  new URL("../..", import.meta.url),
);

export const CATALOG: Catalog = buildCatalog(REPO_ROOT);

/** The in-repo plugins beside their copy, in the site's plugin order. */
export const IN_REPO_PAGES: PluginPage<InRepoPageCopy>[] = joinPluginPages(
  CATALOG.plugins,
  readPluginCopy(SITE_DIR).map(({ name, copy }) => ({ id: name, data: copy })),
);

/** The synced plugins as the lock and their manifests give them; image fields stay raw paths. */
export const SYNCED_PLUGINS: OpenCodePlugin<RawSyncedManifest>[] =
  readSyncedPlugins(SITE_DIR).map(({ name, entry, manifest }) => ({
    name,
    repo: entry.repo,
    package: entry.package,
    version: entry.version,
    license: entry.license,
    page: manifest,
  }));

/** The model the built pages are made from, read in Node the way the build reads it. */
export function distSitePlugins(): SitePlugin<RawSyncedManifest>[] {
  return resolveSitePlugins(IN_REPO_PAGES, SYNCED_PLUGINS);
}
