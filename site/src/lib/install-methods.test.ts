import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  asInstallMethod,
  isInstallMethod,
  MARKETPLACE_ADD_COMMAND,
  pluginInstallHosts,
} from "./install-methods.ts";
import { PLATFORM_IDS, PLATFORMS } from "./platforms.ts";

describe("pluginInstallHosts", () => {
  it("gives Claude Code, the skills CLI and OpenCode for a plugin with a package", () => {
    expect(
      pluginInstallHosts({
        name: "review",
        opencodePackage: "@noppu-labs/opencode-review",
      }),
    ).toEqual([
      {
        platform: "claude-code",
        label: "Claude Code",
        commands: [
          "/plugin marketplace add noppu-labs/ai-toolkit",
          "/plugin install review@ai-toolkit",
        ],
      },
      {
        platform: "skills-cli",
        label: "skills CLI",
        commands: ["npx skills add noppu-labs/ai-toolkit/review"],
      },
      {
        platform: "opencode",
        label: "OpenCode",
        commands: ["opencode plugin add @noppu-labs/opencode-review"],
      },
    ]);
  });

  it("labels every host with its platform's label", () => {
    const hosts = pluginInstallHosts({
      name: "review",
      opencodePackage: "@noppu-labs/opencode-review",
    });
    expect(hosts).toHaveLength(3);
    for (const host of hosts) {
      expect(host.label).toBe(PLATFORMS[host.platform].label);
    }
  });

  it("leaves OpenCode out for a plugin without a package", () => {
    expect(
      pluginInstallHosts({ name: "laravel" }).map((host) => host.label),
    ).toEqual(["Claude Code", "skills CLI"]);
  });

  it("tags each host with its platform", () => {
    expect(
      pluginInstallHosts({ name: "laravel" }).map((host) => host.platform),
    ).toEqual(["claude-code", "skills-cli"]);
    expect(
      pluginInstallHosts({
        name: "review",
        opencodePackage: "@noppu-labs/opencode-review",
      }).map((host) => host.platform),
    ).toEqual(["claude-code", "skills-cli", "opencode"]);
  });

  it("adds OpenCode only with a package, and names the plugin in every install command", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1 }),
        fc.option(fc.string({ minLength: 1 }), { nil: undefined }),
        (name, pkg) => {
          const hosts = pluginInstallHosts({
            name,
            ...(pkg === undefined ? {} : { opencodePackage: pkg }),
          });
          const opencode = hosts.filter((host) => host.label === "OpenCode");
          const opencodeCommands = opencode.flatMap((host) => host.commands);
          const installs = hosts
            .filter((host) => host.label !== "OpenCode")
            .flatMap((host) => host.commands)
            .filter((command) => command !== MARKETPLACE_ADD_COMMAND);

          expect(opencode).toHaveLength(pkg === undefined ? 0 : 1);
          expect(
            opencodeCommands.every(
              (command) => pkg !== undefined && command.endsWith(pkg),
            ),
          ).toBe(true);
          expect(installs).toHaveLength(2);
          expect(installs.filter((command) => !command.includes(name))).toEqual(
            [],
          );
        },
      ),
    );
  });
});

describe("asInstallMethod", () => {
  it("keeps the skills CLI and turns every other platform into Claude Code", () => {
    expect(asInstallMethod("skills-cli")).toBe("skills-cli");
    expect(asInstallMethod("claude-code")).toBe("claude-code");
    expect(asInstallMethod("opencode")).toBe("claude-code");
    expect(asInstallMethod("orca")).toBe("claude-code");
  });

  it("always answers an install method", () => {
    fc.assert(
      fc.property(fc.constantFrom(...PLATFORM_IDS), (id) => {
        expect(isInstallMethod(asInstallMethod(id))).toBe(true);
      }),
    );
  });
});

describe("isInstallMethod", () => {
  it("accepts the two methods and nothing else", () => {
    expect(isInstallMethod("claude-code")).toBe(true);
    expect(isInstallMethod("skills-cli")).toBe(true);
    expect(isInstallMethod("opencode")).toBe(false);
    expect(isInstallMethod(42)).toBe(false);
  });
});
