import type { PluginEntry } from "../catalog-types.ts";
import type { ManifestHost } from "./page-manifest.ts";
import { PLATFORMS, type PlatformId } from "./platforms.ts";
import { REPO_SLUG } from "./repo.ts";

/** The `name` in `.claude-plugin/marketplace.json`, which `/plugin install` takes after the `@`. */
const MARKETPLACE_NAME = "ai-toolkit";

export const INSTALL_METHODS = ["claude-code", "skills-cli"] as const;
export type InstallMethod = (typeof INSTALL_METHODS)[number];

export function isInstallMethod(value: unknown): value is InstallMethod {
  return INSTALL_METHODS.some((method) => method === value);
}

/** The store holds any platform; the skill and plugin cards offer two methods, so anything but `skills-cli` is Claude Code. */
export function asInstallMethod(id: PlatformId): InstallMethod {
  return id === "skills-cli" ? "skills-cli" : "claude-code";
}

interface InstallMethodLabel {
  /** On phones. */
  short: string;
  /** From `md`. */
  long: string;
}

/** Keyed by every method, so adding one to `INSTALL_METHODS` fails to compile until it is labelled. */
export const INSTALL_METHOD_LABELS: Readonly<
  Record<InstallMethod, InstallMethodLabel>
> = {
  "claude-code": {
    short: PLATFORMS["claude-code"].label,
    long: "Claude Code marketplace",
  },
  "skills-cli": {
    short: PLATFORMS["skills-cli"].label,
    long: "Vercel skills CLI",
  },
};

export const MARKETPLACE_ADD_COMMAND = `/plugin marketplace add ${REPO_SLUG}`;

export function pluginInstallCommand(
  plugin: string,
  method: InstallMethod,
): string {
  switch (method) {
    case "claude-code":
      return `/plugin install ${plugin}@${MARKETPLACE_NAME}`;
    case "skills-cli":
      return `npx skills add ${REPO_SLUG}/${plugin}`;
  }
}

export function otherInstallMethod(method: InstallMethod): InstallMethod {
  return method === "claude-code" ? "skills-cli" : "claude-code";
}

export function opencodeInstallCommand(pkg: string): string {
  return `opencode plugin add ${pkg}`;
}

export type InstallHost = ManifestHost;

/** Claude Code and the skills CLI for every plugin, OpenCode when the plugin has a package. */
export function pluginInstallHosts(
  plugin: Pick<PluginEntry, "name" | "opencodePackage">,
): InstallHost[] {
  const hosts: InstallHost[] = [
    {
      platform: "claude-code",
      label: PLATFORMS["claude-code"].label,
      commands: [
        MARKETPLACE_ADD_COMMAND,
        pluginInstallCommand(plugin.name, "claude-code"),
      ],
    },
    {
      platform: "skills-cli",
      label: PLATFORMS["skills-cli"].label,
      commands: [pluginInstallCommand(plugin.name, "skills-cli")],
    },
  ];
  if (plugin.opencodePackage !== undefined) {
    hosts.push({
      platform: "opencode",
      label: PLATFORMS.opencode.label,
      commands: [opencodeInstallCommand(plugin.opencodePackage)],
    });
  }

  return hosts;
}

export interface CommandStep {
  /** The glyph before the command: a step number, or the prompt. */
  marker: string;
  command: string;
  copyLabel: string;
  /** For the step every plugin shares. */
  muted?: boolean;
}

/** Shared by the plugin cards and the skill detail, so both show and copy the same commands. */
export function pluginInstallSteps(
  plugin: string,
  method: InstallMethod,
): CommandStep[] {
  const install = pluginInstallCommand(plugin, method);
  switch (method) {
    case "claude-code":
      return [
        {
          marker: "1",
          command: MARKETPLACE_ADD_COMMAND,
          copyLabel: `Copy step 1 for ${plugin}: add the marketplace`,
          muted: true,
        },
        {
          marker: "2",
          command: install,
          copyLabel: `Copy step 2 for ${plugin}: install it`,
        },
      ];
    case "skills-cli":
      return [
        {
          marker: "›",
          command: install,
          copyLabel: `Copy the install command for ${plugin}`,
        },
      ];
  }
}
