import type { ReactElement, ReactNode } from "react";
import type { PluginEntry } from "@/catalog-types";
import { InlineText } from "@/components/opencode/InlineText";
import { PluginSection } from "@/components/opencode/PluginSections";
import {
  ROW_LIST_CLASS,
  ROW_NAME_CLASS,
  ROW_TEXT_CLASS,
} from "@/components/row-classes";
import { SkillRows } from "@/components/SkillRows";
import type { CatalogSkill } from "@/lib/catalog";
import { hookLabel } from "@/lib/hook-label";
import { cn } from "@/lib/utils";

const INSIDE_ID = "inside";
const SKILLS_ID = "skills";

interface Row {
  key: string;
  name: string;
  text?: string | undefined;
  /** The key of this component in the page's notes. */
  noteId: string;
}

function rowsOf(
  plugin: PluginEntry,
): { id: string; heading: string; rows: Row[] }[] {
  const { workflows, hooks, agents, commands, rules } = plugin.inside;

  return [
    {
      id: "workflows",
      heading: "Workflows",
      rows: workflows.map((workflow) => ({
        key: workflow.name,
        name: workflow.name,
        text: workflow.description,
        noteId: `workflow:${workflow.name}`,
      })),
    },
    {
      id: "hooks",
      heading: "Hooks",
      rows: hooks.map((hook) => ({
        key: hook.event,
        name: hookLabel(hook.event, hook.matchers),
        noteId: `hook:${hook.event}`,
      })),
    },
    {
      id: "agents",
      heading: "Agents",
      rows: agents.map((agent) => ({
        key: agent.name,
        name: agent.name,
        text: agent.summary,
        noteId: `agent:${agent.name}`,
      })),
    },
    {
      id: "commands",
      heading: "Commands",
      rows: commands.map((command) => ({
        key: command.name,
        name: `/${plugin.name}:${command.name}`,
        text: command.description,
        noteId: `command:${command.name}`,
      })),
    },
    {
      id: "rules",
      heading: "Rules",
      rows: rules.map((rule) => ({
        key: rule.name,
        name: rule.name,
        noteId: `rule:${rule.name}`,
      })),
    },
  ].filter((group) => group.rows.length > 0);
}

function Group({
  id,
  heading,
  children,
}: {
  id?: string;
  heading: string;
  children: ReactNode;
}): ReactElement {
  return (
    <div className="mt-6 scroll-mt-header md:mt-8" id={id}>
      <h3 className="font-mono text-sm font-bold tracking-[0.08em] uppercase md:text-base">
        {heading}
      </h3>
      {children}
    </div>
  );
}

interface SyncedItem {
  label: string;
  title: string;
  body: string;
}

type PluginInsideProps =
  | {
      eyebrow: string;
      plugin: PluginEntry;
      skills: readonly CatalogSkill[];
      /** Notes by component id, such as `workflow:pr-review-stages`. */
      notes: Readonly<Record<string, string>>;
      items?: undefined;
    }
  | {
      eyebrow: string;
      /** A synced plugin's own list; it replaces the component groups. */
      items: readonly SyncedItem[];
    };

function SyncedRows({ items }: { items: readonly SyncedItem[] }): ReactElement {
  return (
    <ul className={cn("mt-6 md:mt-8", ROW_LIST_CLASS)}>
      {items.map((item) => (
        <li
          className="flex flex-col gap-0.75 border-edge px-3 py-2.5 not-last:border-b-2 md:gap-1 md:px-4 md:py-3"
          key={`${item.label}:${item.title}`}
        >
          <span className="font-mono text-xs font-bold tracking-[0.08em] uppercase">
            {item.label}
          </span>
          <span className={ROW_NAME_CLASS}>
            <InlineText text={item.title} />
          </span>
          <span className={`${ROW_TEXT_CLASS} [&_code]:font-bold`}>
            <InlineText text={item.body} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function ComponentGroups({
  plugin,
  skills,
  notes,
}: {
  plugin: PluginEntry;
  skills: readonly CatalogSkill[];
  notes: Readonly<Record<string, string>>;
}): ReactElement {
  const skillNotes = Object.fromEntries(
    skills.flatMap((skill) => {
      const note = notes[`skill:${skill.name}`];

      return note === undefined ? [] : [[skill.name, note]];
    }),
  );

  return (
    <>
      <Group heading="Skills" id={SKILLS_ID}>
        <SkillRows className="mt-3" notes={skillNotes} skills={skills} />
      </Group>
      {rowsOf(plugin).map((group) => (
        <Group heading={group.heading} key={group.id}>
          <ul className={cn("mt-3", ROW_LIST_CLASS)} data-group={group.id}>
            {group.rows.map((row) => (
              <li
                className="flex flex-col gap-0.75 border-edge px-3 py-2.5 not-last:border-b-2 md:gap-1 md:px-4 md:py-3"
                key={row.key}
              >
                <span className={ROW_NAME_CLASS}>{row.name}</span>
                {row.text === undefined ? null : (
                  <span className={ROW_TEXT_CLASS}>{row.text}</span>
                )}
                {notes[row.noteId] === undefined ? null : (
                  <span
                    className={`${ROW_TEXT_CLASS} [&_code]:font-bold`}
                    data-note=""
                  >
                    <InlineText text={notes[row.noteId] ?? ""} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Group>
      ))}
    </>
  );
}

/** What a plugin ships: component groups for an in-repo plugin, the manifest's rows for a synced one. */
export function PluginInside(props: PluginInsideProps): ReactElement {
  return (
    <PluginSection
      className="scroll-mt-header"
      eyebrow={props.eyebrow}
      heading="What's inside"
      id={INSIDE_ID}
    >
      {props.items === undefined ? (
        <ComponentGroups
          notes={props.notes}
          plugin={props.plugin}
          skills={props.skills}
        />
      ) : (
        <SyncedRows items={props.items} />
      )}
    </PluginSection>
  );
}
