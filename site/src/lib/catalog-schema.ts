import { z } from "astro/zod";
import type { PluginInside } from "@/catalog-types";

/** The id of the collection's one entry, which holds the whole catalog. */
export const CATALOG_ID = "ai-toolkit";

const skillSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  path: z.string().min(1),
  sourceUrl: z.string().min(1),
});

const insideSchema = z.object({
  workflows: z.array(
    z.object({
      name: z.string().min(1),
      description: z.string().min(1),
      path: z.string().min(1),
    }),
  ),
  hooks: z.array(
    z.object({ event: z.string().min(1), matchers: z.array(z.string()) }),
  ),
  agents: z.array(
    z.object({
      name: z.string().min(1),
      summary: z.string().min(1),
      path: z.string().min(1),
    }),
  ),
  commands: z.array(
    z.object({
      name: z.string().min(1),
      description: z.string().min(1),
      path: z.string().min(1),
    }),
  ),
  rules: z.array(
    z.object({ name: z.string().min(1), path: z.string().min(1) }),
  ),
}) satisfies z.ZodType<PluginInside>;

const pluginSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  version: z.string().min(1),
  skills: z.array(skillSchema),
  inside: insideSchema,
  opencodePackage: z.string().exactOptional(),
});

/**
 * The shape of `Catalog` (`catalog-types.ts`). Kept apart from
 * `content.config.ts` because that file imports `astro:content`, which tests
 * cannot load.
 */
export const catalogSchema = z.object({
  marketplaceName: z.string().min(1),
  marketplaceDescription: z.string().min(1),
  plugins: z.array(pluginSchema),
});
