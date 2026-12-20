import { z } from "astro/zod";
import type { DocumentOptions, ParseOptions, SchemaOptions } from "yaml";
import {
  faqSchema,
  highlightSchema,
  linkSchema,
  list,
  text,
} from "./manifest-fields.ts";
import { PLATFORM_IDS } from "./platforms.ts";

/** Where a plugin repo keeps its manifest. */
export const MANIFEST_PATH = "docs/toolkit-page.yaml";

/**
 * The options Astro's own YAML parser passes to `parseDocument`
 * (`@astrojs/internal-helpers/dist/yaml.js`), so the sync and the build read a
 * file the same way.
 */
export const YAML_OPTIONS: ParseOptions & DocumentOptions & SchemaOptions = {
  customTags: ["timestamp"],
  merge: true,
  schema: "core",
};

/** A synced manifest comes from a plugin repo; an in-repo copy file sits beside the plugin it describes. */
export type ManifestSource = "synced" | "in-repo";

const MAX_CONFIG_LINES = 40;
const MAX_INSIDE_NOTES = 12;

/** Each label is a tab's value, so two hosts can't share one. */
const UNIQUE_LABELS = "each host needs its own label";

const hostV1Schema = z
  .object({
    label: text(1, 24),
    commands: list(text(1, 200), 1, 3),
    note: text(1, 200).optional(),
  })
  .strict();

const hostV2Schema = z
  .object({
    platform: z.enum(PLATFORM_IDS),
    label: text(1, 24),
    commands: list(text(1, 200), 1, 3),
    note: text(1, 200).optional(),
  })
  .strict();

function hasUniqueLabels(hosts: { label: string }[]): boolean {
  return new Set(hosts.map((host) => host.label)).size === hosts.length;
}

const configSchema = z
  .object({
    path: text(1, 120),
    language: z.enum(["json", "jsonc", "sh"]),
    code: z
      .string()
      .min(1)
      .refine(
        (code) => code.trimEnd().split("\n").length <= MAX_CONFIG_LINES,
        `at most ${MAX_CONFIG_LINES} lines`,
      ),
  })
  .strict();

const onYourMachineSchema = list(text(3, 200), 1, 6);

const syncedSecuritySchema = z
  .object({
    scorecard: z.boolean().optional(),
    bestPractices: z.number().int().positive().optional(),
    verify: z
      .object({
        commands: list(text(1, 200), 1, 3),
        note: text(1, 200).optional(),
      })
      .strict()
      .optional(),
    onYourMachine: onYourMachineSchema.optional(),
  })
  .strict();

const inRepoSecuritySchema = z
  .object({ onYourMachine: onYourMachineSchema })
  .strict();

const insideNotesSchema = z
  .record(
    z
      .string()
      .regex(/^(skill|workflow|hook|agent|command|rule):[A-Za-z0-9-]+$/),
    text(10, 260),
  )
  .refine(
    (notes) => Object.keys(notes).length <= MAX_INSIDE_NOTES,
    `at most ${MAX_INSIDE_NOTES} notes`,
  );

type Strict<T extends z.core.$ZodShape> = z.ZodObject<T, z.core.$strict>;

type SyncedBaseShape<H extends z.ZodType, F extends z.ZodType> = {
  title: z.ZodString;
  tagline: z.ZodString;
  summary: z.ZodString;
  chips: z.ZodArray<z.ZodString>;
  image: Strict<{ src: H; alt: z.ZodString }>;
  highlights: Strict<{
    heading: z.ZodString;
    items: z.ZodArray<typeof highlightSchema>;
  }>;
  howItWorks: Strict<{
    heading: z.ZodString;
    steps: z.ZodArray<z.ZodString>;
    figure: z.ZodOptional<
      Strict<{
        src: F;
        alt: z.ZodString;
        caption: z.ZodOptional<z.ZodString>;
      }>
    >;
  }>;
  requirements: Strict<{
    items: z.ZodArray<z.ZodString>;
    config: z.ZodOptional<typeof configSchema>;
  }>;
  faq: z.ZodOptional<z.ZodArray<typeof faqSchema>>;
  links: z.ZodOptional<z.ZodArray<typeof linkSchema>>;
};

type SyncedV1Schema<H extends z.ZodType, F extends z.ZodType> = Strict<
  {
    schemaVersion: z.ZodLiteral<1>;
    seo: Strict<{ title: z.ZodString; description: z.ZodString }>;
    install: Strict<{
      hosts: z.ZodArray<typeof hostV1Schema>;
      note: z.ZodOptional<z.ZodString>;
    }>;
  } & SyncedBaseShape<H, F>
>;

type SyncedV2Schema<H extends z.ZodType, F extends z.ZodType> = Strict<
  {
    schemaVersion: z.ZodLiteral<2>;
    seo: Strict<{ title: z.ZodString; description: z.ZodString }>;
    install: Strict<{
      hosts: z.ZodArray<typeof hostV2Schema>;
      note: z.ZodOptional<z.ZodString>;
    }>;
    inside: z.ZodOptional<z.ZodArray<typeof highlightSchema>>;
    security: z.ZodOptional<typeof syncedSecuritySchema>;
  } & SyncedBaseShape<H, F>
>;

type SyncedV1<H extends z.ZodType, F extends z.ZodType> = z.output<
  SyncedV1Schema<H, F>
>;
type SyncedV2<H extends z.ZodType, F extends z.ZodType> = z.output<
  SyncedV2Schema<H, F>
>;

/** The fields every synced manifest has, whatever its version. */
function syncedBaseShape<H extends z.ZodType, F extends z.ZodType>(
  heroImage: H,
  figureImage: F,
): SyncedBaseShape<H, F> {
  return {
    title: text(3, 60),
    tagline: text(20, 220),
    summary: text(20, 200),
    chips: list(text(1, 24), 1, 4),
    image: z.object({ src: heroImage, alt: text(10, 250) }).strict(),
    highlights: z
      .object({ heading: text(3, 80), items: list(highlightSchema, 3, 6) })
      .strict(),
    howItWorks: z
      .object({
        heading: text(3, 80),
        steps: list(text(10, 260), 2, 6),
        figure: z
          .object({
            src: figureImage,
            alt: text(10, 250),
            caption: text(1, 140).optional(),
          })
          .strict()
          .optional(),
      })
      .strict(),
    requirements: z
      .object({
        items: list(text(3, 200), 1, 8),
        config: configSchema.optional(),
      })
      .strict(),
    faq: list(faqSchema, 0, 8).optional(),
    links: list(linkSchema, 0, 8).optional(),
  };
}

/**
 * Version 1 of the manifest a plugin repo publishes. The image fields take a
 * schema so the sync reads them as paths and the build reads them as Astro
 * images.
 */
export function syncedManifestV1Schema<
  H extends z.ZodType,
  F extends z.ZodType,
>(heroImage: H, figureImage: F): SyncedV1Schema<H, F> {
  return z
    .object({
      schemaVersion: z.literal(1),
      seo: z
        .object({ title: text(10, 60), description: text(70, 160) })
        .strict(),
      install: z
        .object({
          hosts: list(hostV1Schema, 1, 3).refine(
            hasUniqueLabels,
            UNIQUE_LABELS,
          ),
          note: text(1, 200).optional(),
        })
        .strict(),
      ...syncedBaseShape(heroImage, figureImage),
    })
    .strict();
}

/** Version 2: every install host names its platform, and the manifest can describe what the plugin ships and how it is secured. */
export function syncedManifestV2Schema<
  H extends z.ZodType,
  F extends z.ZodType,
>(heroImage: H, figureImage: F): SyncedV2Schema<H, F> {
  return z
    .object({
      schemaVersion: z.literal(2),
      // The site appends " · AI Toolkit" (13 characters), and search results cut a title at roughly 60.
      seo: z
        .object({ title: text(10, 47), description: text(70, 160) })
        .strict(),
      install: z
        .object({
          hosts: list(hostV2Schema, 1, 3).refine(
            hasUniqueLabels,
            UNIQUE_LABELS,
          ),
          note: text(1, 200).optional(),
        })
        .strict(),
      inside: list(highlightSchema, 1, 12).optional(),
      security: syncedSecuritySchema.optional(),
      ...syncedBaseShape(heroImage, figureImage),
    })
    .strict();
}

/** Reads a version 1 manifest as version 2: its hosts were all OpenCode's. */
export function normalizeSyncedManifest<
  H extends z.ZodType,
  F extends z.ZodType,
>(m: SyncedV1<H, F> | SyncedV2<H, F>): SyncedV2<H, F> {
  if (m.schemaVersion === 2) {
    return m;
  }

  return {
    ...m,
    schemaVersion: 2,
    install: {
      ...m.install,
      hosts: m.install.hosts.map((host) => ({
        platform: "opencode" as const,
        ...host,
      })),
    },
  };
}

/** Either version of a synced manifest, read as version 2. */
export function syncedManifestSchema<H extends z.ZodType, F extends z.ZodType>(
  heroImage: H,
  figureImage: F,
): z.ZodPipe<
  z.ZodDiscriminatedUnion<[SyncedV1Schema<H, F>, SyncedV2Schema<H, F>]>,
  z.ZodTransform<SyncedV2<H, F>, SyncedV1<H, F> | SyncedV2<H, F>>
> {
  return z
    .discriminatedUnion("schemaVersion", [
      syncedManifestV1Schema(heroImage, figureImage),
      syncedManifestV2Schema(heroImage, figureImage),
    ])
    .transform((m) => normalizeSyncedManifest<H, F>(m));
}

export const rawSyncedManifestSchema = syncedManifestSchema(
  z.string(),
  z.string(),
);

export type RawSyncedManifest = z.infer<typeof rawSyncedManifestSchema>;

/** The image paths a manifest names, with the field each came from. */
export function manifestImages(
  m: RawSyncedManifest,
): { field: "image.src" | "howItWorks.figure.src"; path: string }[] {
  const images: {
    field: "image.src" | "howItWorks.figure.src";
    path: string;
  }[] = [{ field: "image.src", path: m.image.src }];
  if (m.howItWorks.figure !== undefined) {
    images.push({
      field: "howItWorks.figure.src",
      path: m.howItWorks.figure.src,
    });
  }
  return images;
}

/**
 * The prose of a plugin's page, kept in `src/content/plugins/<name>.yaml`. It
 * has no `image`, `install` or `inside`: the site builds those from the
 * plugin's own files.
 */
export const inRepoPageSchema = z
  .object({
    schemaVersion: z.literal(2),
    title: text(3, 60),
    // The site appends " · AI Toolkit" (13 characters), and search results cut a title at roughly 60.
    seo: z.object({ title: text(10, 47), description: text(70, 160) }).strict(),
    tagline: text(20, 220),
    summary: text(20, 200).optional(),
    chips: list(text(1, 24), 1, 4).optional(),
    highlights: z
      .object({ heading: text(3, 80), items: list(highlightSchema, 3, 6) })
      .strict(),
    howItWorks: z
      .object({ heading: text(3, 80), steps: list(text(10, 260), 2, 6) })
      .strict(),
    requirements: z.object({ items: list(text(3, 200), 1, 8) }).strict(),
    insideNotes: insideNotesSchema.optional(),
    security: inRepoSecuritySchema.optional(),
    faq: list(faqSchema, 3, 8),
    links: list(linkSchema, 0, 8).optional(),
  })
  .strict();

export type InRepoPageCopy = z.infer<typeof inRepoPageSchema>;

/** Every prose string on the page, for checks that read the copy as text. */
export function copyTexts(copy: InRepoPageCopy): string[] {
  return [
    copy.title,
    copy.seo.title,
    copy.seo.description,
    copy.tagline,
    ...(copy.summary === undefined ? [] : [copy.summary]),
    ...(copy.chips ?? []),
    copy.highlights.heading,
    ...copy.highlights.items.flatMap((item) => [
      item.title,
      item.label,
      item.body,
    ]),
    copy.howItWorks.heading,
    ...copy.howItWorks.steps,
    ...copy.requirements.items,
    ...Object.values(copy.insideNotes ?? {}),
    ...(copy.security?.onYourMachine ?? []),
    ...copy.faq.flatMap((item) => [item.q, item.a]),
    ...(copy.links ?? []).map((link) => link.label),
  ];
}
