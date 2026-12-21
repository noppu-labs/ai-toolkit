import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import opencodeYaml from "../content/platforms/opencode.yaml?raw";
import {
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
    ).toThrow(/"orca".*does not load skills/);
  });
});

describe("RESERVED_PATHS", () => {
  it("overlaps no platform id", () => {
    for (const id of PLATFORM_IDS) {
      expect(RESERVED_PATHS.map(String)).not.toContain(id);
    }
  });
});
