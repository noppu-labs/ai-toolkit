/**
 * Production's origin: the canonical links, the social card tags, robots.txt and the
 * sitemaps name it. The sitemaps take it from `site` in `astro.config.ts`.
 */
export const SITE_URL = "https://toolkit.noppu.com";

export const PRIVACY_PATH = "/privacy";

/** The catalogue of every plugin. */
export const PLUGINS_PATH = "/plugins";

/** What the toolkit holds its projects to, and where each plugin's evidence lives. */
export const SECURITY_PATH = "/security";

/** The catalogue of every skill. */
export const SKILLS_PATH = "/skills";

/** A skill's own page, which the build prerenders. */
export function skillPath(skill: string): string {
  return `${SKILLS_PATH}/${encodeURIComponent(skill)}`;
}

/** A plugin's own page, which the build prerenders. */
export function pluginPath(plugin: string): string {
  return `/plugins/${encodeURIComponent(plugin)}`;
}

export function pluginSkillsPath(plugin: string): string {
  return `${pluginPath(plugin)}#skills`;
}

/** The security panel on a plugin's page. */
export function pluginSecurityPath(plugin: string): string {
  return `${pluginPath(plugin)}#security`;
}

/**
 * On the page's own origin, so a link copied on a preview deployment opens that preview.
 * Astro renders the page in Node at build time, where there is no window, so the built
 * HTML names production.
 */
export function skillShareUrl(skill: string): string {
  const origin =
    typeof window === "undefined" ? SITE_URL : window.location.origin;
  return `${origin}${skillPath(skill)}`;
}
