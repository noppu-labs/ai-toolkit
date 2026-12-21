import { defineCollection, type SchemaContext } from "astro:content";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { glob, type LoaderContext } from "astro/loaders";
import { z } from "astro/zod";
import { buildCatalog } from "../scripts/build-catalog.ts";
import { splitFrontmatter } from "../scripts/frontmatter.ts";
import { CATALOG_ID, catalogSchema } from "./lib/catalog-schema.ts";
import { inRepoPageSchema, syncedManifestSchema } from "./lib/page-manifest.ts";
import {
  checkPlatformPages,
  type PlatformPageCopy,
  platformPageSchema,
} from "./lib/platform-page.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** One entry holding the whole catalog, so every consumer keeps taking `Catalog`. */
const catalog = defineCollection({
  loader: () => [{ id: CATALOG_ID, ...buildCatalog(repoRoot) }],
  schema: catalogSchema,
});

/** Each plugin's synced `toolkit-page.yaml`, keyed by the folder name (`opencode-cache-manager`). */
const opencode = defineCollection({
  loader: glob({
    pattern: "*/docs/toolkit-page.yaml",
    base: "./src/content/opencode",
    generateId: ({ entry }: { entry: string }): string =>
      entry.slice(0, entry.indexOf("/")),
  }),
  // No size refine here: for glob() collections `image()` is still a string
  // transform when the schema runs. The sync and `loadOpenCodePlugins` check it.
  schema: ({ image }: SchemaContext) => syncedManifestSchema(image(), image()),
});

/**
 * Kept out of the catalog so the home page's island props do not carry the bodies.
 *
 * Not a `glob()` loader: that parses the header as strict YAML, and some SKILL.md values hold a
 * colon. The file's URL goes to `renderMarkdown` so the skill-body plugin knows which skill it is
 * rendering.
 */
const skills = defineCollection({
  loader: {
    name: "skill-markdown",
    load: async ({
      store,
      parseData,
      renderMarkdown,
      generateDigest,
    }: LoaderContext): Promise<void> => {
      store.clear();

      const skillEntries = buildCatalog(repoRoot).plugins.flatMap(
        (plugin) => plugin.skills,
      );

      await Promise.all(
        skillEntries.map(async ({ name: id, path: file }): Promise<void> => {
          const path: string = resolve(repoRoot, file);
          const contents: string = readFileSync(path, "utf8");
          const { fields: data, body: rawBody } = splitFrontmatter(
            contents,
            path,
          );
          const body: string = rawBody.trim();

          store.set({
            id,
            data: await parseData({ id, data, filePath: path }),
            body,
            filePath: file,
            digest: generateDigest(contents),
            rendered: await renderMarkdown(body, {
              fileURL: pathToFileURL(path),
            }),
          });
        }),
      );
    },
  },
  schema: z.looseObject({ name: z.string().min(1) }),
});

/** Each toolkit plugin's page copy, keyed by the plugin's name (`review`). */
const plugins = defineCollection({
  loader: glob({ pattern: "*.yaml", base: "./src/content/plugins" }),
  schema: inRepoPageSchema,
});

/**
 * Each platform's page copy, keyed by the platform id (`opencode`). The loader checks the ids and
 * copies against the platform registry once the files are read, so a bad file fails the build.
 */
const platformsGlob = glob({
  pattern: "*.yaml",
  base: "./src/content/platforms",
});
const platforms = defineCollection({
  loader: {
    name: "platform-pages",
    load: async (context: LoaderContext): Promise<void> => {
      await platformsGlob.load(context);
      const copies: Record<string, PlatformPageCopy> = {};
      for (const [id, entry] of context.store.entries()) {
        copies[id] = platformPageSchema.parse(entry.data);
      }
      checkPlatformPages(Object.keys(copies), copies);
    },
  },
  schema: platformPageSchema,
});

export const collections: {
  catalog: typeof catalog;
  opencode: typeof opencode;
  platforms: typeof platforms;
  plugins: typeof plugins;
  skills: typeof skills;
} = { catalog, opencode, platforms, plugins, skills };
