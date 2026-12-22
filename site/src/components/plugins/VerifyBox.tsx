import type { ReactElement } from "react";
import { CommandLine } from "@/components/CommandText";
import { CopyButton } from "@/components/CopyButton";
import { cn } from "@/lib/utils";
import { COPY_BUTTON } from "./copy-button-classes.ts";
import { InlineText } from "./InlineText.tsx";

/** A plugin's verify commands in the dark terminal box, under a header bar with one Copy button for all of them. */
export function VerifyBox({
  commands,
  note,
}: {
  commands: readonly string[];
  /** Under the box. */
  note?: string | undefined;
}): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="overflow-hidden rounded-xl border-3 border-edge bg-terminal shadow-shadow-lg">
        <div className="flex items-center justify-between gap-2 border-b-3 border-edge bg-white px-3.5 py-2 text-black">
          <h3 className="text-base">Verify a release</h3>
          {/* The ring is black in both themes: the dark theme's light ring would vanish on the white bar. */}
          <CopyButton
            aria-label={
              commands.length > 1
                ? "Copy verify commands"
                : "Copy verify command"
            }
            className={cn(
              COPY_BUTTON,
              "h-11 focus-visible:ring-black focus-visible:ring-offset-white md:h-10 md:px-3",
            )}
            content={commands.join("\n")}
            copiedLabel="Copied!"
            label="Copy"
          />
        </div>
        {/* The ring is inset and follows the box's lower corners, so the box does not clip it. */}
        <ol
          aria-label="Verify commands"
          className="flex flex-col gap-2 overflow-x-auto rounded-b-[calc(var(--radius-xl)-3px)] px-3 py-2 text-[12.5px] leading-[1.55] text-terminal-foreground focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-hidden focus-visible:ring-inset md:px-3.5 md:py-2.5 md:text-sm md:leading-[1.6]"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scroll region must take focus so the keyboard can scroll it
          tabIndex={0}
        >
          {commands.map((command) => (
            <li key={command}>
              <CommandLine command={command} />
            </li>
          ))}
        </ol>
      </div>
      {note === undefined ? null : (
        <p className="text-[15px] leading-normal text-muted-foreground">
          <InlineText text={note} />
        </p>
      )}
    </div>
  );
}
