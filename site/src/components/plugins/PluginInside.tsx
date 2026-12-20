import type { ReactElement, ReactNode } from "react";
import type { PluginEntry } from "@/catalog-types";
import { InlineText } from "@/components/opencode/InlineText";
import { PluginSection } from "@/components/opencode/PluginSections";
import { SkillRows } from "@/components/SkillRows";
import type { CatalogSkill } from "@/lib/catalog";

const INSIDE_ID = "inside";
const SKILLS_ID = "skills";
const LIST_CLASS =
  "mt-3 overflow-hidden rounded-[10px] border-2 border-edge bg-background shadow-shadow-md md:shadow-shadow";
const NAME_CLASS = "font-mono text-sm font-bold break-words md:text-[15px]";
const TEXT_CLASS =
  "text-sm leading-[1.35] text-muted-foreground md:text-[15px] md:leading-[1.4]";

interface Row {
  key: string;
  name: string;
  text?: string | undefined;
  /** The key of this component in the page's notes. */
  noteId: string;
}

/** A hook reads as its event, then the tools it matches when it has matchers. */
function hookName(event: string, matchers: readonly string[]): string {
  return matchers.length === 0
    ? event
    : `${event} on ${matchers.join(" and ")}`;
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
        name: hookName(hook.event, hook.matchers),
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

export function PluginInside({
  eyebrow,
  plugin,
  skills,
  notes,
}: {
  eyebrow: string;
  plugin: PluginEntry;
  skills: readonly CatalogSkill[];
  /** Notes by component id, such as `workflow:pr-review-stages`. */
  notes: Readonly<Record<string, string>>;
}): ReactElement {
  const skillNotes = Object.fromEntries(
    skills.flatMap((skill) => {
      const note = notes[`skill:${skill.name}`];

      return note === undefined ? [] : [[skill.name, note]];
    }),
  );

  return (
    <PluginSection
      className="scroll-mt-header"
      eyebrow={eyebrow}
      heading="What's inside"
      id={INSIDE_ID}
    >
      <Group heading="Skills" id={SKILLS_ID}>
        <SkillRows className="mt-3" notes={skillNotes} skills={skills} />
      </Group>
      {rowsOf(plugin).map((group) => (
        <Group heading={group.heading} key={group.id}>
          <ul className={LIST_CLASS} data-group={group.id}>
            {group.rows.map((row) => (
              <li
                className="flex flex-col gap-0.75 border-edge px-3 py-2.5 not-last:border-b-2 md:gap-1 md:px-4 md:py-3"
                key={row.key}
              >
                <span className={NAME_CLASS}>{row.name}</span>
                {row.text === undefined ? null : (
                  <span className={TEXT_CLASS}>{row.text}</span>
                )}
                {notes[row.noteId] === undefined ? null : (
                  <span
                    className={`${TEXT_CLASS} [&_code]:font-bold`}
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
    </PluginSection>
  );
}
