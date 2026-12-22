import { type ReactElement, type ReactNode, useId } from "react";
import { Breadcrumb, type Crumb } from "./Breadcrumb.tsx";
import { HERO_FRAME, HERO_LEDE, HERO_TITLE } from "./plugins/hero-classes.ts";
import { InlineText } from "./plugins/InlineText.tsx";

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
    <section aria-labelledby={titleId} className={HERO_FRAME}>
      <Breadcrumb crumbs={crumbs} />
      <div className="mt-5 flex flex-col items-start md:mt-12">
        <h1 className={HERO_TITLE} id={titleId}>
          {title}
        </h1>
        <p className={HERO_LEDE}>
          <InlineText text={lede} />
        </p>
        {children}
      </div>
    </section>
  );
}
