import { describe, expect, it } from "vitest";
import { FIXTURE_CATALOG } from "@/test/fixture-catalog";
import { FIXTURE_SITE_PLUGINS } from "@/test/site-plugins";
import { type CatalogSkill, catalogSkills } from "./catalog.ts";
import { canonicalUrl, type SocialImage } from "./head.ts";
import {
  HOME_HEAD,
  pageHead,
  platformHead,
  pluginHead,
  SECURITY_HEAD,
  SKILLS_HEAD,
  skillPages,
  skillsLede,
} from "./pages.ts";
import type { PlatformPageCopy } from "./platform-page.ts";
import {
  hasPage,
  PLATFORMS,
  type PlatformId,
  type PlatformWithPage,
} from "./platforms.ts";
import type { SitePlugin } from "./site-plugins.ts";
import {
  breadcrumbJsonLd,
  softwareApplicationJsonLd,
} from "./structured-data.ts";

function pluginNamed(name: string): SitePlugin {
  const found = FIXTURE_SITE_PLUGINS.find((plugin) => plugin.name === name);
  if (found === undefined) {
    throw new Error(`no fixture plugin ${name}`);
  }
  return found;
}

const CACHE_MANAGER: SitePlugin = pluginNamed("opencode-cache-manager");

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
  it("is titled for the umbrella site, not one plugin family", () => {
    expect(HOME_HEAD.title).toBe(
      "Open-source tooling for coding agents · AI Toolkit",
    );
  });

  it("has a description of 70 to 160 characters naming the platforms", () => {
    expect(HOME_HEAD.description.length).toBeGreaterThanOrEqual(70);
    expect(HOME_HEAD.description.length).toBeLessThanOrEqual(160);
    expect(HOME_HEAD.description).toContain("Claude Code, OpenCode");
    expect(HOME_HEAD.description).toContain("Orca");
  });

  it("carries the site's WebSite node as its only JSON-LD", () => {
    expect(HOME_HEAD.jsonLd?.map((text) => JSON.parse(text))).toEqual([
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "Noppu Labs AI Toolkit",
        url: "https://toolkit.noppu.com/",
        description:
          "Plugins and skills for Claude Code, OpenCode, Orca and any agent that reads skills: code review, investigation, Laravel and React conventions, PHP editing.",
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

describe("SKILLS_HEAD", () => {
  it("has a description of 70 to 160 characters", () => {
    expect(SKILLS_HEAD.description.length).toBeGreaterThanOrEqual(70);
    expect(SKILLS_HEAD.description.length).toBeLessThanOrEqual(160);
  });

  it("is the page at /skills, with a Home > Skills breadcrumb", () => {
    expect(SKILLS_HEAD.path).toBe("/skills");
    expect(SKILLS_HEAD.jsonLd?.map((text) => JSON.parse(text))).toEqual([
      JSON.parse(
        breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Skills", path: "/skills" },
        ]),
      ),
    ]);
  });
});

describe("SECURITY_HEAD", () => {
  it("has the title and a description of 70 to 160 characters", () => {
    expect(SECURITY_HEAD.title).toBe("Security and provenance · AI Toolkit");
    expect(SECURITY_HEAD.description.length).toBeGreaterThanOrEqual(70);
    expect(SECURITY_HEAD.description.length).toBeLessThanOrEqual(160);
  });

  it("is the page at /security, with a Home > Security breadcrumb", () => {
    expect(SECURITY_HEAD.path).toBe("/security");
    expect(SECURITY_HEAD.jsonLd?.map((text) => JSON.parse(text))).toEqual([
      JSON.parse(
        breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Security", path: "/security" },
        ]),
      ),
    ]);
  });
});

describe("skillsLede", () => {
  it("counts the skills and the plugins it is given", () => {
    expect(skillsLede(31, 6)).toMatch(/^All 31 skills across 6 plugins\. /);
  });

  it("keeps the singular for one", () => {
    expect(skillsLede(1, 1)).toMatch(/^All 1 skill across 1 plugin\. /);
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
            { name: "Skills", path: "/skills" },
            { name: "laravel", path: "/plugins/laravel" },
            { name: "laravel-dtos", path: "/skills/laravel-dtos" },
          ]),
        ],
      },
    );
  });
});

describe("pluginHead", () => {
  const image: SocialImage = {
    url: "https://toolkit.noppu.com/_astro/social-preview.png",
    type: "image/png",
    width: 1200,
    height: 600,
    alt: "The cache manager's card",
  };

  it("takes the copy's SEO title and description and the plugin's path for an in-repo plugin, with no image of its own", () => {
    const laravel = pluginNamed("laravel");
    const head = pluginHead(laravel);

    expect(head).toMatchObject({
      title: `${laravel.seo.title} · AI Toolkit`,
      description: laravel.seo.description,
      path: "/plugins/laravel",
    });
    expect(head).not.toHaveProperty("image");
  });

  it("takes the manifest's SEO title and description, the page's path and the image for a synced plugin", () => {
    const head = pluginHead(CACHE_MANAGER, image);

    expect(head).toMatchObject({
      title: `${CACHE_MANAGER.seo.title} · AI Toolkit`,
      description: CACHE_MANAGER.seo.description,
      path: "/plugins/opencode-cache-manager",
      image,
    });
  });

  it("carries the breadcrumb, then the SoftwareApplication, as JSON-LD", () => {
    const { jsonLd } = pluginHead(CACHE_MANAGER, image);

    expect(jsonLd).toEqual([
      expect.any(String),
      softwareApplicationJsonLd(CACHE_MANAGER),
    ]);
  });

  it("names the plugin by name in a Home > Plugins > name breadcrumb", () => {
    for (const plugin of [pluginNamed("review"), CACHE_MANAGER]) {
      const { jsonLd } = pluginHead(plugin);
      const items: { name: string; item: string }[] = JSON.parse(
        jsonLd?.[0] ?? "{}",
      ).itemListElement;

      expect(items.map(({ name, item }) => [name, item])).toEqual([
        ["Home", "https://toolkit.noppu.com/"],
        ["Plugins", "https://toolkit.noppu.com/plugins"],
        [plugin.name, `https://toolkit.noppu.com/plugins/${plugin.name}`],
      ]);
    }
  });
});

function pageOf(id: PlatformId): PlatformWithPage {
  const platform = PLATFORMS[id];
  if (!hasPage(platform)) {
    throw new Error(`the platform "${id}" has no page`);
  }

  return platform;
}

describe("platformHead", () => {
  const copy: PlatformPageCopy = {
    title: "Plugins for OpenCode.",
    seo: {
      title: "Plugins for OpenCode",
      description:
        "Plugins from Noppu Labs for OpenCode: a permission reviewer, a prompt-cache manager, and the toolkit's skills.",
    },
    chip: "OpenCode plugins",
    tagline: "Plugins built for OpenCode, installed with one command.",
    card: "Unattended runs and cheaper sessions on OpenCode.",
    blocks: [{ kind: "built-for", heading: "Fewer prompts." }],
  };

  it("takes the title and description from the page's seo", () => {
    const head = platformHead(pageOf("opencode"), copy);

    expect(head.title).toBe("Plugins for OpenCode · AI Toolkit");
    expect(head.description).toBe(copy.seo.description);
  });

  it("takes the canonical path from the platform's pagePath", () => {
    expect(platformHead(pageOf("orca"), copy).path).toBe("/orca");
    expect(canonicalUrl(platformHead(pageOf("orca"), copy).path)).toBe(
      "https://toolkit.noppu.com/orca",
    );
  });

  it("is the page at /<id>, with a Home > label breadcrumb", () => {
    const head = platformHead(pageOf("opencode"), copy);

    expect(head.path).toBe("/opencode");
    expect(head.jsonLd?.map((text) => JSON.parse(text))).toEqual([
      JSON.parse(
        breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "OpenCode", path: "/opencode" },
        ]),
      ),
    ]);
  });
});
