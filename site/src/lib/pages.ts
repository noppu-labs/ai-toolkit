import type { CatalogSkill } from "./catalog.ts";
import type { SocialImage } from "./head.ts";
import type { PlatformPageCopy } from "./platform-page.ts";
import type { Platform } from "./platforms.ts";
import { pluralize } from "./pluralize.ts";
import {
  PLUGINS_PATH,
  PRIVACY_PATH,
  pluginPath,
  SECURITY_PATH,
  SKILLS_PATH,
  skillPath,
} from "./site.ts";
import type { SitePlugin } from "./site-plugins.ts";
import {
  breadcrumbJsonLd,
  softwareApplicationJsonLd,
  websiteJsonLd,
} from "./structured-data.ts";

/** What a page's `<head>` names; `Base.astro` writes it into the title, description and social tags. */
export interface PageHead {
  title: string;
  description: string;
  /** Root-relative, with no trailing slash past the root: `/`, `/privacy`, `/skills/<name>`, `/plugins`, `/plugins/<name>` or a platform's page such as `/opencode`. */
  path: string;
  /** The link preview's image; the site's social card when left out. */
  image?: SocialImage;
  /** JSON-LD texts, one `<script type="application/ld+json">` each, already safe to write into it. */
  jsonLd?: readonly string[];
}

export type SitePage =
  | { kind: "home" }
  | {
      kind: "skill";
      skill: CatalogSkill;
      /** The plugin's other skills, in catalog order. */
      siblings: CatalogSkill[];
    };

const HOME_DESCRIPTION =
  "Plugins and skills for Claude Code, OpenCode, Orca and any agent that reads skills: code review, investigation, Laravel and React conventions, PHP editing.";

/** The home page's head; `tests/dist/head.test.ts` checks the built page against it. */
export const HOME_HEAD: PageHead = {
  title: "Open-source tooling for coding agents · AI Toolkit",
  description: HOME_DESCRIPTION,
  path: "/",
  jsonLd: [websiteJsonLd(HOME_DESCRIPTION)],
};

export const PLUGINS_HEAD: PageHead = {
  title: "Plugins for Claude Code, OpenCode and more · AI Toolkit",
  description:
    "Every Noppu Labs plugin for coding agents, from this repo and others, tagged by the agents it installs on. Filter the list to the agent you use.",
  path: PLUGINS_PATH,
  jsonLd: [
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Plugins", path: PLUGINS_PATH },
    ]),
  ],
};

export const SKILLS_HEAD: PageHead = {
  title: "Agent skills catalogue · AI Toolkit",
  description:
    "Every skill across the plugins. Open one to read what your agent reads, copy its install command, or go to the plugin that ships it.",
  path: SKILLS_PATH,
  jsonLd: [
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Skills", path: SKILLS_PATH },
    ]),
  ],
};

export const SECURITY_HEAD: PageHead = {
  title: "Security and provenance · AI Toolkit",
  description:
    "The standard a plugin's project is held to: attested builds, OpenSSF checks, pinned dependencies and private reporting, with each plugin's evidence linked.",
  path: SECURITY_PATH,
  jsonLd: [
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Security", path: SECURITY_PATH },
    ]),
  ],
};

/** The skills page's lede, with the counts the catalogue has. */
export function skillsLede(skillCount: number, pluginCount: number): string {
  return `All ${pluralize(skillCount, "skill")} across ${pluralize(pluginCount, "plugin")}. Open one to read what your agent reads, copy its install command, or go to the plugin that ships it.`;
}

export const PRIVACY_HEAD: PageHead = {
  title: "Privacy · AI Toolkit",
  description:
    "What AI Toolkit's site measures with Google Analytics, only with your consent, what it stores in your browser, and how to change your answer.",
  path: PRIVACY_PATH,
};

/** The head of a plugin's page; `image` is the plugin's own link preview, when it has one. */
export function pluginHead(plugin: SitePlugin, image?: SocialImage): PageHead {
  return {
    title: `${plugin.seo.title} · AI Toolkit`,
    description: plugin.seo.description,
    path: plugin.path,
    ...(image === undefined ? {} : { image }),
    jsonLd: [
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Plugins", path: PLUGINS_PATH },
        { name: plugin.name, path: plugin.path },
      ]),
      softwareApplicationJsonLd(plugin),
    ],
  };
}

/** The head of a platform's page, at the platform's `pagePath`. */
export function platformHead(
  platform: Platform,
  copy: PlatformPageCopy,
): PageHead {
  if (platform.pagePath === undefined) {
    throw new Error(`the platform "${platform.id}" has no page`);
  }
  const path = platform.pagePath;

  return {
    title: `${copy.seo.title} · AI Toolkit`,
    description: copy.seo.description,
    path,
    jsonLd: [
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: platform.label, path },
      ]),
    ],
  };
}

/** A page per skill, in the given order, each with the plugin's other skills in catalog order. */
export function skillPages(
  skills: readonly CatalogSkill[],
): { skill: CatalogSkill; siblings: CatalogSkill[] }[] {
  return skills.map((skill) => ({
    skill,
    siblings: skills.filter(
      (other) => other.plugin === skill.plugin && other !== skill,
    ),
  }));
}

export function pageHead(page: SitePage): PageHead {
  if (page.kind === "home") {
    return HOME_HEAD;
  }
  const { skill } = page;
  const path = skillPath(skill.name);
  return {
    title: `${skill.name} agent skill · AI Toolkit`,
    description: `${skill.summary} Part of AI Toolkit's ${skill.plugin} plugin for Claude Code, OpenCode and other agents.`,
    path,
    jsonLd: [
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Skills", path: SKILLS_PATH },
        {
          name: skill.plugin,
          path: pluginPath(skill.plugin),
        },
        { name: skill.name, path },
      ]),
    ],
  };
}
