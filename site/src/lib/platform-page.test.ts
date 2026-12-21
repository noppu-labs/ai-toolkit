import type { Loader, LoaderContext } from "astro/loaders";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import opencodeYaml from "../content/platforms/opencode.yaml?raw";
import {
  checkedLoader,
  checkPlatformPages,
  type PlatformPageCopy,
  platformPageSchema,
  RESERVED_PATHS,
} from "./platform-page.ts";
import { PLATFORM_IDS, PLATFORMS } from "./platforms.ts";

const OPENCODE: PlatformPageCopy = platformPageSchema.parse(
  parse(opencodeYaml),
);

describe("platformPageSchema", () => {
  it("accepts the OpenCode page", () => {
    expect(OPENCODE.title).toBe("Plugins for OpenCode.");
  });

  it("rejects a duplicate block kind", () => {
    const [first] = OPENCODE.blocks;
    const result = platformPageSchema.safeParse({
      ...OPENCODE,
      blocks: [first, first],
    });

    expect(result.success).toBe(false);
  });

  it("rejects an unknown key", () => {
    expect(
      platformPageSchema.safeParse({ ...OPENCODE, extra: "x" }).success,
    ).toBe(false);
  });
});

describe("checkPlatformPages", () => {
  it("accepts the OpenCode page", () => {
    expect(() =>
      checkPlatformPages(["opencode"], { opencode: OPENCODE }),
    ).not.toThrow();
  });

  it("names a reserved path", () => {
    expect(() => checkPlatformPages(["plugins"], {})).toThrow(/"plugins"/);
  });

  it("names an id that is not a platform", () => {
    expect(() => checkPlatformPages(["nope"], {})).toThrow(/"nope"/);
  });

  it("names a platform with a pagePath and no page", () => {
    expect(() => checkPlatformPages([], {})).toThrow(/"opencode".*no page/);
  });

  it("names a platform whose registry has no pagePath", () => {
    expect(() => checkPlatformPages(["orca"], {})).toThrow(/"orca".*pagePath/);
  });

  it("rejects a title without the platform label", () => {
    const copy = { ...OPENCODE, title: "Plugins for agents." };

    expect(() => checkPlatformPages(["opencode"], { opencode: copy })).toThrow(
      /"opencode".*OpenCode/,
    );
  });

  it("rejects a skills block on a platform that loads no skills", () => {
    const orca = PLATFORMS.orca;
    expect(orca.loadsSkills).toBe(false);
    // Orca has no pagePath, so this also reports that; the skills problem is named too.
    const copy = { ...OPENCODE, title: "Plugins for Orca." };

    expect(() =>
      checkPlatformPages(["orca", "opencode"], {
        orca: copy,
        opencode: OPENCODE,
      }),
    ).toThrow(/"orca": has a skills block, but Orca does not load skills/);
  });
});

describe("RESERVED_PATHS", () => {
  it("overlaps no platform id", () => {
    for (const id of PLATFORM_IDS) {
      expect(RESERVED_PATHS.map(String)).not.toContain(id);
    }
  });
});

describe("checkedLoader", () => {
  function contextWith(entries: Record<string, unknown>): LoaderContext {
    return {
      store: {
        entries: () =>
          Object.entries(entries).map(([id, data]) => [id, { data }]),
      },
    } as unknown as LoaderContext;
  }

  function innerLoader(onLoad: () => Promise<void>): Loader {
    return { name: "inner", load: onLoad };
  }

  it("resolves for a valid store", async () => {
    const loader = checkedLoader(innerLoader(async () => {}));

    await expect(
      loader.load(contextWith({ opencode: OPENCODE })),
    ).resolves.toBeUndefined();
  });

  it("rejects naming a reserved id", async () => {
    const loader = checkedLoader(innerLoader(async () => {}));

    await expect(
      loader.load(contextWith({ opencode: OPENCODE, plugins: OPENCODE })),
    ).rejects.toThrow(/"plugins"/);
  });

  it("awaits the inner loader before checking", async () => {
    const entries: Record<string, unknown> = {};
    const loader = checkedLoader(
      innerLoader(async () => {
        await Promise.resolve();
        await Promise.resolve();
        entries.opencode = OPENCODE;
      }),
    );

    await expect(loader.load(contextWith(entries))).resolves.toBeUndefined();
  });
});
