import type { ReactElement, ReactNode } from "react";
import { SECTION_H2 } from "./hero-classes.ts";

/** A section's eyebrow and `h2`; `headingId` is what the section's `aria-labelledby` names. */
export function SectionHeader({
  eyebrow,
  heading,
  headingId,
}: {
  eyebrow: string;
  heading: ReactNode;
  headingId: string;
}): ReactElement {
  return (
    <>
      <p
        className="font-mono text-xs font-bold tracking-[0.08em] uppercase md:text-sm"
        data-eyebrow=""
      >
        {eyebrow}
      </p>
      <h2 className={SECTION_H2} id={headingId}>
        {heading}
      </h2>
    </>
  );
}
