import { canonicalUrl, SITE_NAME } from "./head.ts";
import {
  githubRepoUrl,
  npmPackageUrl,
  type OpenCodePlugin,
  opencodePluginPath,
} from "./opencode.ts";

/** An OpenCode plugin with the manifest fields its page's head reads. */
export type OpenCodePluginSource = OpenCodePlugin<{
  title: string;
  seo: { title: string; description: string };
}>;

/** The organization node noppu.com publishes, referenced by its `@id` so both sites describe one entity. */
const NOPPU_LABS = {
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

/** `alternateName` (the scoped npm package) and `sameAs` (repository and package) tell the plugin apart from same-named projects elsewhere. */
export function softwareApplicationJsonLd(
  plugin: Pick<
    OpenCodePluginSource,
    "name" | "repo" | "package" | "version" | "page"
  >,
): string {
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
    sameAs: [githubRepoUrl(plugin.repo), npmPackageUrl(plugin.package)],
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
