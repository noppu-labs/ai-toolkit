import { ChevronRight } from "lucide-react";
import type { ReactElement } from "react";
import { InlineText } from "@/components/opencode/InlineText";
import {
  ROW_LIST_CLASS,
  ROW_NAME_CLASS,
  ROW_TEXT_CLASS,
} from "@/components/row-classes";
import type { CatalogSkill } from "@/lib/catalog";
import { skillPath } from "@/lib/site";
import { cn } from "@/lib/utils";

export function SkillRows({
  skills,
  notes,
  className,
}: {
  skills: readonly CatalogSkill[];
  /** Text to show under a skill's summary, by skill name. */
  notes?: Readonly<Record<string, string>> | undefined;
  className?: string | undefined;
}): ReactElement {
  return (
    <ul className={cn(ROW_LIST_CLASS, className)}>
      {skills.map((skill) => (
        <li className="border-edge not-last:border-b-2" key={skill.name}>
          <a
            className="group/row flex min-h-16 w-full items-center gap-2.5 px-3 py-2.5 text-foreground no-underline outline-hidden hover:bg-secondary-background focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset md:gap-3.5 md:px-4 md:py-3"
            href={skillPath(skill.name)}
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.75 md:gap-1">
              <span
                className={cn(
                  ROW_NAME_CLASS,
                  "underline-offset-3 group-hover/row:underline group-hover/row:decoration-2",
                )}
              >
                {skill.name}
              </span>
              <span className={ROW_TEXT_CLASS}>{skill.summary}</span>
              {notes?.[skill.name] === undefined ? null : (
                <span
                  className={cn(ROW_TEXT_CLASS, "[&_code]:font-bold")}
                  data-note=""
                >
                  <InlineText text={notes[skill.name] ?? ""} />
                </span>
              )}
            </span>
            <ChevronRight
              aria-hidden="true"
              className="size-4.5 shrink-0"
              strokeWidth={2.5}
            />
          </a>
        </li>
      ))}
    </ul>
  );
}
