import { canonicalUrl, SITE_NAME } from "./head.ts";
import type { SitePluginBase } from "./site-plugins.ts";
import { githubRepoUrl, npmPackageUrl } from "./synced.ts";

/** The organization node noppu.com publishes, referenced by its `@id` so both sites describe one entity. */
export const NOPPU_LABS = {
  "@type": "Organization",
  "@id": "https://noppu.com/#organization",
  name: "Noppu Labs",
  url: "https://noppu.com/",
  sameAs: ["https://github.com/noppu-labs"],
} as const;

/** Each OpenCode plugin was checked by hand on all three systems. */
export const OPENCODE_OPERATING_SYSTEMS = "Linux, macOS, Windows";

/** JSON text safe to write into a `<script type="application/ld+json">`: every `<` becomes `\u003c`, which JSON reads back as `<`, so no value can close the element. */
function scriptSafeJson(data: object): string {
  return JSON.stringify(data).replaceAll("<", "\\u003c");
}

/** The JSON-LD text of a `BreadcrumbList`, each crumb's `item` an absolute URL on production. */
export function breadcrumbJsonLd(
  crumbs: readonly { name: string; path: string }[],
): string {
  return scriptSafeJson({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: canonicalUrl(crumb.path),
    })),
  });
}

/** What the plugin's JSON-LD reads. */
type SoftwareSource = Pick<
  SitePluginBase,
  | "name"
  | "title"
  | "seo"
  | "version"
  | "repo"
  | "packageName"
  | "path"
  | "platforms"
> & { source: "in-repo" | "synced" };

/** `alternateName` (the scoped npm package) and `sameAs` (repository and package) tell the plugin apart from same-named projects elsewhere. `operatingSystem` is for synced plugins on the `opencode` platform, each checked by hand on all three systems. */
export function softwareApplicationJsonLd(plugin: SoftwareSource): string {
  const { packageName } = plugin;

  return scriptSafeJson({
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: plugin.title,
    ...(packageName === undefined ? {} : { alternateName: packageName }),
    description: plugin.seo.description,
    url: canonicalUrl(plugin.path),
    applicationCategory: "DeveloperApplication",
    ...(plugin.source === "synced" && plugin.platforms.includes("opencode")
      ? { operatingSystem: OPENCODE_OPERATING_SYSTEMS }
      : {}),
    softwareVersion: plugin.version,
    sameAs: [
      githubRepoUrl(plugin.repo),
      ...(packageName === undefined ? [] : [npmPackageUrl(packageName)]),
    ],
    author: NOPPU_LABS,
    publisher: NOPPU_LABS,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  });
}

/** The site itself, named as `og:site_name` names it, for the home page. */
export function websiteJsonLd(description: string): string {
  return scriptSafeJson({
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: canonicalUrl("/"),
    description,
    publisher: NOPPU_LABS,
  });
}
