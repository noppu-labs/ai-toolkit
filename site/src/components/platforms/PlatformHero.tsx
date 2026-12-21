import { type ReactElement, useId } from "react";
import { titleParts } from "@/lib/platform-pages";
import { Breadcrumb } from "../Breadcrumb.tsx";
import { CHIP } from "../opencode/hero-classes.ts";
import { InlineText } from "../opencode/InlineText.tsx";

/** The top of a platform's page: breadcrumb, a chip, the title with the platform label highlighted, and the tagline. */
export function PlatformHero({
  label,
  title,
  chip,
  tagline,
  accentClass,
}: {
  label: string;
  title: string;
  chip: string;
  tagline: string;
  /** A `bg-*` class for the chip's dot. */
  accentClass: string;
}): ReactElement {
  const headingId = useId();
  const { before, after } = titleParts(title, label);

  return (
    <section
      aria-labelledby={headingId}
      className="mx-auto max-w-300 px-4 pt-5 pb-6 sm:px-6 md:pt-7 md:pb-8"
    >
      <Breadcrumb crumbs={[{ label: "Home", href: "/" }, { label }]} />
      <span className={`mt-5 md:mt-12 ${CHIP}`}>
        <span
          aria-hidden="true"
          className={`size-2 shrink-0 rounded-full border-2 border-border md:size-2.5 ${accentClass}`}
        />
        {chip}
      </span>
      <h1
        className="mt-4.5 text-[40px] leading-[1.02] tracking-[-0.04em] md:mt-7 md:text-[clamp(44px,6vw,80px)] md:leading-[0.98]"
        id={headingId}
      >
        {before}
        <span className="my-1 inline-block -rotate-[1.5deg] rounded-base border-3 border-border bg-main px-2 text-main-foreground shadow-[3px_3px_0_0_var(--color-border)] md:my-1.5 md:rounded-[8px] md:px-3 md:shadow-[5px_5px_0_0_var(--color-border)]">
          {label}
        </span>
        {after}
      </h1>
      <p className="mt-4 max-w-170 text-base leading-normal text-muted-foreground md:mt-7 md:text-xl">
        <InlineText text={tagline} />
      </p>
    </section>
  );
}
