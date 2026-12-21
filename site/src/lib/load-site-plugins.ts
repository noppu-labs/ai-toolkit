import { loadOpenCodePlugins, type OpenCodePage } from "./load-opencode.ts";
import { loadPluginPages } from "./load-plugin-pages.ts";
import { resolveSitePlugins, type SitePlugin } from "./site-plugins.ts";

export async function loadSitePlugins(): Promise<SitePlugin<OpenCodePage>[]> {
  return resolveSitePlugins(
    await loadPluginPages(),
    await loadOpenCodePlugins(),
  );
}
