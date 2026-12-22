import type { ReactElement } from "react";
import type { PlatformWithPage } from "@/lib/platforms";
import { PLUGINS_PATH } from "@/lib/site";
import { CardLink } from "./CardParts.tsx";

/** Where to go after a plugin: each platform's own page, then the whole catalogue. */
export function MoreForPlatforms({
  platforms,
}: {
  platforms: readonly PlatformWithPage[];
}): ReactElement {
  return (
    <nav
      aria-label="More plugins"
      className="mx-auto flex max-w-300 flex-wrap gap-3 px-4 pt-6 pb-12 sm:px-6 md:pb-20"
    >
      {platforms.map((platform) => (
        <CardLink
          href={platform.pagePath}
          key={platform.id}
          offset="background"
        >
          More for {platform.label}
        </CardLink>
      ))}
      <CardLink href={PLUGINS_PATH} offset="background">
        All plugins
      </CardLink>
    </nav>
  );
}
