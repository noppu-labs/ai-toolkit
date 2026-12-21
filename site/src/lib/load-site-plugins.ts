import { loadPluginPages } from "./load-plugin-pages.ts";
import { loadSyncedPlugins, type SyncedPage } from "./load-synced.ts";
import { resolveSitePlugins, type SitePlugin } from "./site-plugins.ts";

export async function loadSitePlugins(): Promise<SitePlugin<SyncedPage>[]> {
  return resolveSitePlugins(await loadPluginPages(), await loadSyncedPlugins());
}
