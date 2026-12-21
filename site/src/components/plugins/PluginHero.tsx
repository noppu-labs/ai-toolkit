import { type ReactElement, type ReactNode, useId } from "react";
import { GitHubMark } from "@/components/GitHubMark";
import { buttonVariants } from "@/components/ui/button-variants";
import { npmPackageUrl } from "@/lib/opencode";
import { PLATFORMS } from "@/lib/platforms";
import { PLUGINS_PATH } from "@/lib/site";
import type { SitePluginBase } from "@/lib/site-plugins";
import { cn } from "@/lib/utils";
import { Breadcrumb } from "../Breadcrumb.tsx";
import { CardChips } from "../opencode/CardParts.tsx";
import { CHIP, CTA_CLASSES } from "../opencode/hero-classes.ts";
import { InlineText } from "../opencode/InlineText.tsx";

interface PluginHeroProps {
  plugin: SitePluginBase & { source: "in-repo" | "synced" };
  /** The line under the title. */
  tagline: string;
  /** The plugin's picture, shown beside the text; left out when the page has none. */
  image?:
    | { src: string; width: number; height: number; alt: string }
    | undefined;
  /** The install box, an island. */
  children: ReactNode;
}

/** The top of a plugin's page: breadcrumb, chips, title, tagline, platforms, install box, links and the plugin's image. */
export function PluginHero({
  plugin,
  tagline,
  image,
  children,
}: PluginHeroProps): ReactElement {
  const titleId = useId();
  const { accentClass } = plugin;
  const star = plugin.source === "synced";

  return (
    <section
      aria-labelledby={titleId}
      className="mx-auto max-w-300 px-4 pt-5 pb-10 sm:px-6 md:pt-7 md:pb-16"
    >
      <Breadcrumb
        crumbs={[
          { label: "Home", href: "/" },
          { label: "Plugins", href: PLUGINS_PATH },
          { label: plugin.name },
        ]}
      />
      <div className="mt-5 flex flex-wrap items-center gap-9 md:mt-12 md:gap-12">
        <div className="flex min-w-0 flex-[999_1_520px] flex-col items-start">
          <ul aria-label="Details" className="flex flex-wrap gap-2">
            <li className={CHIP}>
              <span
                aria-hidden="true"
                className={cn(
                  "size-2.5 shrink-0 rounded-full border-2 border-border",
                  accentClass,
                )}
              />
              v{plugin.version}
            </li>
            <li className={CHIP}>{plugin.license}</li>
            {plugin.chips.map((chip) => (
              <li className={CHIP} key={chip}>
                {chip}
              </li>
            ))}
          </ul>
          <h1
            className="mt-4.5 text-[40px] leading-[1.02] tracking-[-0.04em] text-balance md:mt-6 md:text-[clamp(44px,5.5vw,68px)]"
            id={titleId}
          >
            {plugin.title}
          </h1>
          <p className="mt-4 max-w-150 text-base leading-normal text-muted-foreground md:mt-5 md:text-lg md:leading-[1.55]">
            <InlineText text={tagline} />
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2.5 md:mt-5">
            <span
              aria-hidden="true"
              className="font-mono text-xs font-bold tracking-[0.08em] uppercase md:text-sm"
            >
              Runs on
            </span>
            <CardChips
              chips={plugin.platforms.map((id) => PLATFORMS[id].tagLabel)}
              label="Runs on"
            />
          </div>
          <div className="mt-5 w-full md:mt-7">{children}</div>
          <div className="mt-5 flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-3.5 md:mt-7">
            <a
              className={cn(
                buttonVariants({ variant: "default" }),
                CTA_CLASSES,
                "[&_svg]:size-4.5",
              )}
              href={plugin.sourceUrl}
              rel="noreferrer"
              target="_blank"
            >
              <GitHubMark />
              {star ? "Star on GitHub" : "Source on GitHub"}{" "}
              <span aria-hidden="true">↗</span>
            </a>
            {plugin.packageName === undefined ? null : (
              <a
                className={cn(
                  buttonVariants({ variant: "neutral" }),
                  CTA_CLASSES,
                )}
                href={npmPackageUrl(plugin.packageName)}
                rel="noreferrer"
                target="_blank"
              >
                npm <span aria-hidden="true">↗</span>
              </a>
            )}
          </div>
        </div>
        {image === undefined ? null : (
          <div className="flex min-w-0 flex-[1_1_420px] justify-center pr-2.5 md:pr-3.5">
            <div className="relative w-full max-w-130">
              <div
                aria-hidden="true"
                className={cn(
                  "absolute inset-0 translate-x-2.5 translate-y-2.5 rounded-[14px] border-3 border-border md:translate-x-3.5 md:translate-y-3.5",
                  accentClass,
                )}
              />
              <img
                alt={image.alt}
                className="relative block h-auto w-full -rotate-[1.5deg] rounded-[14px] border-3 border-border shadow-shadow-md"
                decoding="async"
                height={image.height}
                src={image.src}
                width={image.width}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
