import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { REVIEWER_PLUGIN } from "@/test/opencode-plugins";
import {
  breadcrumbJsonLd,
  OPENCODE_OPERATING_SYSTEMS,
  softwareApplicationJsonLd,
} from "./structured-data.ts";

const CRUMBS = [
  { name: "Home", path: "/" },
  { name: "OpenCode", path: "/opencode" },
  { name: "OpenCode Cache Manager", path: "/opencode/opencode-cache-manager" },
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
        name: "OpenCode",
        item: "https://toolkit.noppu.com/opencode",
      },
      {
        "@type": "ListItem",
        position: 3,
        name: "OpenCode Cache Manager",
        item: "https://toolkit.noppu.com/opencode/opencode-cache-manager",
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

describe("softwareApplicationJsonLd", () => {
  it("describes the plugin from its manifest and lock entry", () => {
    const text = softwareApplicationJsonLd(REVIEWER_PLUGIN);
    const noppuLabs = {
      "@type": "Organization",
      name: "Noppu Labs",
      url: "https://toolkit.noppu.com/",
    };

    expect(JSON.parse(text)).toEqual({
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: REVIEWER_PLUGIN.page.title,
      alternateName: "@noppu-labs/opencode-permission-reviewer",
      description: REVIEWER_PLUGIN.page.seo.description,
      url: "https://toolkit.noppu.com/opencode/opencode-permission-reviewer",
      applicationCategory: "DeveloperApplication",
      operatingSystem: OPENCODE_OPERATING_SYSTEMS,
      softwareVersion: REVIEWER_PLUGIN.version,
      downloadUrl:
        "https://www.npmjs.com/package/@noppu-labs/opencode-permission-reviewer",
      sameAs: [
        "https://github.com/noppu-labs/opencode-permission-reviewer",
        "https://www.npmjs.com/package/@noppu-labs/opencode-permission-reviewer",
      ],
      author: noppuLabs,
      publisher: noppuLabs,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    });
  });

  it("keeps any title and description intact and free of <", () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (title, description) => {
        const text = softwareApplicationJsonLd({
          ...REVIEWER_PLUGIN,
          page: { title, seo: { description } },
        });
        const data: { name: string; description: string } = JSON.parse(text);

        expect(text).not.toContain("<");
        expect(data.name).toBe(title);
        expect(data.description).toBe(description);
      }),
    );
  });
});
