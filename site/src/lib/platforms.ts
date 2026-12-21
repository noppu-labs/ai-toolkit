export const PLATFORM_IDS = [
  "claude-code",
  "skills-cli",
  "opencode",
  "orca",
] as const;

export type PlatformId = (typeof PLATFORM_IDS)[number];

export interface Platform {
  id: PlatformId;
  label: string;
  tagLabel: string;
  /** Whether the toolkit's skills load on this platform. */
  loadsSkills: boolean;
  /** The platform's own page, when it has one. */
  pagePath?: string;
  /** The platform's own logo, a path under `public/`, drawn for light backgrounds. */
  logo?: string;
}

export const PLATFORMS: Readonly<Record<PlatformId, Platform>> = {
  "claude-code": {
    id: "claude-code",
    label: "Claude Code",
    tagLabel: "Claude Code",
    loadsSkills: true,
    pagePath: "/claude-code",
    logo: "/platforms/claude-code.svg",
  },
  "skills-cli": {
    id: "skills-cli",
    label: "skills CLI",
    tagLabel: "Other agents (skills CLI)",
    loadsSkills: true,
  },
  opencode: {
    id: "opencode",
    label: "OpenCode",
    tagLabel: "OpenCode",
    loadsSkills: true,
    pagePath: "/opencode",
    logo: "/platforms/opencode.svg",
  },
  orca: {
    id: "orca",
    label: "Orca",
    tagLabel: "Orca",
    loadsSkills: false,
    pagePath: "/orca",
    logo: "/platforms/orca.svg",
  },
};

export function isPlatformId(value: unknown): value is PlatformId {
  return PLATFORM_IDS.some((id) => id === value);
}

/** The platforms that have a page, in registry order; with `ids`, only those among them. */
export function platformsWithPages(ids?: readonly PlatformId[]): Platform[] {
  return PLATFORM_IDS.filter((id) => ids === undefined || ids.includes(id))
    .map((id) => PLATFORMS[id])
    .filter((platform) => platform.pagePath !== undefined);
}
