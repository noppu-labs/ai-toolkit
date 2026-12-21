import type { ReactElement } from "react";
import type { Platform } from "@/lib/platforms";
import { PLUGINS_PATH } from "@/lib/site";
import { CardLink } from "../opencode/CardParts.tsx";

/** Where to go after a plugin: each platform's own page, then the whole catalogue. */
export function MoreForPlatforms({
  platforms,
}: {
  platforms: readonly Platform[];
}): ReactElement {
  return (
    <nav
      aria-label="More plugins"
      className="mx-auto flex max-w-300 flex-wrap gap-3 px-4 pt-6 pb-12 sm:px-6 md:pb-20"
    >
      {platforms.flatMap((platform) =>
        platform.pagePath === undefined
          ? []
          : [
              <CardLink href={platform.pagePath} key={platform.id}>
                More for {platform.label}
              </CardLink>,
            ],
      )}
      <CardLink href={PLUGINS_PATH}>All plugins</CardLink>
    </nav>
  );
}
