import type { ReactElement } from "react";
import { makeEyebrow } from "@/lib/eyebrows";
import { GENERIC_VERIFY_COMMAND } from "@/lib/security";
import { CardCommand } from "../plugins/CardParts.tsx";
import { PluginSection } from "../plugins/PluginSections.tsx";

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
  "flex flex-col gap-3 rounded-xl border-3 border-edge bg-secondary-background p-5 shadow-[5px_5px_0_0_var(--shadow-color)] md:p-6 md:shadow-shadow-lg";

function Label({ children }: { children: string }): ReactElement {
  return (
    <p className="font-mono text-xs font-bold tracking-[0.08em] uppercase">
      {children}
    </p>
  );
}

/** What a project is held to, as six cards. Each says what the standard asks, and none says every project meets it. */
export function SecurityStandard(): ReactElement {
  return (
    <PluginSection
      eyebrow={makeEyebrow(1, "The standard")}
      heading="What a release is held to."
    >
      <ul className="mt-6 grid gap-4 md:mt-8 md:grid-cols-2 md:gap-6 lg:grid-cols-3">
        {STANDARDS.map((standard) => (
          <li className={CARD} key={standard.label}>
            <Label>{standard.label}</Label>
            <h3 className="text-2xl leading-[1.1]">{standard.title}</h3>
            <p className="leading-normal">{standard.body}</p>
          </li>
        ))}
        <li className={CARD}>
          <Label>verify</Label>
          <h3 className="text-2xl leading-[1.1]">Check it yourself</h3>
          <CardCommand
            command={GENERIC_VERIFY_COMMAND}
            copyLabel="Copy verify command"
          />
        </li>
      </ul>
    </PluginSection>
  );
}
