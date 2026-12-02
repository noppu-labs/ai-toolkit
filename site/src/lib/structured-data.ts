import { canonicalUrl } from "./head.ts";
import {
  githubRepoUrl,
  npmPackageUrl,
  opencodePluginPath,
} from "./opencode.ts";

/**
 * The systems OpenCode plugins are checked on. The plugin manifests name no
 * operating system, so this one value covers every plugin; the permission
 * reviewer's compatibility notes list Linux and macOS and call others untested.
 */
export const OPENCODE_OPERATING_SYSTEMS = "Linux, macOS";

const NOPPU_LABS = {
  "@type": "Organization",
  name: "Noppu Labs",
  url: canonicalUrl("/"),
} as const;

/**
 * JSON text for a `<script type="application/ld+json">`. Every `<` is written as
 * the escape `<`, which JSON reads back as `<`, so no value can close the
 * `<script>` element the text goes into.
 */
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

/**
 * The JSON-LD text of an OpenCode plugin's `SoftwareApplication`. The scoped npm
 * package as `alternateName`, and the plugin's own repository and package in
 * `sameAs`, tell it apart from same-named projects elsewhere.
 */
export function softwareApplicationJsonLd(plugin: {
  name: string;
  repo: string;
  package: string;
  version: string;
  page: { title: string; seo: { description: string } };
}): string {
  const packageUrl = npmPackageUrl(plugin.package);

  return scriptSafeJson({
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: plugin.page.title,
    alternateName: plugin.package,
    description: plugin.page.seo.description,
    url: canonicalUrl(opencodePluginPath(plugin.name)),
    applicationCategory: "DeveloperApplication",
    operatingSystem: OPENCODE_OPERATING_SYSTEMS,
    softwareVersion: plugin.version,
    downloadUrl: packageUrl,
    sameAs: [githubRepoUrl(plugin.repo), packageUrl],
    author: NOPPU_LABS,
    publisher: NOPPU_LABS,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  });
}
