import type { ReactElement } from "react";
import type { PluginSecurity } from "@/lib/security";
import { SECURITY_PATH } from "@/lib/site";
import { CardCommand, CardLink } from "../opencode/CardParts.tsx";
import { CHIP } from "../opencode/hero-classes.ts";
import { InlineText } from "../opencode/InlineText.tsx";
import { PluginSection } from "../opencode/PluginSections.tsx";

const SECURITY_ID = "security";

const LINK_CLASS = `${CHIP} text-foreground no-underline hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden`;

function linksOf(security: PluginSecurity): { label: string; href: string }[] {
  const { bestPractices } = security;

  return [
    { label: security.repo, href: security.repoUrl },
    { label: "Security policy", href: security.policyUrl },
    ...(security.scorecardUrl === undefined
      ? []
      : [{ label: "OpenSSF Scorecard", href: security.scorecardUrl }]),
    ...(bestPractices === undefined
      ? []
      : [
          { label: "OpenSSF Best Practices", href: bestPractices.url },
          { label: "OpenSSF Baseline", href: bestPractices.baselineUrl },
        ]),
  ];
}

/** What a plugin's project publishes about how it is built and what it does on the visitor's machine. */
export function SecurityPanel({
  security,
  eyebrow,
}: {
  security: PluginSecurity;
  eyebrow: string;
}): ReactElement {
  const { verify, onYourMachine } = security;

  return (
    <PluginSection
      className="scroll-mt-header"
      eyebrow={eyebrow}
      heading={
        verify === undefined
          ? "What this plugin's project publishes."
          : "Built in CI from a tagged commit, and attested."
      }
      id={SECURITY_ID}
    >
      <div className="mt-6 grid items-start gap-8 md:mt-8 md:grid-cols-2">
        <div>
          <ul aria-label="Evidence" className="flex flex-wrap gap-2">
            {linksOf(security).map((link) => (
              <li key={link.label}>
                <a
                  className={LINK_CLASS}
                  href={link.href}
                  rel="noreferrer"
                  target="_blank"
                >
                  {link.label} <span aria-hidden="true">↗</span>
                </a>
              </li>
            ))}
          </ul>
          {security.declared ? null : (
            <p className="mt-5 text-[15px] leading-normal text-muted-foreground md:text-base">
              This project has not published provenance details for this page
              yet.
            </p>
          )}
          {onYourMachine.length === 0 ? null : (
            <>
              <h3 className="mt-7 text-xl">On your machine</h3>
              <ul className="mt-2.5 flex list-disc flex-col gap-2 pl-5 leading-normal [&_code]:font-bold">
                {onYourMachine.map((item) => (
                  <li key={item}>
                    <InlineText text={item} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        {verify === undefined ? null : (
          <div className="flex flex-col gap-3">
            <h3 className="text-xl">Verify a release</h3>
            {verify.commands.map((command) => (
              <CardCommand
                command={command}
                copyLabel="Copy verify command"
                key={command}
              />
            ))}
            {verify.note === undefined ? null : (
              <p className="text-[15px] leading-normal text-muted-foreground">
                <InlineText text={verify.note} />
              </p>
            )}
          </div>
        )}
      </div>
      <div className="mt-8 md:max-w-sm">
        <CardLink href={SECURITY_PATH}>
          The standard every project is held to
        </CardLink>
      </div>
    </PluginSection>
  );
}
