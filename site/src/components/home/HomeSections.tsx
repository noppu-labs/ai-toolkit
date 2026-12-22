import { ShieldCheck } from "lucide-react";
import { type ReactElement, useId } from "react";
import { makeEyebrow } from "@/lib/eyebrows";
import type { HomeSkillRow, PlatformCardProps } from "@/lib/home";
import { pluginColorClass } from "@/lib/plugins";
import { pluralize } from "@/lib/pluralize";
import { PLUGINS_PATH, SECURITY_PATH, SKILLS_PATH } from "@/lib/site";
import { cn } from "@/lib/utils";
import { LINK_BUTTON, SECTION_FRAME } from "../plugins/hero-classes.ts";
import { PluginCard, type PluginCardProps } from "../plugins/PluginCard.tsx";
import { PluginSection } from "../plugins/PluginSections.tsx";
import { SectionHeader } from "../plugins/SectionHeader.tsx";

const HOME_LINK_BUTTON = cn(
  LINK_BUTTON,
  "border-border bg-white font-heading text-black",
);

function PluginsSection({
  count,
  cards,
}: {
  count: number;
  cards: readonly PluginCardProps[];
}): ReactElement {
  return (
    <PluginSection
      action={
        <a className={HOME_LINK_BUTTON} href={PLUGINS_PATH}>
          All {pluralize(count, "plugin")} <span aria-hidden="true">→</span>
        </a>
      }
      eyebrow={makeEyebrow(1, "Plugins")}
      heading="Install once, on the agent you use."
    >
      <div className="mt-6 grid gap-6 md:mt-8 md:grid-cols-2 md:gap-8">
        {cards.map((card) => (
          <PluginCard key={card.name} {...card} />
        ))}
      </div>
    </PluginSection>
  );
}

function SkillsSection({
  count,
  rows,
}: {
  count: number;
  rows: readonly HomeSkillRow[];
}): ReactElement {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={SECTION_FRAME}>
      <div className="flex flex-wrap items-center gap-8 rounded-2xl border-3 border-edge bg-secondary-background p-5 shadow-shadow-lg md:gap-10 md:p-10 md:shadow-shadow-xl">
        <div className="min-w-0 flex-[1_1_340px]">
          <SectionHeader
            eyebrow={makeEyebrow(2, "Skills")}
            heading={`${pluralize(count, "skill")}, one catalogue.`}
            headingId={headingId}
          />
          <p className="mt-4 text-base leading-normal text-muted-foreground md:text-lg">
            Search every skill across the plugins, read what your agent reads,
            and jump to the plugin that ships it.
          </p>
          <a
            className={cn(HOME_LINK_BUTTON, "mt-6 bg-main")}
            href={SKILLS_PATH}
          >
            Browse skills <span aria-hidden="true">→</span>
          </a>
        </div>
        <ul
          aria-label="Featured skills"
          className="flex min-w-0 flex-[1_1_380px] flex-col gap-2.5"
        >
          {rows.map((row) => (
            <li
              className="flex flex-col gap-1.5 rounded-base border-2 border-edge bg-background px-3.5 py-3"
              key={row.name}
            >
              {/* Name and plugin on one line, the summary under them, so every summary starts at the same edge. */}
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <a
                  className="min-w-0 font-mono font-bold break-words text-foreground underline-offset-3 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                  href={row.href}
                >
                  {row.name}
                </a>
                <span
                  className={cn(
                    "rounded-full border-2 border-border px-2.5 py-0.5 font-mono text-xs font-bold text-black",
                    pluginColorClass(row.plugin),
                  )}
                >
                  {row.plugin}
                </span>
              </div>
              <span
                className="text-[15px] leading-normal text-muted-foreground"
                data-summary=""
              >
                {row.summary}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** A fixed 24x30 box centres each platform's logo, whatever its shape, with room around it. */
function PlatformLogo({ src }: { src: string }): ReactElement {
  return (
    <span className="flex h-13.5 w-12 shrink-0 items-center justify-center rounded-base border-2 border-border bg-white shadow-[2px_2px_0_0_var(--color-border)]">
      <img alt="" height={30} src={src} width={24} />
    </span>
  );
}

function PlatformCard({
  label,
  href,
  line,
  logo,
}: PlatformCardProps): ReactElement {
  return (
    <a
      className="flex flex-col gap-3 rounded-xl border-3 border-edge bg-secondary-background p-5 text-foreground no-underline shadow-[5px_5px_0_0_var(--shadow-color)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-hidden md:shadow-shadow-lg"
      href={href}
    >
      <div className="flex items-center gap-3">
        {logo === undefined ? null : <PlatformLogo src={logo} />}
        <h3 className="text-2xl">{label}</h3>
      </div>
      <span className="leading-normal text-muted-foreground">{line}</span>
      <span className="mt-auto font-heading">
        Guide <span aria-hidden="true">→</span>
      </span>
    </a>
  );
}

function PlatformsSection({
  platforms,
}: {
  platforms: readonly PlatformCardProps[];
}): ReactElement {
  return (
    <PluginSection
      eyebrow={makeEyebrow(3, "Platforms")}
      heading="Get more out of your agent."
    >
      <div className="mt-6 grid gap-6 md:mt-8 md:grid-cols-3 md:gap-8">
        {platforms.map((platform) => (
          <PlatformCard key={platform.id} {...platform} />
        ))}
      </div>
    </PluginSection>
  );
}

/** The link to /security, in generic words: the detail lives on that page. */
function SecurityStrip(): ReactElement {
  return (
    <section className={SECTION_FRAME}>
      <a
        className="flex flex-wrap items-center gap-4 rounded-xl border-3 border-border bg-plugin-investigate px-5 py-5 text-black no-underline shadow-shadow-lg hover:translate-x-1 hover:translate-y-1 hover:shadow-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-hidden"
        href={SECURITY_PATH}
      >
        <span className="flex size-13 shrink-0 items-center justify-center rounded-base border-3 border-border bg-white text-black shadow-[3px_3px_0_0_var(--color-border)]">
          <ShieldCheck
            aria-hidden="true"
            className="size-6.5"
            strokeWidth={2.25}
          />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="self-start rounded-base border-2 border-border bg-black px-2 py-0.5 font-mono text-xs font-bold tracking-[0.08em] text-white uppercase">
            Security
          </span>
          <span className="text-lg font-heading md:text-xl">
            Every project is held to one standard: reviewed, tested and scanned
            before it ships.
          </span>
        </span>
        <span className="rounded-base border-2 border-border bg-white px-4 py-2.5 font-heading shadow-[3px_3px_0_0_var(--color-border)]">
          How we check our work <span aria-hidden="true">→</span>
        </span>
      </a>
    </section>
  );
}

/** The home page below the hero: featured plugins, skills, platform guides and the security link. */
export function HomeSections({
  pluginCount,
  plugins,
  skillCount,
  skills,
  platforms,
}: {
  pluginCount: number;
  plugins: readonly PluginCardProps[];
  skillCount: number;
  skills: readonly HomeSkillRow[];
  platforms: readonly PlatformCardProps[];
}): ReactElement {
  return (
    <>
      <PluginsSection cards={plugins} count={pluginCount} />
      <SkillsSection count={skillCount} rows={skills} />
      <PlatformsSection platforms={platforms} />
      <SecurityStrip />
    </>
  );
}
