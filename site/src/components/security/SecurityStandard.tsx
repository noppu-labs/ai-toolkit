import type { ReactElement } from "react";
import { CommandLine } from "@/components/CommandText";
import { CopyButton } from "@/components/CopyButton";
import { makeEyebrow } from "@/lib/eyebrows";
import { GENERIC_VERIFY_COMMAND } from "@/lib/security";
import { cn } from "@/lib/utils";
import {
  COPY_BUTTON,
  COPY_RING_ON_TERMINAL,
} from "../plugins/copy-button-classes.ts";
import { CARD_TAG } from "../plugins/hero-classes.ts";
import { PluginSection } from "../plugins/PluginSections.tsx";
import { SECURITY_ACCENT } from "./accent.ts";

interface Standard {
  label: string;
  title: string;
  body: string;
}

const STANDARDS: readonly Standard[] = [
  {
    label: "provenance",
    title: "Built in CI, attested",
    body: "A release should be built by the repo's CI from a tagged commit and carry a GitHub build provenance attestation you can verify.",
  },
  {
    label: "scorecard",
    title: "Scored by OpenSSF",
    body: "The repo should run the OpenSSF Scorecard and work toward an OpenSSF Best Practices badge, at the Baseline level it can meet.",
  },
  {
    label: "pinned",
    title: "Pinned dependencies",
    body: "Lockfiles should be committed and CI actions pinned to a commit, so a release can be rebuilt from what the tag names.",
  },
  {
    label: "on your machine",
    title: "Said up front",
    body: "A plugin's page should list what it does locally: hooks it installs, processes it starts, files it writes.",
  },
  {
    label: "reporting",
    title: "Report privately",
    body: "The repo should have a SECURITY.md and accept reports through GitHub private vulnerability reporting.",
  },
];

const CARD =
  "flex flex-col items-start gap-3 rounded-xl border-3 border-edge p-5 shadow-[5px_5px_0_0_var(--shadow-color)] md:p-6 md:shadow-shadow-lg";

function Tag({ children }: { children: string }): ReactElement {
  return (
    <p className={cn(CARD_TAG, SECURITY_ACCENT)} data-tag="">
      {children}
    </p>
  );
}

/** The last card is something to do, not a standard, so it is a dark terminal card. The green border sets it apart in the dark theme, where every card is dark. */
function VerifyCard(): ReactElement {
  return (
    <li
      className={cn(
        CARD,
        "bg-terminal text-terminal-foreground dark:border-plugin-investigate",
      )}
    >
      <Tag>verify</Tag>
      <h3 className="text-2xl leading-[1.1]">Check it yourself</h3>
      <CommandLine
        className="text-[13px] leading-[1.6] md:text-sm"
        command={GENERIC_VERIFY_COMMAND}
        markerClassName="text-plugin-investigate"
      />
      <CopyButton
        aria-label="Copy verify command"
        className={cn(
          COPY_BUTTON,
          COPY_RING_ON_TERMINAL,
          "mt-auto h-11 md:h-10 md:px-3",
        )}
        content={GENERIC_VERIFY_COMMAND}
        copiedLabel="Copied!"
        label="Copy"
      />
    </li>
  );
}

/** What a project is held to, as five cards, and a sixth to check a release. Each card says what the standard asks, and none says every project meets it. */
export function SecurityStandard(): ReactElement {
  return (
    <PluginSection
      eyebrow={makeEyebrow(1, "The standard")}
      heading="What a release is held to."
    >
      <ul className="mt-6 grid gap-4 md:mt-8 md:grid-cols-2 md:gap-6 lg:grid-cols-3">
        {STANDARDS.map((standard) => (
          <li
            className={cn(CARD, "bg-secondary-background")}
            key={standard.label}
          >
            <Tag>{standard.label}</Tag>
            <h3 className="text-2xl leading-[1.1]">{standard.title}</h3>
            <p className="leading-normal text-muted-foreground">
              {standard.body}
            </p>
          </li>
        ))}
        <VerifyCard />
      </ul>
    </PluginSection>
  );
}
