import { type ReactElement, type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";
import { Breadcrumb, type Crumb } from "./Breadcrumb.tsx";
import {
  HERO_FRAME,
  HERO_LEDE,
  HERO_TITLE,
  TITLE_MARK,
} from "./plugins/hero-classes.ts";
import { InlineText } from "./plugins/InlineText.tsx";

/** The top of a listing page: breadcrumb, title, lede, then anything the page adds. */
export function PageIntro({
  crumbs,
  title,
  mark,
  lede,
  children,
}: {
  crumbs: readonly Crumb[];
  title: string;
  /** The title's last words, in a tilted box; `accentClass` is its `bg-*` class. */
  mark?: { text: string; accentClass: string } | undefined;
  lede: string;
  children?: ReactNode;
}): ReactElement {
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className={HERO_FRAME}>
      <Breadcrumb crumbs={crumbs} />
      <div className="mt-5 flex flex-col items-start md:mt-12">
        <h1 className={HERO_TITLE} id={titleId}>
          {title}
          {mark === undefined ? null : (
            <>
              {" "}
              <span className={cn(TITLE_MARK, "my-1", mark.accentClass)}>
                {mark.text}
              </span>
            </>
          )}
        </h1>
        <p className={HERO_LEDE}>
          <InlineText text={lede} />
        </p>
        {children}
      </div>
    </section>
  );
}
