import { type ReactElement, type ReactNode, useId } from "react";
import { Breadcrumb, type Crumb } from "./Breadcrumb.tsx";
import { InlineText } from "./opencode/InlineText.tsx";

/** The top of a listing page: breadcrumb, title, lede, then anything the page adds. */
export function PageIntro({
  crumbs,
  title,
  lede,
  children,
}: {
  crumbs: readonly Crumb[];
  title: string;
  lede: string;
  children?: ReactNode;
}): ReactElement {
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className="mx-auto max-w-300 px-4 pt-5 pb-10 sm:px-6 md:pt-7 md:pb-16"
    >
      <Breadcrumb crumbs={crumbs} />
      <div className="mt-5 flex flex-col items-start md:mt-12">
        <h1
          className="text-[40px] leading-[1.02] tracking-[-0.04em] text-balance md:text-[clamp(44px,5.5vw,68px)]"
          id={titleId}
        >
          {title}
        </h1>
        <p className="mt-4 max-w-150 text-base leading-normal text-muted-foreground md:mt-5 md:text-lg md:leading-[1.55]">
          <InlineText text={lede} />
        </p>
        {children}
      </div>
    </section>
  );
}
