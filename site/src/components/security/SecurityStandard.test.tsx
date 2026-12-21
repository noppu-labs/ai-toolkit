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

  it("phrases each card as a standard, never as a claim about every listed project", async () => {
    const { container } = await render(<SecurityStandard />);
    const text = [...container.querySelectorAll("li")]
      .map((card) => card.textContent)
      .join(" ");

    expect(text).toContain("OpenSSF Scorecard");
    expect(text).toContain("Best Practices");
    expect(text).not.toContain("\u2014");
    expect(text).not.toMatch(/\bevery\b/i);
  });

  it("shows the generic verify command with a copy button", async () => {
    const { container } = await render(<SecurityStandard />);

    expect(container.textContent).toContain(GENERIC_VERIFY_COMMAND);
    await expect
      .element(page.getByRole("button", { name: "Copy verify command" }))
      .toBeInTheDocument();
  });
});
