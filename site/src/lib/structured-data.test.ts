import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { FIXTURE_SITE_PLUGINS } from "@/test/site-plugins";
import { RELEASE_ONLY_PLUGIN } from "@/test/synced-plugins";
import type { SitePlugin } from "./site-plugins.ts";
import { resolveSitePlugins } from "./site-plugins.ts";
import {
  breadcrumbJsonLd,
  NOPPU_LABS,
  softwareApplicationJsonLd,
  websiteJsonLd,
} from "./structured-data.ts";

const CRUMBS = [
  { name: "Home", path: "/" },
  { name: "Plugins", path: "/plugins" },
  { name: "OpenCode Cache Manager", path: "/plugins/opencode-cache-manager" },
] as const;

interface ListItem {
  "@type": string;
  position: number;
  name: string;
  item: string;
}

function listItems(text: string): ListItem[] {
  const data: { itemListElement: ListItem[] } = JSON.parse(text);
  return data.itemListElement;
}

describe("breadcrumbJsonLd", () => {
  it("lists the crumbs as a BreadcrumbList with absolute URLs", () => {
    const text = breadcrumbJsonLd(CRUMBS);

    expect(JSON.parse(text)).toMatchObject({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
    });
    expect(listItems(text)).toEqual([
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: "https://toolkit.noppu.com/",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Plugins",
        item: "https://toolkit.noppu.com/plugins",
      },
      {
        "@type": "ListItem",
        position: 3,
        name: "OpenCode Cache Manager",
        item: "https://toolkit.noppu.com/plugins/opencode-cache-manager",
      },
    ]);
  });

  it("escapes < so a name can never close the script element", () => {
    const name = "a</script><b>";
    const text = breadcrumbJsonLd([{ name, path: "/" }]);

    expect(text).not.toContain("</script");
    expect(text).not.toContain("<");
    // Six characters for each `<`: a backslash, then u003c.
    expect(text).toContain(String.raw`a\u003c/script>\u003cb>`);
    expect(listItems(text)[0]?.name).toBe(name);
  });
});

function pluginNamed(name: string): SitePlugin {
  const found = FIXTURE_SITE_PLUGINS.find((plugin) => plugin.name === name);
  if (found === undefined) {
    throw new Error(`no fixture plugin ${name}`);
  }
  return found;
}

describe("softwareApplicationJsonLd", () => {
  const reviewer: SitePlugin = pluginNamed("opencode-permission-reviewer");

  /** `softwareApplicationJsonLd` for the reviewer, with this title and SEO description. */
  function withCopy(title: string, description: string): string {
    return softwareApplicationJsonLd({
      ...reviewer,
      title,
      seo: { title, description },
    });
  }

  it("describes a synced plugin from its manifest and lock entry, at its /plugins URL, with its operating systems", () => {
    expect(JSON.parse(softwareApplicationJsonLd(reviewer))).toEqual({
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "OpenCode Permission Reviewer",
      alternateName: "@noppu-labs/opencode-permission-reviewer",
      description:
        "An OpenCode plugin that sends permission prompts to an AI reviewer. Routine actions run, risky ones are blocked, and unclear ones come to you.",
      url: "https://toolkit.noppu.com/plugins/opencode-permission-reviewer",
      applicationCategory: "DeveloperApplication",
      operatingSystem: "Linux, macOS, Windows",
      softwareVersion: "3.4.1",
      sameAs: [
        "https://github.com/noppu-labs/opencode-permission-reviewer",
        "https://www.npmjs.com/package/@noppu-labs/opencode-permission-reviewer",
      ],
      author: NOPPU_LABS,
      publisher: NOPPU_LABS,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    });
  });

  it("describes an in-repo plugin with a package by the repo and the package, and no operating system", () => {
    const investigate = pluginNamed("investigate");
    const data = JSON.parse(softwareApplicationJsonLd(investigate));

    expect(data).toMatchObject({
      name: investigate.title,
      alternateName: "@noppu-labs/opencode-investigate",
      url: "https://toolkit.noppu.com/plugins/investigate",
      softwareVersion: investigate.version,
      sameAs: [
        "https://github.com/noppu-labs/ai-toolkit",
        "https://www.npmjs.com/package/@noppu-labs/opencode-investigate",
      ],
    });
    expect(data).not.toHaveProperty("operatingSystem");
  });

  it("describes a synced Orca plugin with no package by its repository alone", () => {
    const [orca] = resolveSitePlugins([], [RELEASE_ONLY_PLUGIN]);
    const data = JSON.parse(softwareApplicationJsonLd(orca as SitePlugin));

    expect(data).not.toHaveProperty("operatingSystem");
    expect(data).not.toHaveProperty("alternateName");
    expect(data.sameAs).toEqual([
      "https://github.com/noppu-labs/orca-reviewer",
    ]);
  });

  it("leaves out the alternate name and the npm link for a plugin with no package", () => {
    const data = JSON.parse(softwareApplicationJsonLd(pluginNamed("laravel")));

    expect(data).not.toHaveProperty("alternateName");
    expect(data.sameAs).toEqual(["https://github.com/noppu-labs/ai-toolkit"]);
  });

  it("escapes < so a title or description can never close the script element", () => {
    const value = "a</script><b>";
    const text = withCopy(value, value);
    const data: { name: string; description: string } = JSON.parse(text);

    expect(text).not.toContain("</script");
    expect(text).not.toContain("<");
    expect(text).toContain(String.raw`a\u003c/script>\u003cb>`);
    expect(data.name).toBe(value);
    expect(data.description).toBe(value);
  });

  it("keeps any <-heavy title and description intact and free of <", () => {
    const markup = fc
      .array(fc.constantFrom("<", "/", "script", "a", "</script>"))
      .map((parts) => parts.join(""));

    fc.assert(
      fc.property(markup, markup, (title, description) => {
        const text = withCopy(title, description);
        const data: { name: string; description: string } = JSON.parse(text);

        expect(text).not.toContain("<");
        expect(data.name).toBe(title);
        expect(data.description).toBe(description);
      }),
    );
  });
});

describe("websiteJsonLd", () => {
  it("names the site as og:site_name does, published by Noppu Labs", () => {
    const text = websiteJsonLd("Agent skills for code review.");

    expect(JSON.parse(text)).toEqual({
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Noppu Labs AI Toolkit",
      url: "https://toolkit.noppu.com/",
      description: "Agent skills for code review.",
      publisher: {
        "@type": "Organization",
        "@id": "https://noppu.com/#organization",
        name: "Noppu Labs",
        url: "https://noppu.com/",
        sameAs: ["https://github.com/noppu-labs"],
      },
    });
  });

  it("escapes < so the description can never close the script element", () => {
    const value = "a</script><b>";
    const text = websiteJsonLd(value);
    const data: { description: string } = JSON.parse(text);

    expect(text).not.toContain("<");
    expect(data.description).toBe(value);
  });
});
