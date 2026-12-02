import { describe, expect, it } from "vitest";
import { FIXTURE_CATALOG } from "@/test/fixture-catalog";
import { CACHE_MANAGER_PLUGIN } from "@/test/opencode-plugins";
import { FIXTURE_PLUGIN_COPY } from "@/test/plugin-copy";
import { type CatalogSkill, catalogSkills } from "./catalog.ts";
import type { SocialImage } from "./head.ts";
import {
  HOME_HEAD,
  opencodePluginHead,
  pageHead,
  pluginHead,
  skillPages,
} from "./pages.ts";
import {
  breadcrumbJsonLd,
  softwareApplicationJsonLd,
} from "./structured-data.ts";

const skills = catalogSkills(FIXTURE_CATALOG.plugins);

function skillNamed(name: string): CatalogSkill {
  const found = skills.find((skill) => skill.name === name);
  if (found === undefined) {
    throw new Error(`no fixture skill ${name}`);
  }
  return found;
}

const dtos = skillNamed("laravel-dtos");
const enums = skillNamed("laravel-enums");
const shadcn = skillNamed("shadcn");

describe("skillPages", () => {
  it("lists a page per skill in the given order", () => {
    expect(skillPages(skills).map((page) => page.skill)).toEqual(skills);
  });

  it("gives each skill page the plugin's other skills", () => {
    const pages = skillPages(skills);
    const siblingsOf = (skill: CatalogSkill): CatalogSkill[] | undefined =>
      pages.find((page) => page.skill === skill)?.siblings;

    expect(siblingsOf(dtos)).toEqual([enums]);
    expect(siblingsOf(shadcn)).toEqual([]);
  });
});

describe("HOME_HEAD", () => {
  it("carries the site's WebSite node as its only JSON-LD", () => {
    expect(HOME_HEAD.jsonLd?.map((text) => JSON.parse(text))).toEqual([
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "Noppu Labs AI Toolkit",
        url: "https://toolkit.noppu.com/",
        description:
          "Deep code review and grounded investigation in PHP, TypeScript, Python and beyond, plus Laravel and React packs. For Claude Code, OpenCode and other agents.",
        publisher: {
          "@type": "Organization",
          "@id": "https://noppu.com/#organization",
          name: "Noppu Labs",
          url: "https://noppu.com/",
          sameAs: ["https://github.com/noppu-labs"],
        },
      },
    ]);
  });
});

describe("pageHead", () => {
  it("gives the home page the home head", () => {
    expect(pageHead({ kind: "home" })).toBe(HOME_HEAD);
  });

  it("names the skill and its plugin on a skill page", () => {
    expect(pageHead({ kind: "skill", skill: dtos, siblings: [enums] })).toEqual(
      {
        title: "laravel-dtos agent skill · AI Toolkit",
        description: `${dtos.summary} Part of AI Toolkit's laravel plugin for Claude Code, OpenCode and other agents.`,
        path: "/skills/laravel-dtos",
        jsonLd: [
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "laravel", path: "/plugins/laravel" },
            { name: "laravel-dtos", path: "/skills/laravel-dtos" },
          ]),
        ],
      },
    );
  });
});

describe("opencodePluginHead", () => {
  const image: SocialImage = {
    url: "https://toolkit.noppu.com/_astro/social-preview.png",
    type: "image/png",
    width: 1200,
    height: 600,
    alt: "The cache manager's card",
  };

  it("takes the manifest's SEO title and description, the page's path and the image", () => {
    const head = opencodePluginHead(CACHE_MANAGER_PLUGIN, image);

    expect(head).toMatchObject({
      title: `${CACHE_MANAGER_PLUGIN.page.seo.title} · AI Toolkit`,
      description: CACHE_MANAGER_PLUGIN.page.seo.description,
      path: "/opencode/opencode-cache-manager",
      image,
    });
  });

  it("carries the breadcrumb, then the SoftwareApplication, as JSON-LD", () => {
    const { jsonLd } = opencodePluginHead(CACHE_MANAGER_PLUGIN, image);

    expect(jsonLd).toEqual([
      expect.any(String),
      softwareApplicationJsonLd(CACHE_MANAGER_PLUGIN),
    ]);
  });

  it("carries the Home › OpenCode › title breadcrumb as JSON-LD", () => {
    const { jsonLd } = opencodePluginHead(CACHE_MANAGER_PLUGIN, image);
    const items: { name: string; item: string }[] = JSON.parse(
      jsonLd?.[0] ?? "{}",
    ).itemListElement;

    expect(items.map(({ name, item }) => [name, item])).toEqual([
      ["Home", "https://toolkit.noppu.com/"],
      ["OpenCode", "https://toolkit.noppu.com/opencode"],
      [
        CACHE_MANAGER_PLUGIN.page.title,
        "https://toolkit.noppu.com/opencode/opencode-cache-manager",
      ],
    ]);
  });
});

describe("pluginHead", () => {
  it("takes the copy's SEO title and description, the plugin's path and a breadcrumb", () => {
    expect(
      pluginHead({ plugin: { name: "laravel" }, copy: FIXTURE_PLUGIN_COPY }),
    ).toEqual({
      title: `${FIXTURE_PLUGIN_COPY.seo.title} · AI Toolkit`,
      description: FIXTURE_PLUGIN_COPY.seo.description,
      path: "/plugins/laravel",
      jsonLd: [
        breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "laravel", path: "/plugins/laravel" },
        ]),
      ],
    });
  });
});
