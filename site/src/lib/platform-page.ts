import type { Loader, LoaderContext } from "astro/loaders";
import { z } from "astro/zod";
import { list, text } from "./manifest-fields.ts";
import { seoV2Schema } from "./page-manifest.ts";
import { isPlatformId, PLATFORM_IDS, PLATFORMS } from "./platforms.ts";

const BLOCK_KINDS = ["built-for", "also-on", "skills"] as const;

const sectionSchema = z
  .object({ heading: text(3, 80).optional(), body: text(20, 600) })
  .strict();

const blockSchema = z
  .object({
    kind: z.enum(BLOCK_KINDS),
    heading: text(3, 80),
    lede: text(10, 220).optional(),
  })
  .strict();

/** The copy of one platform's page; the plugin cards come from the plugin model. */
export const platformPageSchema = z
  .object({
    /** The `h1`. */
    title: text(3, 60),
    seo: seoV2Schema,
    chip: text(3, 40),
    tagline: text(20, 400),
    /** The home page's line for this platform. */
    card: text(20, 160),
    sections: list(sectionSchema, 0, 4).optional(),
    blocks: list(blockSchema, 1, 3).refine(
      (blocks) =>
        new Set(blocks.map((block) => block.kind)).size === blocks.length,
      "each block kind may appear once",
    ),
    outro: z
      .object({ text: text(10, 200), linkLabel: text(3, 40) })
      .strict()
      .optional(),
  })
  .strict();

export type PlatformPageCopy = z.infer<typeof platformPageSchema>;

/** Top-level paths other pages or the Worker own: a platform page cannot take one. */
export const RESERVED_PATHS = [
  "api",
  "plugins",
  "privacy",
  "security",
  "skills",
  "tools",
] as const;

function problemsOf(
  id: string,
  copies: Readonly<Record<string, PlatformPageCopy>>,
): string[] {
  const problems: string[] = [];
  if (RESERVED_PATHS.some((reserved) => reserved === id)) {
    problems.push(`platform page "${id}" is a reserved top-level path`);
  }
  if (!isPlatformId(id)) {
    return [...problems, `platform page "${id}" is not a platform id`];
  }
  const platform = PLATFORMS[id];
  if (platform.pagePath !== `/${id}`) {
    problems.push(
      `platform page "${id}": the registry pagePath is ${platform.pagePath ?? "missing"}, not /${id}`,
    );
  }
  const copy = copies[id];
  if (copy !== undefined) {
    if (!copy.title.includes(platform.label)) {
      problems.push(
        `platform page "${id}": the title must contain "${platform.label}"`,
      );
    }
    if (
      !platform.loadsSkills &&
      copy.blocks.some((block) => block.kind === "skills")
    ) {
      problems.push(
        `platform page "${id}": has a skills block, but ${platform.label} does not load skills`,
      );
    }
  }

  return problems;
}

/** Throws, naming each offending id, when the platform pages and the registry disagree. */
export function checkPlatformPages(
  ids: readonly string[],
  copies: Readonly<Record<string, PlatformPageCopy>>,
): void {
  const problems = ids.flatMap((id) => problemsOf(id, copies));
  for (const id of PLATFORM_IDS) {
    if (PLATFORMS[id].pagePath !== undefined && !ids.includes(id)) {
      problems.push(
        `platform page "${id}": the registry gives it ${PLATFORMS[id].pagePath} but no page exists`,
      );
    }
  }
  if (problems.length > 0) {
    throw new Error(problems.join("; "));
  }
}

/** Runs `inner`, then checks what it stored, so a bad platform file fails the build. */
export function checkedLoader(inner: Loader): Loader {
  return {
    name: "platform-pages",
    load: async (context: LoaderContext): Promise<void> => {
      await inner.load(context);
      const copies: Record<string, PlatformPageCopy> = {};
      for (const [id, entry] of context.store.entries()) {
        copies[id] = platformPageSchema.parse(entry.data);
      }
      checkPlatformPages(Object.keys(copies), copies);
    },
  };
}
