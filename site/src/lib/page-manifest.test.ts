import { z } from "astro/zod";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { FIXTURE_PLUGIN_COPY } from "../test/plugin-copy.ts";
import cacheManagerYaml from "./__fixtures__/opencode-cache-manager.toolkit-page.yaml?raw";
import reviewerYaml from "./__fixtures__/opencode-permission-reviewer.toolkit-page.yaml?raw";
import {
  copyTexts,
  inRepoPageSchema,
  manifestImages,
  normalizeSyncedManifest,
  type RawSyncedManifest,
  rawSyncedManifestSchema,
  syncedManifestSchema,
  syncedManifestV1Schema,
  syncedManifestV2Schema,
  YAML_OPTIONS,
} from "./page-manifest.ts";

const v1Schema = syncedManifestV1Schema(z.string(), z.string());

function load(source: string): unknown {
  return parse(source, YAML_OPTIONS);
}

function reviewerV1(): z.output<typeof v1Schema> {
  return v1Schema.parse(load(reviewerYaml));
}

/** The reviewer fixture as a version 2 manifest: its seo.title is over 47 characters, so it is shortened. */
function reviewerV2(platform: string | undefined): Record<string, unknown> {
  const m = reviewerV1();

  return {
    ...m,
    schemaVersion: 2,
    seo: { ...m.seo, title: "Permission reviewer for OpenCode" },
    install: {
      ...m.install,
      hosts: m.install.hosts.map((host) =>
        platform === undefined ? host : { platform, ...host },
      ),
    },
  };
}

function reviewer(): RawSyncedManifest {
  return rawSyncedManifestSchema.parse(load(reviewerYaml));
}

function configOf(lines: number, trailingNewline = false): string {
  const code = Array.from({ length: lines }, (_, i) => `// ${i}`).join("\n");
  return trailingNewline ? `${code}\n` : code;
}

describe("syncedManifestV1Schema", () => {
  it("accepts both drafts", () => {
    expect(() => v1Schema.parse(load(reviewerYaml))).not.toThrow();
    expect(() => v1Schema.parse(load(cacheManagerYaml))).not.toThrow();
  });

  it("rejects an unknown key", () => {
    const m = reviewerV1();
    expect(() =>
      v1Schema.parse({ ...m, seo: { ...m.seo, titel: "typo" } }),
    ).toThrow();
  });

  it("rejects a seo.title of 61 characters", () => {
    const m = reviewerV1();
    expect(() =>
      v1Schema.parse({
        ...m,
        seo: { ...m.seo, title: "x".repeat(61) },
      }),
    ).toThrow();
  });

  it("rejects 7 highlights", () => {
    const m = reviewerV1();
    const items = [...m.highlights.items, ...m.highlights.items].slice(0, 7);
    expect(items).toHaveLength(7);
    expect(() =>
      v1Schema.parse({ ...m, highlights: { ...m.highlights, items } }),
    ).toThrow();
  });

  it("rejects an http link", () => {
    const m = reviewerV1();
    expect(() =>
      v1Schema.parse({
        ...m,
        links: [{ label: "Docs", href: "http://example.com/docs" }],
      }),
    ).toThrow();
  });

  it("rejects two install hosts with the same label", () => {
    const m = reviewerV1();
    const [first, second] = m.install.hosts;
    if (first === undefined || second === undefined) {
      throw new Error("the reviewer fixture has two hosts");
    }
    const result = v1Schema.safeParse({
      ...m,
      install: {
        ...m.install,
        hosts: [first, { ...second, label: ` ${first.label} ` }],
      },
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["install", "hosts"]);
  });

  it("rejects schemaVersion 2", () => {
    expect(() =>
      v1Schema.parse({ ...reviewerV1(), schemaVersion: 2 }),
    ).toThrow();
  });

  it("rejects a config of 41 lines and accepts 40", () => {
    const m = reviewerV1();
    const withConfig = (code: string): unknown => ({
      ...m,
      requirements: {
        ...m.requirements,
        config: { path: "a.jsonc", language: "jsonc", code },
      },
    });
    expect(() => v1Schema.parse(withConfig(configOf(41)))).toThrow();
    expect(() => v1Schema.parse(withConfig(configOf(40, true)))).not.toThrow();
  });

  it("accepts a manifest without faq, links, figure, config or notes", () => {
    const { faq, links, ...rest } = reviewerV1();
    const { figure, ...howItWorks } = rest.howItWorks;
    const { config, ...requirements } = rest.requirements;
    const { note, ...install } = rest.install;
    const hosts = install.hosts.map(({ note: hostNote, ...host }) => host);
    expect(faq).toBeDefined();
    expect(links).toBeDefined();
    expect(figure).toBeDefined();
    expect(config).toBeDefined();
    expect(note).toBeDefined();
    expect(() =>
      v1Schema.parse({
        ...rest,
        howItWorks,
        requirements,
        install: { hosts },
      }),
    ).not.toThrow();
  });
});

describe("manifestImages", () => {
  it("lists the hero image and the figure", () => {
    expect(manifestImages(reviewer())).toEqual([
      { field: "image.src", path: "images/social-preview.png" },
      { field: "howItWorks.figure.src", path: "images/result-attribution.svg" },
    ]);
  });

  it("lists only the hero image when there is no figure", () => {
    const m = reviewer();
    const { figure: _figure, ...howItWorks } = m.howItWorks;
    expect(manifestImages({ ...m, howItWorks })).toEqual([
      { field: "image.src", path: "images/social-preview.png" },
    ]);
  });
});

describe("inRepoPageSchema", () => {
  const parseCopy = (copy: unknown): boolean =>
    inRepoPageSchema.safeParse(copy).success;

  it("accepts the fixture", () => {
    expect(parseCopy(FIXTURE_PLUGIN_COPY)).toBe(true);
  });

  it("rejects an unknown key", () => {
    expect(parseCopy({ ...FIXTURE_PLUGIN_COPY, extra: "x".repeat(30) })).toBe(
      false,
    );
  });

  it("accepts a summary and chips", () => {
    expect(
      parseCopy({
        ...FIXTURE_PLUGIN_COPY,
        summary: "x".repeat(30),
        chips: ["Skills", "Hooks"],
      }),
    ).toBe(true);
  });

  it("rejects fewer than three questions", () => {
    expect(
      parseCopy({
        ...FIXTURE_PLUGIN_COPY,
        faq: FIXTURE_PLUGIN_COPY.faq.slice(0, 2),
      }),
    ).toBe(false);
  });

  it("rejects a missing faq", () => {
    const { faq: _faq, ...rest } = FIXTURE_PLUGIN_COPY;

    expect(parseCopy(rest)).toBe(false);
  });

  it("rejects an seo description under 70 characters", () => {
    expect(
      parseCopy({
        ...FIXTURE_PLUGIN_COPY,
        seo: { ...FIXTURE_PLUGIN_COPY.seo, description: "x".repeat(69) },
      }),
    ).toBe(false);
  });

  it("accepts an seo title of 47 characters", () => {
    expect(
      parseCopy({
        ...FIXTURE_PLUGIN_COPY,
        seo: { ...FIXTURE_PLUGIN_COPY.seo, title: "x".repeat(47) },
      }),
    ).toBe(true);
  });

  it("rejects an seo title of 48 characters", () => {
    expect(
      parseCopy({
        ...FIXTURE_PLUGIN_COPY,
        seo: { ...FIXTURE_PLUGIN_COPY.seo, title: "x".repeat(48) },
      }),
    ).toBe(false);
  });

  it("rejects fewer than three highlights", () => {
    expect(
      parseCopy({
        ...FIXTURE_PLUGIN_COPY,
        highlights: {
          ...FIXTURE_PLUGIN_COPY.highlights,
          items: FIXTURE_PLUGIN_COPY.highlights.items.slice(0, 2),
        },
      }),
    ).toBe(false);
  });

  it("rejects an install block", () => {
    expect(parseCopy({ ...FIXTURE_PLUGIN_COPY, install: { hosts: [] } })).toBe(
      false,
    );
  });

  it("rejects an inside list", () => {
    const [item] = FIXTURE_PLUGIN_COPY.highlights.items;

    expect(parseCopy({ ...FIXTURE_PLUGIN_COPY, inside: [item] })).toBe(false);
  });

  it("rejects a copy without security", () => {
    const { security: _security, ...rest } = FIXTURE_PLUGIN_COPY;

    expect(parseCopy(rest)).toBe(false);
  });

  it("rejects security.verify", () => {
    expect(
      parseCopy({
        ...FIXTURE_PLUGIN_COPY,
        security: {
          onYourMachine: ["Runs one command."],
          verify: { commands: ["npm audit"] },
        },
      }),
    ).toBe(false);
  });

  it("accepts security.onYourMachine", () => {
    expect(
      parseCopy({
        ...FIXTURE_PLUGIN_COPY,
        security: { onYourMachine: ["Runs one command."] },
      }),
    ).toBe(true);
  });

  it("rejects schemaVersion 1", () => {
    expect(parseCopy({ ...FIXTURE_PLUGIN_COPY, schemaVersion: 1 })).toBe(false);
  });

  it("accepts a note keyed by a workflow", () => {
    expect(
      parseCopy({
        ...FIXTURE_PLUGIN_COPY,
        insideNotes: {
          "workflow:pr-review-stages": "Runs the three review stages.",
        },
      }),
    ).toBe(true);
  });

  it("rejects a note key with an unknown kind", () => {
    expect(
      parseCopy({
        ...FIXTURE_PLUGIN_COPY,
        insideNotes: { "workflows:x": "Runs the three review stages." },
      }),
    ).toBe(false);
  });

  it("accepts 12 notes and rejects 13", () => {
    const notes = (count: number): Record<string, string> =>
      Object.fromEntries(
        Array.from({ length: count }, (_, i) => [
          `skill:s${i}`,
          "Runs the three review stages.",
        ]),
      );

    expect(parseCopy({ ...FIXTURE_PLUGIN_COPY, insideNotes: notes(12) })).toBe(
      true,
    );
    expect(parseCopy({ ...FIXTURE_PLUGIN_COPY, insideNotes: notes(13) })).toBe(
      false,
    );
  });
});

describe("syncedManifestSchema", () => {
  const schema = syncedManifestSchema(z.string(), z.string());

  it("reads both version 1 fixtures and tags every host as OpenCode", () => {
    for (const source of [reviewerYaml, cacheManagerYaml]) {
      const out = schema.parse(load(source));

      expect(out.schemaVersion).toBe(2);
      expect(out.install.hosts.map((host) => host.platform)).toEqual(
        out.install.hosts.map(() => "opencode"),
      );
    }
  });

  it("keeps every field a version 1 manifest has", () => {
    const input = reviewerV1();
    const out = rawSyncedManifestSchema.parse(load(reviewerYaml));

    expect(input.install.note).toBeDefined();
    expect(input.install.hosts.some((host) => host.note !== undefined)).toBe(
      true,
    );
    expect(input.requirements.config).toBeDefined();
    expect(out.install.note).toEqual(input.install.note);
    expect(out.install.hosts.map(({ platform: _p, ...host }) => host)).toEqual(
      input.install.hosts,
    );
    expect(out.requirements.config).toEqual(input.requirements.config);
    expect(out.howItWorks.figure).toEqual(input.howItWorks.figure);
    expect(out.faq).toEqual(input.faq);
    expect(out.links).toEqual(input.links);
  });

  it("parses a version 2 manifest with an Orca host unchanged", () => {
    const input = reviewerV2("orca");
    const out = schema.parse(input);

    expect(out).toEqual(input);
  });

  it("rejects a version 2 host without a platform", () => {
    const result = schema.safeParse(reviewerV2(undefined));

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual([
      "install",
      "hosts",
      0,
      "platform",
    ]);
  });

  it("rejects two version 2 install hosts with the same label", () => {
    const base = reviewerV2("opencode");
    const install = base.install as { hosts: Record<string, unknown>[] };
    const [first, second] = install.hosts;
    const result = syncedManifestV2Schema(z.string(), z.string()).safeParse({
      ...base,
      install: {
        ...install,
        hosts: [first, { ...second, label: first?.label }],
      },
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        path: ["install", "hosts"],
        message: "each host needs its own label",
      }),
    );
  });

  it("names the version when a version 1 host has a platform", () => {
    const m = reviewerV1();
    const [first, ...rest] = m.install.hosts;
    const result = rawSyncedManifestSchema.safeParse({
      ...m,
      install: {
        ...m.install,
        hosts: [{ ...first, platform: "opencode" }, ...rest],
      },
    });

    expect(result.success).toBe(false);
    expect(
      result.error?.issues.some((issue) =>
        issue.message.includes("platform needs schemaVersion: 2"),
      ),
    ).toBe(true);
  });

  it("keeps the usual message for other unknown host keys in version 1", () => {
    const m = reviewerV1();
    const [first, ...rest] = m.install.hosts;
    const result = rawSyncedManifestSchema.safeParse({
      ...m,
      install: { ...m.install, hosts: [{ ...first, colour: "red" }, ...rest] },
    });

    expect(result.success).toBe(false);
    expect(
      result.error?.issues.some((issue) =>
        issue.message.includes("schemaVersion: 2"),
      ),
    ).toBe(false);
  });

  it("keeps the usual message for unknown host keys in version 2", () => {
    const base = reviewerV2("opencode");
    const install = base.install as { hosts: Record<string, unknown>[] };
    const [first, ...rest] = install.hosts;
    const result = syncedManifestV2Schema(z.string(), z.string()).safeParse({
      ...base,
      install: { ...install, hosts: [{ ...first, colour: "red" }, ...rest] },
    });

    expect(result.success).toBe(false);
    expect(
      result.error?.issues.some((issue) =>
        issue.message.includes("schemaVersion: 2"),
      ),
    ).toBe(false);
  });

  it("rejects an unknown platform", () => {
    expect(schema.safeParse(reviewerV2("emacs")).success).toBe(false);
  });

  it("rejects schemaVersion 3", () => {
    expect(
      schema.safeParse({ ...reviewerV2("opencode"), schemaVersion: 3 }).success,
    ).toBe(false);
  });

  it("accepts a version 2 seo.title of 47 characters and rejects 48", () => {
    const base = reviewerV2("opencode");
    const seo = base.seo as Record<string, unknown>;
    const withTitle = (length: number): unknown => ({
      ...base,
      seo: { ...seo, title: "x".repeat(length) },
    });

    expect(schema.safeParse(withTitle(47)).success).toBe(true);
    expect(schema.safeParse(withTitle(48)).success).toBe(false);
  });

  it("accepts a version 1 seo.title of 60 characters", () => {
    const m = reviewerV1();

    expect(
      schema.safeParse({ ...m, seo: { ...m.seo, title: "x".repeat(60) } })
        .success,
    ).toBe(true);
  });

  it("accepts inside and security on version 2", () => {
    const base = reviewerV2("opencode");
    const [item] = reviewerV1().highlights.items;

    expect(
      schema.safeParse({
        ...base,
        inside: [item],
        security: {
          scorecard: true,
          bestPractices: 12345,
          verify: { commands: ["npm audit signatures"], note: "Run it once." },
          onYourMachine: ["Reads one file."],
        },
      }).success,
    ).toBe(true);
  });

  it("rejects inside and security on version 1", () => {
    const m = reviewerV1();
    const [item] = m.highlights.items;

    expect(schema.safeParse({ ...m, inside: [item] }).success).toBe(false);
    expect(
      schema.safeParse({ ...m, security: { scorecard: true } }).success,
    ).toBe(false);
  });
});

describe("normalizeSyncedManifest", () => {
  it("returns a version 2 manifest as it is", () => {
    const m = rawSyncedManifestSchema.parse(reviewerV2("orca"));

    expect(normalizeSyncedManifest(m)).toBe(m);
  });

  it("only adds the platform and the version to a version 1 manifest", () => {
    const hostArb = fc.record(
      {
        label: fc.string({ minLength: 1, maxLength: 24 }),
        commands: fc.array(fc.string({ minLength: 1, maxLength: 200 }), {
          minLength: 1,
          maxLength: 3,
        }),
        note: fc.string({ minLength: 1, maxLength: 200 }),
      },
      { requiredKeys: ["label", "commands"] },
    );

    fc.assert(
      fc.property(
        fc.array(hostArb, { minLength: 1, maxLength: 3 }),
        (hosts) => {
          const input = {
            ...reviewerV1(),
            install: { note: "Install it once.", hosts },
          };
          const out = normalizeSyncedManifest<z.ZodString, z.ZodString>(input);
          const { schemaVersion: _version, install, ...rest } = out;
          const {
            schemaVersion: _inputVersion,
            install: inputInstall,
            ...inputRest
          } = input;

          expect(out.schemaVersion).toBe(2);
          expect(rest).toEqual(inputRest);
          expect(install.note).toEqual(inputInstall.note);
          expect(
            install.hosts.map(({ platform, ...host }) => {
              expect(platform).toBe("opencode");

              return host;
            }),
          ).toEqual(hosts);
        },
      ),
    );
  });
});

describe("copyTexts", () => {
  const texts = copyTexts(FIXTURE_PLUGIN_COPY);

  it("contains the page's prose", () => {
    expect(texts).toContain(FIXTURE_PLUGIN_COPY.title);
    expect(texts).toContain(FIXTURE_PLUGIN_COPY.tagline);
    expect(texts).toContain(FIXTURE_PLUGIN_COPY.howItWorks.steps[0]);
    expect(texts).toContain(FIXTURE_PLUGIN_COPY.faq[0]?.q);
    expect(texts).toContain(FIXTURE_PLUGIN_COPY.faq[0]?.a);
  });

  it("contains the highlight and link labels the page renders", () => {
    const [link] = FIXTURE_PLUGIN_COPY.links ?? [];

    expect(texts).toContain(FIXTURE_PLUGIN_COPY.highlights.items[0]?.label);
    expect(texts).toContain(link?.label);
  });

  it("does not contain a link's href", () => {
    const [link] = FIXTURE_PLUGIN_COPY.links ?? [];

    expect(link).toBeDefined();
    expect(texts).not.toContain(link?.href);
  });

  it("contains the summary, chips, notes and machine notes when present", () => {
    const out = copyTexts({
      ...FIXTURE_PLUGIN_COPY,
      summary: "A summary of the plugin page.",
      chips: ["Skills", "Hooks"],
      insideNotes: { "workflow:x": "Runs the three review stages." },
      security: { onYourMachine: ["Reads one file."] },
    });

    expect(out).toEqual(
      expect.arrayContaining([
        "A summary of the plugin page.",
        "Skills",
        "Hooks",
        "Runs the three review stages.",
        "Reads one file.",
      ]),
    );
  });
});
