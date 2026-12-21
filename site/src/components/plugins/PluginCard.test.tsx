import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { PluginCardProps } from "./PluginCard.tsx";
import { PluginCard } from "./PluginCard.tsx";

const BASE: PluginCardProps = {
  name: "review",
  href: "/plugins/review",
  version: "0.16.0",
  summary: "Three-stage pull request review.",
  accentClass: "bg-plugin-review",
  platforms: ["claude-code", "skills-cli"],
};

describe("PluginCard", () => {
  it("links the heading to the plugin page", async () => {
    await render(<PluginCard {...BASE} />);

    await expect
      .element(page.getByRole("link", { name: "review" }))
      .toHaveAttribute("href", "/plugins/review");
  });

  it("lists the platform tags under Installs on", async () => {
    await render(<PluginCard {...BASE} />);

    const tags = page.getByRole("list", { name: "Installs on" }).element();
    expect(
      [...tags.querySelectorAll("li")].map((tag) => tag.textContent),
    ).toEqual(["Claude Code", "Other agents (skills CLI)"]);
  });

  it("shows the command line only when a command is given", async () => {
    const { rerender } = await render(<PluginCard {...BASE} />);
    expect(document.body.textContent).not.toContain("npx skills");

    await rerender(<PluginCard {...BASE} command="npx skills add x" />);
    expect(document.body.textContent).toContain("npx skills add x");
  });

  it("joins what is inside with dots and ends with the version", async () => {
    const { container } = await render(
      <PluginCard {...BASE} inside={["6 skills", "1 workflow"]} />,
    );

    expect(container.textContent).toContain("6 skills · 1 workflow · v0.16.0");
  });

  it("shows the version alone when nothing is listed inside", async () => {
    const { container } = await render(<PluginCard {...BASE} />);

    expect(container.textContent).toContain("v0.16.0");
    expect(container.textContent).not.toContain("·");
  });

  it("leaves out the Installs on list when no platform is given", async () => {
    await render(<PluginCard {...BASE} platforms={[]} />);

    expect(document.querySelector('[aria-label="Installs on"]')).toBeNull();
  });
});
