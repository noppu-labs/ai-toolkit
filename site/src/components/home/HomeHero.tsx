import { type ReactElement, useId } from "react";
import { buttonVariants } from "@/components/ui/button-variants";
import { LOGO_SRC } from "@/lib/assets";
import type { HomeHeroProps } from "@/lib/home";
import { pluralize } from "@/lib/pluralize";
import { REPO_SLUG } from "@/lib/repo";
import { PLUGINS_PATH, SKILLS_PATH } from "@/lib/site";
import { cn } from "@/lib/utils";
import { CHIP, CTA_CLASSES } from "../opencode/hero-classes.ts";

/** The home page's top: the heading, the platforms in use, two ways in and the mascot card. */
export function HomeHero({
  lede,
  platformTags,
  pluginCount,
  skillCount,
  platformCount,
}: HomeHeroProps): ReactElement {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className="mx-auto flex max-w-300 flex-wrap items-center gap-9 px-4 pt-6 pb-10 sm:px-6 md:gap-14 md:pt-18 md:pb-22"
    >
      <div className="min-w-0 flex-[999_1_520px]">
        <span className={CHIP}>
          <span
            aria-hidden="true"
            className="size-2 shrink-0 rounded-full border-2 border-border bg-plugin-investigate md:size-2.5"
          />
          Open source · Noppu Labs
        </span>
        <h1
          className="mt-4.5 text-[40px] leading-[1.02] tracking-[-0.04em] md:mt-7 md:text-[clamp(44px,6vw,80px)] md:leading-[0.98]"
          id={headingId}
        >
          Open-source tooling for{" "}
          <span className="my-1 inline-block -rotate-[1.5deg] rounded-base border-3 border-border bg-main px-2 text-main-foreground shadow-[3px_3px_0_0_var(--color-border)] md:my-1.5 md:rounded-[8px] md:px-3 md:shadow-[5px_5px_0_0_var(--color-border)]">
            coding agents.
          </span>
        </h1>
        <p className="mt-4 max-w-150 text-base leading-normal text-muted-foreground md:mt-7 md:text-xl">
          {lede}
        </p>
        <ul aria-label="Platforms" className="mt-5 flex flex-wrap gap-2">
          {platformTags.map((tag) => (
            <li
              className="rounded-full border-2 border-edge bg-secondary-background px-2.5 py-0.75 font-mono text-[13px] font-bold"
              key={tag}
            >
              {tag}
            </li>
          ))}
        </ul>
        <div className="mt-5.5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-4 md:mt-8">
          <a
            className={cn(buttonVariants({ variant: "default" }), CTA_CLASSES)}
            href={PLUGINS_PATH}
          >
            Browse {pluralize(pluginCount, "plugin")}{" "}
            <span aria-hidden="true">→</span>
          </a>
          <a
            className={cn(buttonVariants({ variant: "neutral" }), CTA_CLASSES)}
            href={SKILLS_PATH}
          >
            Browse {pluralize(skillCount, "skill")}
          </a>
        </div>
      </div>

      <div className="flex min-w-0 flex-[1_1_380px] justify-center px-2 md:px-0">
        <div className="relative w-full max-w-110">
          <div
            aria-hidden="true"
            className="absolute inset-0 translate-x-2.5 translate-y-2.5 rotate-[2.5deg] rounded-[14px] border-3 border-border bg-plugin-inertia-react md:translate-x-3.5 md:translate-y-3.5 md:rotate-3 md:rounded-2xl"
          />
          <figure className="relative m-0 -rotate-2 overflow-hidden rounded-[14px] border-3 border-border bg-main p-4 text-main-foreground shadow-shadow-lg md:rounded-2xl md:p-6 md:shadow-shadow-xl">
            <img
              alt="The AI Toolkit mascot: a pink axolotl"
              className="block h-42.5 w-full object-contain md:aspect-[1/0.72] md:h-auto md:object-cover"
              decoding="async"
              height={302}
              src={LOGO_SRC}
              width={420}
            />
            <figcaption className="mt-1.5 flex items-center justify-between gap-2 font-mono text-xs font-bold md:mt-2 md:text-sm">
              <span>{REPO_SLUG}</span>
              <span className="rounded-base border-2 border-border bg-white px-2 py-0.75 md:px-2.5 md:py-1">
                {pluralize(pluginCount, "plugin")}
              </span>
            </figcaption>
          </figure>
          <div
            aria-hidden="true"
            className="absolute -top-5.5 -right-1.5 flex size-19 rotate-12 flex-col items-center justify-center rounded-full border-3 border-border bg-plugin-review text-center leading-none font-heading text-main-foreground shadow-shadow-md md:-top-6.5 md:-right-4.5 md:size-26 md:shadow-shadow"
          >
            <span className="text-[26px] md:text-[34px]">{platformCount}</span>
            <span className="text-[11px] tracking-[0.06em] uppercase md:text-[13px]">
              {platformCount === 1 ? "platform" : "platforms"}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
