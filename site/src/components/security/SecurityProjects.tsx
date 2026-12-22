import type { ReactElement, ReactNode } from "react";
import { makeEyebrow } from "@/lib/eyebrows";
import type { SecurityRow } from "@/lib/security";
import { pluginSecurityPath } from "@/lib/site";
import { cn } from "@/lib/utils";
import { PluginSection } from "../plugins/PluginSections.tsx";
import { SECURITY_ACCENT } from "./accent.ts";

type SecurityPlugin = SecurityRow["plugins"][number];

const CAPTION = "Where each plugin's evidence lives";

const LINK =
  "rounded-sm font-bold text-foreground underline underline-offset-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden";

const COLUMNS = [
  "Repo",
  "Plugins",
  "Scorecard",
  "Best Practices",
  "Panel",
] as const;

const CELL = "px-4 py-4 align-top leading-normal md:px-4.5";

function External({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}): ReactElement {
  return (
    <a className={LINK} href={href} rel="noreferrer" target="_blank">
      {children}
      {/* A no-break space, so the arrow never wraps to a line of its own. */}
      <span aria-hidden="true">{"\u00a0↗"}</span>
    </a>
  );
}

function PluginLinks({
  plugins,
  render,
}: {
  plugins: readonly SecurityPlugin[];
  render: (plugin: SecurityPlugin) => ReactNode;
}): ReactElement {
  return (
    <ul className="flex flex-col gap-2">
      {plugins.map((plugin) => (
        <li key={plugin.name}>{render(plugin)}</li>
      ))}
    </ul>
  );
}

function pluginLink(plugin: SecurityPlugin): ReactElement {
  return (
    <a className={LINK} href={plugin.path}>
      {plugin.name}
    </a>
  );
}

function panelLink(plugin: SecurityPlugin): ReactElement {
  return (
    <a className={LINK} href={pluginSecurityPath(plugin.name)}>
      {plugin.name}
      <span className="sr-only"> security panel</span>
      <span aria-hidden="true">{"\u00a0→"}</span>
    </a>
  );
}

function NotPublished(): ReactElement {
  return (
    <span className="whitespace-nowrap text-muted-foreground">
      Not published
    </span>
  );
}

function Row({ row }: { row: SecurityRow }): ReactElement {
  const { bestPractices, scorecardUrl } = row;

  return (
    <tr className="border-edge not-last:border-b-2">
      <th
        className={`${CELL} text-left font-mono text-sm leading-[1.6] max-md:min-w-50 md:whitespace-nowrap`}
        scope="row"
      >
        <External href={row.repoUrl}>{row.repo}</External>
      </th>
      <td className={CELL}>
        <PluginLinks plugins={row.plugins} render={pluginLink} />
      </td>
      <td className={CELL}>
        {scorecardUrl === undefined ? (
          <NotPublished />
        ) : (
          <External href={scorecardUrl}>
            View<span className="sr-only"> Scorecard of {row.repo}</span>
          </External>
        )}
      </td>
      <td className={CELL}>
        {bestPractices === undefined ? (
          <NotPublished />
        ) : (
          <External href={bestPractices.url}>
            {bestPractices.id}
            <span className="sr-only">
              {" "}
              Best Practices project of {row.repo}
            </span>
          </External>
        )}
      </td>
      <td className={CELL}>
        <PluginLinks plugins={row.plugins} render={panelLink} />
      </td>
    </tr>
  );
}

/** A repo per row, with the evidence its plugins declare and a link to each plugin's panel. */
export function SecurityProjects({
  rows,
}: {
  rows: readonly SecurityRow[];
}): ReactElement {
  return (
    <PluginSection
      eyebrow={makeEyebrow(2, "Per project")}
      heading={`${CAPTION}.`}
    >
      <div className="mt-6 md:mt-8">
        {/* A keyboard user scrolls a wide table only when its region takes focus. */}
        <section
          aria-label="Scrollable table"
          className="relative overflow-x-auto rounded-xl border-3 border-edge bg-secondary-background shadow-[5px_5px_0_0_var(--shadow-color)] md:shadow-shadow-lg"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scroll region must take focus so the keyboard can scroll it
          tabIndex={0}
        >
          <table className="w-full min-w-195 border-collapse text-left text-[15px] md:min-w-245">
            <caption className="sr-only">{CAPTION}</caption>
            <thead>
              <tr className={cn(SECURITY_ACCENT, "text-black")}>
                {COLUMNS.map((column) => (
                  <th
                    className="border-b-3 border-border px-4 py-3.5 font-heading whitespace-nowrap md:px-4.5"
                    key={column}
                    scope="col"
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <Row key={row.repo} row={row} />
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </PluginSection>
  );
}
