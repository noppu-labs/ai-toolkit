export const PLATFORM_IDS = [
  "claude-code",
  "skills-cli",
  "opencode",
  "orca",
] as const;

export type PlatformId = (typeof PLATFORM_IDS)[number];

interface PlatformBase {
  id: PlatformId;
  label: string;
  tagLabel: string;
  /** Whether the toolkit's skills load on this platform. */
  loadsSkills: boolean;
  pagePath?: undefined;
  logo?: undefined;
}

/** A platform with a page of its own, which also carries its logo. */
export interface PlatformWithPage
  extends Omit<PlatformBase, "pagePath" | "logo"> {
  /** The platform's own page. */
  pagePath: string;
  /** The platform's own logo, a path under `public/`, drawn for light backgrounds. */
  logo: string;
}

export type Platform = PlatformBase | PlatformWithPage;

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

export function hasPage(platform: Platform): platform is PlatformWithPage {
  return platform.pagePath !== undefined;
}

/** The platforms that have a page, in registry order; with `ids`, only those among them. */
export function platformsWithPages(
  ids?: readonly PlatformId[],
): PlatformWithPage[] {
  return PLATFORM_IDS.filter((id) => ids === undefined || ids.includes(id))
    .map((id) => PLATFORMS[id])
    .filter(hasPage);
}
