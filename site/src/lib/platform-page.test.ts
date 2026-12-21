import type { Loader, LoaderContext } from "astro/loaders";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import claudeCodeYaml from "../content/platforms/claude-code.yaml?raw";
import opencodeYaml from "../content/platforms/opencode.yaml?raw";
import orcaYaml from "../content/platforms/orca.yaml?raw";
import {
  checkedLoader,
  checkPlatformPages,
  type PlatformPageCopy,
  platformPageSchema,
  RESERVED_PATHS,
} from "./platform-page.ts";
import { PLATFORM_IDS, PLATFORMS } from "./platforms.ts";

const CLAUDE_CODE: PlatformPageCopy = platformPageSchema.parse(
  parse(claudeCodeYaml),
);
const ORCA: PlatformPageCopy = platformPageSchema.parse(parse(orcaYaml));
const OPENCODE: PlatformPageCopy = platformPageSchema.parse(
  parse(opencodeYaml),
);

describe("platformPageSchema", () => {
  it("accepts the Claude Code, OpenCode and Orca pages", () => {
    expect(CLAUDE_CODE.title).toBe("Plugins for Claude Code.");
    expect(OPENCODE.title).toBe("Plugins for OpenCode.");
    expect(ORCA.title).toBe("Plugins for Orca.");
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
  it("accepts the Claude Code, OpenCode and Orca pages", () => {
    expect(() =>
      checkPlatformPages(["claude-code", "opencode", "orca"], {
        "claude-code": CLAUDE_CODE,
        opencode: OPENCODE,
        orca: ORCA,
      }),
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
    expect(() => checkPlatformPages(["skills-cli"], {})).toThrow(
      /"skills-cli".*pagePath/,
    );
  });

  it("reports a reserved id that is not a platform once, with only the reserved message", () => {
    let message = "";
    try {
      checkPlatformPages(["api"], {});
    } catch (error) {
      message = error instanceof Error ? error.message : "";
    }

    expect(message.match(/platform page "api"/g)).toHaveLength(1);
    expect(message).toMatch(/"api" is a reserved top-level path/);
    expect(message).not.toMatch(/not a platform id/);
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

  const VALID = {
    "claude-code": CLAUDE_CODE,
    opencode: OPENCODE,
    orca: ORCA,
  };

  it("resolves for a valid store", async () => {
    const loader = checkedLoader(innerLoader(async () => {}));

    await expect(loader.load(contextWith(VALID))).resolves.toBeUndefined();
  });

  it("rejects with the Zod error for an entry that fails the schema", async () => {
    const loader = checkedLoader(innerLoader(async () => {}));

    await expect(
      loader.load(contextWith({ ...VALID, orca: { ...ORCA, extra: "x" } })),
    ).rejects.toThrow(/extra/);
  });

  it("rejects naming a reserved id", async () => {
    const loader = checkedLoader(innerLoader(async () => {}));

    await expect(
      loader.load(contextWith({ ...VALID, plugins: OPENCODE })),
    ).rejects.toThrow(/"plugins"/);
  });

  it("awaits the inner loader before checking", async () => {
    const entries: Record<string, unknown> = {};
    const loader = checkedLoader(
      innerLoader(async () => {
        await Promise.resolve();
        await Promise.resolve();
        Object.assign(entries, VALID);
      }),
    );

    await expect(loader.load(contextWith(entries))).resolves.toBeUndefined();
  });
});
