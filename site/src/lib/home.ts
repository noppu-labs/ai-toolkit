import type { PluginCardProps } from "../components/plugins/PluginCard.tsx";
import type { CatalogSkill } from "./catalog.ts";
import {
  PLATFORM_IDS,
  PLATFORMS,
  type PlatformId,
  platformsWithPages,
} from "./platforms.ts";
import { pluginCardProps } from "./plugin-card.ts";
import { skillPath } from "./site.ts";
import type { SitePlugin } from "./site-plugins.ts";

/** The plugins the home page features, in order. */
export const FEATURED_PLUGINS: readonly string[] = [
  "review",
  "investigate",
  "opencode-permission-reviewer",
  "opencode-cache-manager",
];

/** The skills the home page lists, in order. */
export const FEATURED_SKILLS: readonly string[] = [
  "pr-review",
  "deep",
  "laravel-dtos",
  "shadcn",
];

export interface HomeFeatured {
  plugins: readonly string[];
  skills: readonly string[];
}

export interface HomeHeroProps {
  /** The sentence under the heading. */
  lede: string;
  /** One tag per platform in use. */
  platformTags: string[];
  pluginCount: number;
  skillCount: number;
  platformCount: number;
}

export interface HomeSkillRow {
  name: string;
  summary: string;
  href: string;
  /** The plugin that ships the skill, for the tag's colour. */
  plugin: string;
}

export interface PlatformCardProps {
  id: PlatformId;
  label: string;
  href: string;
  /** The platform's line from its page's copy. */
  line: string;
  /** The platform's logo, when it has one. */
  logo?: string;
}

/** What `index.astro` hands the home page's sections. */
export interface HomeProps {
  hero: HomeHeroProps;
  pluginCount: number;
  plugins: PluginCardProps[];
  skillCount: number;
  skills: HomeSkillRow[];
}

/** Every platform some plugin installs on, in registry order. */
function platformsInUse(plugins: readonly SitePlugin[]): PlatformId[] {
  return PLATFORM_IDS.filter((id) =>
    plugins.some((plugin) => plugin.platforms.includes(id)),
  );
}

/** "A, B and C": the registry order, with the skills CLI last as "any agent that reads skills". */
function platformPhrase(ids: readonly PlatformId[]): string {
  const names: string[] = [
    ...ids.filter((id) => id !== "skills-cli").map((id) => PLATFORMS[id].label),
    ...(ids.includes("skills-cli") ? ["any agent that reads skills"] : []),
  ];
  const last: string | undefined = names.at(-1);

  return names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${last}`;
}

/** Each name's item, in the given order; throws naming the first one `items` lacks. */
function pick<T extends { name: string }>(
  kind: string,
  items: readonly T[],
  names: readonly string[],
): T[] {
  return names.map((name) => {
    const found: T | undefined = items.find((item) => item.name === name);
    if (found === undefined) {
      throw new Error(
        `the home page features the ${kind} "${name}", which does not exist`,
      );
    }

    return found;
  });
}

export function homeProps(
  plugins: readonly SitePlugin[],
  skills: readonly CatalogSkill[],
  featured: HomeFeatured = {
    plugins: FEATURED_PLUGINS,
    skills: FEATURED_SKILLS,
  },
): HomeProps {
  const inUse: PlatformId[] = platformsInUse(plugins);

  return {
    hero: {
      lede: `Plugins and skills for ${platformPhrase(inUse)}: code review, grounded investigation, Laravel and React conventions, PHP editing, permission review and prompt caching.`,
      platformTags: inUse.map((id) => PLATFORMS[id].tagLabel),
      pluginCount: plugins.length,
      skillCount: skills.length,
      platformCount: inUse.length,
    },
    pluginCount: plugins.length,
    plugins: pick("plugin", plugins, featured.plugins).map(pluginCardProps),
    skillCount: skills.length,
    skills: pick("skill", skills, featured.skills).map((skill) => ({
      name: skill.name,
      summary: skill.summary,
      href: skillPath(skill.name),
      plugin: skill.plugin,
    })),
  };
}

/** One card per platform with a page; `lines` holds each page's `card` copy. Throws for a platform without one. */
export function platformCards(
  lines: Readonly<Partial<Record<PlatformId, string>>>,
): PlatformCardProps[] {
  return platformsWithPages().map(({ id, label, pagePath, logo }) => {
    const line: string | undefined = lines[id];
    if (line === undefined || pagePath === undefined) {
      throw new Error(
        `the platform "${id}" has a page but no card line for the home page`,
      );
    }

    return {
      id,
      label,
      href: pagePath,
      line,
      ...(logo === undefined ? {} : { logo }),
    };
  });
}
