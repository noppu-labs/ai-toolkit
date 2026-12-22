import type { ReactElement, ReactNode } from "react";
import { makeEyebrow } from "@/lib/eyebrows";
import type { SecurityRow } from "@/lib/security";
import { pluginSecurityPath } from "@/lib/site";
import { PluginSection } from "../plugins/PluginSections.tsx";

type SecurityPlugin = SecurityRow["plugins"][number];

const CAPTION = "Where each plugin's evidence lives";

const LINK =
  "rounded-sm font-bold text-foreground underline underline-offset-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden";

const CELL = "border-b-2 border-edge px-3 py-3 align-top";

function External({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}): ReactElement {
  return (
    <a className={LINK} href={href} rel="noreferrer" target="_blank">
      {children} <span aria-hidden="true">↗</span>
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
    <ul className="flex flex-col gap-1.5">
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
      <span className="sr-only"> security panel</span>{" "}
      <span aria-hidden="true">→</span>
    </a>
  );
}

function NotPublished(): ReactElement {
  return <span className="text-muted-foreground">Not published</span>;
}

function Row({ row }: { row: SecurityRow }): ReactElement {
  const { bestPractices, scorecardUrl } = row;

  return (
    <tr>
      <th className={`${CELL} text-left font-mono text-sm`} scope="row">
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
          <table className="w-full border-collapse text-left text-sm break-words md:text-[15px]">
            <caption className="sr-only">{CAPTION}</caption>
            <thead>
              <tr className="border-b-3 border-edge font-mono text-xs tracking-[0.08em] uppercase">
                <th className="px-3 py-3" scope="col">
                  Repo
                </th>
                <th className="px-3 py-3" scope="col">
                  Plugins
                </th>
                <th className="px-3 py-3" scope="col">
                  Scorecard
                </th>
                <th className="px-3 py-3" scope="col">
                  Best Practices
                </th>
                <th className="px-3 py-3" scope="col">
                  Panel
                </th>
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
