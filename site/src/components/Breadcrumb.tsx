import { Fragment, type ReactElement } from "react";
import { CRUMB_LINK } from "./opencode/hero-classes.ts";

export interface Crumb {
  label: string;
  /** Left out on the last crumb, the current page. */
  href?: string;
}

/** The trail above a page's title; the last crumb names the current page. */
export function Breadcrumb({
  crumbs,
}: {
  crumbs: readonly Crumb[];
}): ReactElement {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[13px] font-bold md:text-sm">
        {crumbs.map((crumb, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: two crumbs can share a label, so the position is part of the key
          <Fragment key={`${index}:${crumb.label}`}>
            {index > 0 ? <li aria-hidden="true">/</li> : null}
            {crumb.href === undefined ? (
              <li className="min-w-0 break-words">
                <span aria-current="page">{crumb.label}</span>
              </li>
            ) : (
              <li>
                <a className={CRUMB_LINK} href={crumb.href}>
                  {crumb.label}
                </a>
              </li>
            )}
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}
