import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { alsoOn, builtFor, platformCommand } from "@/lib/platform-pages";
import { pluginCardProps } from "@/lib/plugin-card";
import { FIXTURE_SITE_PLUGINS } from "@/test/site-plugins";
import {
  AuthoredSections,
  PlatformCards,
  PlatformOutro,
  PlatformSkills,
} from "./PlatformBlocks.tsx";

const BUILT_FOR = builtFor(FIXTURE_SITE_PLUGINS, "opencode").map((plugin) => ({
  ...pluginCardProps(plugin),
  command: platformCommand(plugin, "opencode"),
}));
const ALSO_ON = alsoOn(FIXTURE_SITE_PLUGINS, "opencode").map(pluginCardProps);

describe("PlatformCards", () => {
  it("shows the eyebrow, the h2, the lede and a card per plugin", async () => {
    await render(
      <PlatformCards
        cards={BUILT_FOR}
        eyebrow="01 — Built for OpenCode"
        heading="Fewer prompts."
        lede="Two plugins."
      />,
    );

    await expect
      .element(page.getByText("01 — Built for OpenCode"))
      .toBeVisible();
    await expect
      .element(page.getByRole("heading", { level: 2 }))
      .toHaveTextContent("Fewer prompts.");
    await expect.element(page.getByText("Two plugins.")).toBeVisible();
    expect(page.getByRole("article").elements()).toHaveLength(BUILT_FOR.length);
  });

  it("shows each install command when the cards carry one", async () => {
    await render(
      <PlatformCards cards={BUILT_FOR} eyebrow="01 — x" heading="Fewer." />,
    );

    for (const card of BUILT_FOR) {
      expect(document.body.textContent).toContain(card.command);
    }
  });

  it("renders nothing without cards", async () => {
    const { container } = await render(
      <PlatformCards cards={[]} eyebrow="01 — x" heading="Fewer." />,
    );

    expect(container.innerHTML).toBe("");
  });

  it("links each also-on card to its plugin page, with no command", async () => {
    await render(
      <PlatformCards cards={ALSO_ON} eyebrow="02 — x" heading="Also." />,
    );

    await expect
      .element(page.getByRole("link", { name: "review" }))
      .toHaveAttribute("href", "/plugins/review");
    expect(document.body.textContent).not.toContain("opencode plugin add");
  });
});

describe("PlatformSkills", () => {
  const SKILLS = [
    { name: "pr-review", plugin: "review" },
    { name: "deep", plugin: "investigate" },
  ];

  it("links each skill to its page", async () => {
    await render(
      <PlatformSkills
        eyebrow="03 — Skills you can load"
        heading="Skills."
        skills={SKILLS}
      />,
    );

    await expect
      .element(page.getByRole("link", { name: "pr-review" }))
      .toHaveAttribute("href", "/skills/pr-review");
    await expect
      .element(page.getByRole("link", { name: "deep" }))
      .toHaveAttribute("href", "/skills/deep");
  });

  it("renders nothing without skills", async () => {
    const { container } = await render(
      <PlatformSkills eyebrow="03 — x" heading="Skills." skills={[]} />,
    );

    expect(container.innerHTML).toBe("");
  });
});

describe("AuthoredSections", () => {
  it("shows each section's heading, when it has one, and its body", async () => {
    await render(
      <AuthoredSections
        sections={[
          { heading: "Why a reviewer.", body: "It answers `ask` prompts." },
          { body: "A section with no heading, only a body." },
        ]}
      />,
    );

    await expect
      .element(page.getByRole("heading", { level: 2 }))
      .toHaveTextContent("Why a reviewer.");
    expect(document.querySelector("code")?.textContent).toBe("ask");
    await expect
      .element(page.getByText("A section with no heading, only a body."))
      .toBeVisible();
  });

  it("renders nothing without sections", async () => {
    const { container } = await render(<AuthoredSections sections={[]} />);

    expect(container.innerHTML).toBe("");
  });
});

describe("PlatformOutro", () => {
  it("links the plugin catalogue", async () => {
    await render(
      <PlatformOutro linkLabel="All plugins" text="Using another agent?" />,
    );

    await expect.element(page.getByText("Using another agent?")).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "All plugins" }))
      .toHaveAttribute("href", "/plugins");
  });
});
