import { type CatalogSkill, catalogSkills } from "./catalog.ts";
import type { PlatformId } from "./platforms.ts";
import type { SitePlugin } from "./site-plugins.ts";

/** Plugins that exist only for the platform. */
export function builtFor(
  plugins: readonly SitePlugin[],
  id: PlatformId,
): SitePlugin[] {
  return plugins.filter(
    (plugin) => plugin.platforms.length === 1 && plugin.platforms[0] === id,
  );
}

/** Plugins that install on the platform and on at least one other. */
export function alsoOn(
  plugins: readonly SitePlugin[],
  id: PlatformId,
): SitePlugin[] {
  return plugins.filter(
    (plugin) => plugin.platforms.includes(id) && plugin.platforms.length > 1,
  );
}

/** Skills of the in-repo plugins that have a host for the platform, in catalog order. */
export function skillsOn(
  plugins: readonly SitePlugin[],
  id: PlatformId,
): CatalogSkill[] {
  return catalogSkills(
    plugins.flatMap((plugin) =>
      plugin.source === "in-repo" && plugin.platforms.includes(id)
        ? [plugin.entry]
        : [],
    ),
  );
}

/** The first command of the plugin's first host for the platform. */
export function platformCommand(plugin: SitePlugin, id: PlatformId): string {
  const command = plugin.hosts.find((host) => host.platform === id)
    ?.commands[0];
  if (command === undefined) {
    throw new Error(`${plugin.name} has no ${id} install command`);
  }

  return command;
}
