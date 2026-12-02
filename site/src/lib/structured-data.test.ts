import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { REVIEWER_PLUGIN } from "@/test/opencode-plugins";
import {
  breadcrumbJsonLd,
  softwareApplicationJsonLd,
  websiteJsonLd,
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
  /** `softwareApplicationJsonLd` for the reviewer, with this title and SEO description. */
  function withCopy(title: string, description: string): string {
    return softwareApplicationJsonLd({
      ...REVIEWER_PLUGIN,
      page: { title, seo: { title, description } },
    });
  }

  it("describes the plugin from its manifest and lock entry", () => {
    const text = softwareApplicationJsonLd(REVIEWER_PLUGIN);
    const noppuLabs = {
      "@type": "Organization",
      "@id": "https://noppu.com/#organization",
      name: "Noppu Labs",
      url: "https://noppu.com/",
      sameAs: ["https://github.com/noppu-labs"],
    };

    expect(JSON.parse(text)).toEqual({
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "OpenCode Permission Reviewer",
      alternateName: "@noppu-labs/opencode-permission-reviewer",
      description:
        "An OpenCode plugin that sends permission prompts to an AI reviewer. Routine actions run, risky ones are blocked, and unclear ones come to you.",
      url: "https://toolkit.noppu.com/opencode/opencode-permission-reviewer",
      applicationCategory: "DeveloperApplication",
      operatingSystem: "Linux, macOS, Windows",
      softwareVersion: "3.4.1",
      sameAs: [
        "https://github.com/noppu-labs/opencode-permission-reviewer",
        "https://www.npmjs.com/package/@noppu-labs/opencode-permission-reviewer",
      ],
      author: noppuLabs,
      publisher: noppuLabs,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    });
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
