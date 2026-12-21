import { ArrowRight } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { pluginColorClass } from "@/lib/plugins";
import { PLUGINS_PATH, skillPath } from "@/lib/site";
import { cn } from "@/lib/utils";
import {
  LINK_BUTTON,
  SECTION_FRAME,
  SECTION_H2,
} from "../opencode/hero-classes.ts";
import { InlineText } from "../opencode/InlineText.tsx";
import { PluginSection } from "../opencode/PluginSections.tsx";
import { PluginCard, type PluginCardProps } from "../plugins/PluginCard.tsx";

/** A block of a platform's page: an eyebrow, an `h2`, an optional lede, then the block's entries. */
function Block({
  eyebrow,
  heading,
  lede,
  children,
}: {
  eyebrow: string;
  heading: string;
  lede?: string | undefined;
  children: ReactNode;
}): ReactElement {
  return (
    <PluginSection eyebrow={eyebrow} heading={heading}>
      {lede === undefined ? null : (
        <p className="mt-3 max-w-150 text-base leading-normal text-muted-foreground md:mt-4 md:text-lg">
          <InlineText text={lede} />
        </p>
      )}
      {children}
    </PluginSection>
  );
}

/** Plugin cards under a block heading; nothing when there are no cards. Built-for cards carry a command, so the page hydrates them. */
export function PlatformCards({
  eyebrow,
  heading,
  lede,
  cards,
}: {
  eyebrow: string;
  heading: string;
  lede?: string | undefined;
  cards: readonly PluginCardProps[];
}): ReactElement | null {
  if (cards.length === 0) {
    return null;
  }

  return (
    <Block eyebrow={eyebrow} heading={heading} lede={lede}>
      <div className="mt-6 grid gap-6 md:mt-8 md:grid-cols-2 md:gap-8">
        {cards.map((card) => (
          <PluginCard key={card.name} {...card} />
        ))}
      </div>
    </Block>
  );
}

export interface PlatformSkill {
  name: string;
  /** The plugin that ships it, for the tag's colour. */
  plugin: string;
}

/** The skills the platform loads, each a link to its page; nothing when there are none. */
export function PlatformSkills({
  eyebrow,
  heading,
  lede,
  skills,
}: {
  eyebrow: string;
  heading: string;
  lede?: string | undefined;
  skills: readonly PlatformSkill[];
}): ReactElement | null {
  if (skills.length === 0) {
    return null;
  }

  return (
    <Block eyebrow={eyebrow} heading={heading} lede={lede}>
      <ul className="mt-6 flex flex-wrap gap-2.5 md:mt-8">
        {skills.map((skill) => (
          <li key={skill.name}>
            <a
              className={cn(
                "inline-flex min-h-11 items-center rounded-full border-2 border-border px-3.5 font-mono text-sm font-bold text-black no-underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-hidden",
                pluginColorClass(skill.plugin),
              )}
              href={skillPath(skill.name)}
            >
              {skill.name}
            </a>
          </li>
        ))}
      </ul>
    </Block>
  );
}

/** The page's own paragraphs, before the blocks; nothing when it has none. */
export function AuthoredSections({
  sections,
}: {
  sections: readonly { heading?: string | undefined; body: string }[];
}): ReactElement | null {
  if (sections.length === 0) {
    return null;
  }

  return (
    <div className={cn(SECTION_FRAME, "flex flex-col gap-8")}>
      {sections.map((section) => (
        <div key={section.heading ?? section.body}>
          {section.heading === undefined ? null : (
            <h2 className={cn(SECTION_H2, "mt-0 md:mt-0")}>
              {section.heading}
            </h2>
          )}
          <p className="mt-3 max-w-170 text-base leading-normal text-muted-foreground md:text-lg">
            <InlineText text={section.body} />
          </p>
        </div>
      ))}
    </div>
  );
}

/** Sends visitors on another agent to the plugin catalogue. */
export function PlatformOutro({
  text,
  linkLabel,
}: {
  text: string;
  linkLabel: string;
}): ReactElement {
  return (
    <div className="mx-auto max-w-300 px-4 pb-14 sm:px-6 md:pb-22">
      <div className="flex flex-col items-start justify-between gap-3 rounded-[10px] border-3 border-edge bg-secondary-background px-4 py-4 shadow-shadow-md md:flex-row md:items-center md:gap-6 md:px-6 md:py-5 md:shadow-shadow">
        <p className="text-base leading-normal md:text-lg">
          <InlineText text={text} />
        </p>
        <a
          className={cn(
            LINK_BUTTON,
            "shrink-0 border-border bg-main text-[15px] font-heading text-main-foreground",
          )}
          href={PLUGINS_PATH}
        >
          {linkLabel}
          <ArrowRight
            aria-hidden="true"
            className="size-4.5"
            strokeWidth={2.5}
          />
        </a>
      </div>
    </div>
  );
}
