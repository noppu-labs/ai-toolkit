import { type CatalogSkill, catalogSkills } from "./catalog.ts";
import { makeEyebrow } from "./eyebrows.ts";
import type { PlatformPageCopy } from "./platform-page.ts";
import type { PlatformId } from "./platforms.ts";
import type { SitePlugin } from "./site-plugins.ts";

/** Plugins that exist only for the platform. */
export function builtFor(
  plugins: readonly SitePlugin[],
  id: PlatformId,
): SitePlugin[] {
  return plugins.filter(
    (plugin) => plugin.platforms.length === 1 && plugin.platforms[0] === id,
  );
}

/** Plugins that install on the platform and on at least one other. */
export function alsoOn(
  plugins: readonly SitePlugin[],
  id: PlatformId,
): SitePlugin[] {
  return plugins.filter(
    (plugin) => plugin.platforms.includes(id) && plugin.platforms.length > 1,
  );
}

/** Skills of the in-repo plugins that have a host for the platform, in catalog order. */
export function skillsOn(
  plugins: readonly SitePlugin[],
  id: PlatformId,
): CatalogSkill[] {
  return catalogSkills(
    plugins.flatMap((plugin) =>
      plugin.source === "in-repo" && plugin.platforms.includes(id)
        ? [plugin.entry]
        : [],
    ),
  );
}

/** The first command of the plugin's first host for the platform. */
export function platformCommand(plugin: SitePlugin, id: PlatformId): string {
  const command = plugin.hosts.find((host) => host.platform === id)
    ?.commands[0];
  if (command === undefined) {
    throw new Error(`${plugin.name} has no ${id} install command`);
  }

  return command;
}

/** The title split around the platform label, which the hero highlights. */
export function titleParts(
  title: string,
  label: string,
): { before: string; after: string } {
  const index = title.indexOf(label);
  if (index === -1) {
    throw new Error(`the title "${title}" does not contain "${label}"`);
  }

  return {
    before: title.slice(0, index),
    after: title.slice(index + label.length),
  };
}

type BlockKind = PlatformPageCopy["blocks"][number]["kind"];

export interface VisibleBlock {
  kind: BlockKind;
  heading: string;
  lede?: string | undefined;
  /** `0N / ...`, counting only the blocks that show. */
  eyebrow: string;
}

function eyebrowName(kind: BlockKind, label: string): string {
  switch (kind) {
    case "built-for":
      return `Built for ${label}`;
    case "also-on":
      return `Also on ${label}`;
    case "skills":
      return "Skills you can load";
  }
}

/** The blocks that have entries, in the page's order, each with its numbered eyebrow. */
export function visibleBlocks(
  blocks: PlatformPageCopy["blocks"],
  label: string,
  counts: Readonly<Record<BlockKind, number>>,
): VisibleBlock[] {
  return blocks
    .filter((block) => counts[block.kind] > 0)
    .map((block, index) => ({
      ...block,
      eyebrow: makeEyebrow(index + 1, eyebrowName(block.kind, label)),
    }));
}
