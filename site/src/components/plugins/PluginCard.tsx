import type { ReactElement } from "react";
import { PLATFORMS, type PlatformId } from "@/lib/platforms";
import { CardChips, CardCommand, CardFrame } from "../opencode/CardParts.tsx";
import { InlineText } from "../opencode/InlineText.tsx";

export interface PluginCardProps {
  name: string;
  /** The plugin's page. */
  href: string;
  version: string;
  summary: string;
  /** A `bg-*` class. */
  accentClass: string;
  platforms: readonly PlatformId[];
  /** What the plugin holds, such as `6 skills`. */
  inside?: readonly string[];
  /** An install command, shown with Copy. */
  command?: string;
}

/** A plugin on a listing: name, what is inside, summary, install command and the platforms it installs on. */
export function PluginCard({
  name,
  href,
  version,
  summary,
  accentClass,
  platforms,
  inside = [],
  command,
}: PluginCardProps): ReactElement {
  return (
    <CardFrame accentClass={accentClass} href={href} name={name}>
      <div className="flex flex-1 flex-col gap-3.5 p-3.5 md:gap-4 md:p-5.5">
        <p className="font-mono text-[13px] font-bold text-muted-foreground md:text-sm">
          {[...inside, `v${version}`].join(" · ")}
        </p>
        <p className="text-[15px] leading-normal md:text-base">
          <InlineText text={summary} />
        </p>
        {command === undefined ? null : (
          <CardCommand
            command={command}
            copyLabel={`Copy the ${name} install command`}
          />
        )}
        {platforms.length === 0 ? null : (
          <CardChips
            chips={platforms.map((id) => PLATFORMS[id].tagLabel)}
            label="Installs on"
          />
        )}
      </div>
    </CardFrame>
  );
}
