import type { PluginEntry, SkillEntry } from "../catalog-types.ts";
import type { InRepoPageCopy } from "../lib/page-manifest.ts";
import type { PluginPage } from "../lib/plugin-pages.ts";
import { resolveSitePlugins, type SitePlugin } from "../lib/site-plugins.ts";
import { EMPTY_INSIDE, FIXTURE_REVIEW_PLUGIN } from "./fixture-catalog.ts";
import { CACHE_MANAGER_PLUGIN, REVIEWER_PLUGIN } from "./opencode-plugins.ts";
import { FIXTURE_PLUGIN_COPY } from "./plugin-copy.ts";

function makeSkills(plugin: string, names: string[]): SkillEntry[] {
  return names.map((name) => ({
    name,
    description: `The ${name} skill.`,
    path: `${plugin}/skills/${name}/SKILL.md`,
    sourceUrl: `https://github.com/noppu-labs/ai-toolkit/blob/main/${plugin}/skills/${name}/SKILL.md`,
  }));
}

function makePage(
  plugin: PluginEntry,
  title: string,
): PluginPage<InRepoPageCopy> {
  return { plugin, copy: { ...FIXTURE_PLUGIN_COPY, title } };
}

const REVIEW: PluginEntry = {
  ...FIXTURE_REVIEW_PLUGIN,
  skills: makeSkills("review", ["pr-review", "comment-audit"]),
  inside: {
    ...EMPTY_INSIDE,
    workflows: [
      {
        name: "pr-review-stages",
        description: "Review a pull request in stages.",
        path: "review/workflows/pr-review-stages.js",
      },
    ],
    hooks: [{ event: "PreToolUse", matchers: ["Bash"] }],
  },
};

const INVESTIGATE: PluginEntry = {
  name: "investigate",
  description: "Investigate code with two redundant passes",
  version: "0.2.0",
  inside: EMPTY_INSIDE,
  opencodePackage: "@noppu-labs/opencode-investigate",
  skills: makeSkills("investigate", ["brief", "deep"]),
};

const LARAVEL: PluginEntry = {
  name: "laravel",
  description: "Laravel backend skills",
  version: "0.1.3",
  inside: EMPTY_INSIDE,
  skills: makeSkills("laravel", ["laravel-dtos", "laravel-enums"]),
};

const INERTIA_REACT: PluginEntry = {
  name: "inertia-react",
  description: "Inertia + React frontend skills",
  version: "0.1.2",
  inside: EMPTY_INSIDE,
  skills: makeSkills("inertia-react", ["shadcn", "react-hooks"]),
};

export const FIXTURE_IN_REPO_PAGES: PluginPage<InRepoPageCopy>[] = [
  makePage(REVIEW, "Review pull requests in stages"),
  makePage(INVESTIGATE, "Investigate code twice"),
  makePage(LARAVEL, "Laravel conventions for Claude"),
  makePage(INERTIA_REACT, "Inertia and React conventions"),
];

export const FIXTURE_SITE_PLUGINS: SitePlugin[] = resolveSitePlugins(
  FIXTURE_IN_REPO_PAGES,
  [REVIEWER_PLUGIN, CACHE_MANAGER_PLUGIN],
);
