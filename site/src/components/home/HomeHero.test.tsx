import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { HomeHeroProps } from "@/lib/home";
import { HomeHero } from "./HomeHero.tsx";

const HERO: HomeHeroProps = {
  lede: "Plugins and skills for Claude Code and OpenCode: code review.",
  platformTags: ["Claude Code", "OpenCode"],
  pluginCount: 7,
  skillCount: 31,
  platformCount: 2,
};

describe("HomeHero", () => {
  it("renders the only level-one heading, naming open-source tooling for coding agents", async () => {
    render(<HomeHero {...HERO} />);

    await expect
      .element(page.getByRole("heading", { level: 1 }))
      .toHaveTextContent("Open-source tooling for coding agents.");
    expect(page.getByRole("heading", { level: 1 }).all()).toHaveLength(1);
  });

  it("shows the open source chip and the lede it is given", async () => {
    render(<HomeHero {...HERO} />);

    await expect
      .element(page.getByText("Open source · Noppu Labs"))
      .toBeVisible();
    await expect.element(page.getByText(HERO.lede)).toBeVisible();
  });

  it("makes no provenance claim in the hero", async () => {
    render(<HomeHero {...HERO} />);

    const text = document.body.textContent ?? "";

    expect(text).not.toMatch(/attest|provenance/i);
  });

  it("lists one tag per platform in use", async () => {
    render(<HomeHero {...HERO} />);

    const list = page.getByRole("list", { name: "Platforms" });
    await expect.element(list).toBeVisible();
    const tags = list.getByRole("listitem");

    expect((await tags.all()).map((tag) => tag.element().textContent)).toEqual([
      "Claude Code",
      "OpenCode",
    ]);
  });

  it("links the calls to action to the plugin and skill catalogues with their counts", async () => {
    render(<HomeHero {...HERO} />);

    await expect
      .element(page.getByRole("link", { name: "Browse 7 plugins →" }))
      .toHaveAttribute("href", "/plugins");
    await expect
      .element(page.getByRole("link", { name: "Browse 31 skills" }))
      .toHaveAttribute("href", "/skills");
  });

  it("captions the mascot with the plugin count and badges the platform count", async () => {
    render(<HomeHero {...HERO} />);

    const mascot = page.getByRole("img", { name: /axolotl/ });
    await expect.element(mascot).toBeVisible();
    await expect
      .element(page.getByText("7 plugins", { exact: true }))
      .toBeVisible();
    await expect.element(page.getByText("2", { exact: true })).toBeVisible();
    await expect
      .element(page.getByText("platforms", { exact: true }))
      .toBeVisible();
  });

  it("uses singular nouns for a count of one", async () => {
    render(
      <HomeHero {...HERO} pluginCount={1} skillCount={1} platformCount={1} />,
    );

    await expect
      .element(page.getByRole("link", { name: "Browse 1 plugin →" }))
      .toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "Browse 1 skill" }))
      .toBeVisible();
    await expect
      .element(page.getByText("platform", { exact: true }))
      .toBeVisible();
  });
});
