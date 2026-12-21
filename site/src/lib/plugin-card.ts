import type { PluginCardProps } from "@/components/plugins/PluginCard";
import type { SitePluginBase } from "./site-plugins.ts";

/** What a plugin's card on a listing shows: the hero's chips go under `inside`. */
export function pluginCardProps(plugin: SitePluginBase): PluginCardProps {
  return {
    name: plugin.name,
    href: plugin.path,
    version: plugin.version,
    summary: plugin.summary,
    accentClass: plugin.accentClass,
    platforms: plugin.platforms,
    inside: plugin.chips,
  };
}
