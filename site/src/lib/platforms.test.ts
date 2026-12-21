import { describe, expect, it } from "vitest";
import {
  isPlatformId,
  PLATFORM_IDS,
  PLATFORMS,
  platformsWithPages,
} from "./platforms.ts";

describe("PLATFORMS", () => {
  it("has an entry for every id, keyed by its own id", () => {
    for (const id of PLATFORM_IDS) {
      expect(PLATFORMS[id].id).toBe(id);
    }
  });

  it("gives each platform with a page its logo, and the skills CLI none", () => {
    expect(PLATFORMS["claude-code"].logo).toBe("/platforms/claude-code.svg");
    expect(PLATFORMS.opencode.logo).toBe("/platforms/opencode.svg");
    expect(PLATFORMS.orca.logo).toBe("/platforms/orca.svg");
    expect(
      PLATFORM_IDS.filter((id) => PLATFORMS[id].logo !== undefined),
    ).toEqual(["claude-code", "opencode", "orca"]);
  });

  it("names the skills CLI as other agents in its tag", () => {
    expect(PLATFORMS["skills-cli"].tagLabel).toBe("Other agents (skills CLI)");
  });
});

describe("isPlatformId", () => {
  it("accepts every platform id", () => {
    for (const id of PLATFORM_IDS) {
      expect(isPlatformId(id)).toBe(true);
    }
  });

  it.each(["OpenCode", "", undefined, 1])("rejects %j", (value) => {
    expect(isPlatformId(value)).toBe(false);
  });
});

describe("platformsWithPages", () => {
  it("gives the platforms that have a page, in registry order", () => {
    expect(platformsWithPages().map((platform) => platform.id)).toEqual([
      "claude-code",
      "opencode",
      "orca",
    ]);
  });

  it("keeps only those among the given ids", () => {
    expect(platformsWithPages(["claude-code", "opencode"])).toEqual([
      PLATFORMS["claude-code"],
      PLATFORMS.opencode,
    ]);
    expect(platformsWithPages(["skills-cli"])).toEqual([]);
  });

  it("collapses duplicate ids", () => {
    expect(platformsWithPages(["opencode", "opencode"])).toHaveLength(1);
  });
});

describe("loadsSkills", () => {
  it("is true for every platform but Orca", () => {
    expect(PLATFORM_IDS.filter((id) => !PLATFORMS[id].loadsSkills)).toEqual([
      "orca",
    ]);
  });
});
