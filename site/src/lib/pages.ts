import type { PluginEntry } from "../catalog-types.ts";
import type { CatalogSkill } from "./catalog.ts";
import type { SocialImage } from "./head.ts";
import { OPENCODE_PATH, opencodePluginPath } from "./opencode.ts";
import type { InRepoPageCopy } from "./page-manifest.ts";
import { PLUGINS_PATH, PRIVACY_PATH, pluginPath, skillPath } from "./site.ts";
import {
  breadcrumbJsonLd,
  type OpenCodePluginSource,
  softwareApplicationJsonLd,
  websiteJsonLd,
} from "./structured-data.ts";

/** What a page's `<head>` names; `Base.astro` writes it into the title, description and social tags. */
export interface PageHead {
  title: string;
  description: string;
  /** Root-relative, with no trailing slash past the root: `/`, `/privacy`, `/skills/<name>`, `/plugins`, `/plugins/<name>`, `/opencode` or `/opencode/<name>`. */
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
  "Deep code review and grounded investigation in PHP, TypeScript, Python and beyond, plus Laravel and React packs. For Claude Code, OpenCode and other agents.";

/** The home page's head; `tests/dist/head.test.ts` checks the built page against it. */
export const HOME_HEAD: PageHead = {
  title: "Agent skills for Claude Code, OpenCode and more · AI Toolkit",
  description: HOME_DESCRIPTION,
  path: "/",
  jsonLd: [websiteJsonLd(HOME_DESCRIPTION)],
};

export const OPENCODE_HUB_HEAD: PageHead = {
  title:
    "OpenCode plugins for permission review and prompt caching · AI Toolkit",
  description:
    "Four OpenCode plugins from Noppu Labs: an AI permission reviewer, a prompt cache manager, and the toolkit's review and investigate packages.",
  path: OPENCODE_PATH,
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

export const PRIVACY_HEAD: PageHead = {
  title: "Privacy · AI Toolkit",
  description:
    "What AI Toolkit's site measures with Google Analytics, only with your consent, what it stores in your browser, and how to change your answer.",
  path: PRIVACY_PATH,
};

export function opencodePluginHead(
  plugin: OpenCodePluginSource,
  image: SocialImage,
): PageHead {
  const path = opencodePluginPath(plugin.name);
  return {
    title: `${plugin.page.seo.title} · AI Toolkit`,
    description: plugin.page.seo.description,
    path,
    image,
    jsonLd: [
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "OpenCode", path: OPENCODE_PATH },
        { name: plugin.page.title, path },
      ]),
      softwareApplicationJsonLd(plugin),
    ],
  };
}

type PluginHeadSource = {
  plugin: Pick<PluginEntry, "name">;
  copy: Pick<InRepoPageCopy, "seo">;
};

export function pluginHead(page: PluginHeadSource): PageHead {
  const path = pluginPath(page.plugin.name);

  return {
    title: `${page.copy.seo.title} · AI Toolkit`,
    description: page.copy.seo.description,
    path,
    jsonLd: [
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: page.plugin.name, path },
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
        {
          name: skill.plugin,
          path: pluginPath(skill.plugin),
        },
        { name: skill.name, path },
      ]),
    ],
  };
}
