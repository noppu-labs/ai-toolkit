import { describe, expect, it } from "vitest";
import { isPlatformId, PLATFORM_IDS, PLATFORMS } from "./platforms.ts";

describe("PLATFORMS", () => {
  it("has an entry for every id, keyed by its own id", () => {
    for (const id of PLATFORM_IDS) {
      expect(PLATFORMS[id].id).toBe(id);
    }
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
