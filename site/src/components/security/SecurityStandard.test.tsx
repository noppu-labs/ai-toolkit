import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { GENERIC_VERIFY_COMMAND } from "@/lib/security";
import { SecurityStandard } from "./SecurityStandard.tsx";

describe("SecurityStandard", () => {
  it("shows the six standard cards as h3 headings under the section's h2", async () => {
    await render(<SecurityStandard />);

    await expect
      .element(page.getByRole("heading", { level: 2 }))
      .toHaveTextContent("What a release is held to.");
    const headings = page
      .getByRole("heading", { level: 3 })
      .elements()
      .map((heading) => heading.textContent);
    expect(headings).toEqual([
      "Built in CI, attested",
      "Scored by OpenSSF",
      "Pinned dependencies",
      "Said up front",
      "Report privately",
      "Check it yourself",
    ]);
  });

  it("opens with the eyebrow", async () => {
    const { container } = await render(<SecurityStandard />);

    expect(container.textContent).toContain("01 — The standard");
  });

  it("words each of the five standards as what a project should do, with no em dash past the eyebrow", async () => {
    const { container } = await render(<SecurityStandard />);
    const cards = [...container.querySelectorAll("li")];
    const bodies = cards
      .slice(0, 5)
      .map((card) => card.querySelector("p:last-child")?.textContent ?? "");

    expect(cards).toHaveLength(6);
    expect(bodies).toEqual([
      "A release should be built by the repo's CI from a tagged commit and carry a GitHub build provenance attestation you can verify.",
      "The repo should run the OpenSSF Scorecard and work toward an OpenSSF Best Practices badge, at the Baseline level it can meet.",
      "Lockfiles should be committed and CI actions pinned to a commit, so a release can be rebuilt from what the tag names.",
      "A plugin's page should list what it does locally: hooks it installs, processes it starts, files it writes.",
      "The repo should have a SECURITY.md and accept reports through GitHub private vulnerability reporting.",
    ]);
    for (const element of container.querySelectorAll("h2, h3, li")) {
      expect(element.textContent).not.toContain("\u2014");
    }
  });

  it("shows the generic verify command with a copy button", async () => {
    const { container } = await render(<SecurityStandard />);

    expect(container.textContent).toContain(GENERIC_VERIFY_COMMAND);
    await expect
      .element(page.getByRole("button", { name: "Copy verify command" }))
      .toBeInTheDocument();
  });
});
