import { ArrowRight } from "lucide-react";
import { type ReactElement, type ReactNode, useId } from "react";
import { pluginColorClass } from "@/lib/plugins";
import { PLUGINS_PATH, skillPath } from "@/lib/site";
import { cn } from "@/lib/utils";
import { InlineText } from "../opencode/InlineText.tsx";
import { PluginCard, type PluginCardProps } from "../plugins/PluginCard.tsx";

const SECTION = "mx-auto max-w-300 px-4 pt-6 pb-10 sm:px-6 md:pt-8 md:pb-16";

const H2 =
  "mt-2 text-[32px] leading-[1.05] tracking-[-0.03em] text-balance md:mt-3 md:text-[44px]";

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
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={SECTION}>
      <p className="font-mono text-xs font-bold tracking-[0.08em] uppercase md:text-sm">
        {eyebrow}
      </p>
      <h2 className={H2} id={headingId}>
        {heading}
      </h2>
      {lede === undefined ? null : (
        <p className="mt-3 max-w-150 text-base leading-normal text-muted-foreground md:mt-4 md:text-lg">
          <InlineText text={lede} />
        </p>
      )}
      {children}
    </section>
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
    <div className={cn(SECTION, "flex flex-col gap-8")}>
      {sections.map((section) => (
        <div key={section.heading ?? section.body}>
          {section.heading === undefined ? null : (
            <h2 className={cn(H2, "mt-0 md:mt-0")}>{section.heading}</h2>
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
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-base border-2 border-border bg-main px-3.5 py-2 text-[15px] font-heading text-main-foreground no-underline shadow-shadow-md transition-all hover:translate-x-0.75 hover:translate-y-0.75 hover:shadow-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-hidden"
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
