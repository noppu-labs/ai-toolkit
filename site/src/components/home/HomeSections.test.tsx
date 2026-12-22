import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { PluginCardProps } from "@/components/plugins/PluginCard";
import type { HomeSkillRow, PlatformCardProps } from "@/lib/home";
import { HomeSections } from "./HomeSections.tsx";

const PLUGINS: PluginCardProps[] = [
  {
    name: "review",
    href: "/plugins/review",
    version: "0.16.0",
    summary: "Review a pull request in stages.",
    accentClass: "bg-plugin-review",
    platforms: ["claude-code", "opencode"],
  },
  {
    name: "investigate",
    href: "/plugins/investigate",
    version: "0.3.1",
    summary: "Investigate code twice.",
    accentClass: "bg-plugin-investigate",
    platforms: ["claude-code"],
  },
];
const SKILLS: HomeSkillRow[] = [
  {
    name: "pr-review",
    summary: "Three-stage review of a PR or a stack",
    href: "/skills/pr-review",
    plugin: "review",
  },
  {
    name: "deep",
    summary: "Two-pass investigation of a module",
    href: "/skills/deep",
    plugin: "investigate",
  },
];
const PLATFORMS: PlatformCardProps[] = [
  {
    id: "opencode",
    label: "OpenCode",
    href: "/opencode",
    line: "Unattended runs with a permission reviewer.",
    logo: "/platforms/opencode.svg",
  },
  {
    id: "orca",
    label: "Orca",
    href: "/orca",
    line: "PHP in the editor.",
    logo: "/platforms/orca.svg",
  },
  {
    id: "skills-cli",
    label: "skills CLI",
    href: "/skills-cli",
    line: "Any agent that reads skills.",
  },
];

function renderSections(): void {
  render(
    <HomeSections
      platforms={PLATFORMS}
      pluginCount={7}
      plugins={PLUGINS}
      skillCount={31}
      skills={SKILLS}
    />,
  );
}

describe("HomeSections", () => {
  it("numbers the three sections and labels each by its heading", async () => {
    renderSections();

    const eyebrows = ["01 / Plugins", "02 / Skills", "03 / Platforms"];
    await Promise.all(
      eyebrows.map((eyebrow) =>
        expect.element(page.getByText(eyebrow)).toBeVisible(),
      ),
    );
    expect(page.getByRole("region").elements()).toHaveLength(3);
  });

  it("shows a card per featured plugin and links the catalogue with the plugin count", async () => {
    renderSections();

    await expect
      .element(page.getByRole("link", { name: "review" }))
      .toHaveAttribute("href", "/plugins/review");
    await expect
      .element(page.getByRole("link", { name: "investigate", exact: true }))
      .toHaveAttribute("href", "/plugins/investigate");
    await expect
      .element(page.getByRole("link", { name: "All 7 plugins" }))
      .toHaveAttribute("href", "/plugins");
  });

  it("counts the skills in its heading and lists the featured ones with their plugin", async () => {
    renderSections();

    await expect
      .element(page.getByRole("heading", { name: "31 skills, one catalogue." }))
      .toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "pr-review" }))
      .toHaveAttribute("href", "/skills/pr-review");
    await expect
      .element(page.getByText("Two-pass investigation of a module"))
      .toBeVisible();
    const tags = page
      .getByRole("list", { name: "Featured skills" })
      .getByText(/^(review|investigate)$/);
    expect(tags.elements().map((tag) => tag.textContent)).toEqual([
      "review",
      "investigate",
    ]);
    await expect
      .element(page.getByRole("link", { name: "Browse skills" }))
      .toHaveAttribute("href", "/skills");
  });

  it("starts every featured skill's summary at the same left edge, under its name", async () => {
    renderSections();

    const list = page.getByRole("list", { name: "Featured skills" });
    await expect.element(list).toBeVisible();
    const rows = [...list.element().querySelectorAll("li")];
    const lefts = rows.map((row) => {
      const name = row.querySelector("a")?.getBoundingClientRect();
      const summary = row
        .querySelector("[data-summary]")
        ?.getBoundingClientRect();
      if (name === undefined || summary === undefined) {
        throw new Error("a featured skill has no name link or summary");
      }
      expect(summary.top).toBeGreaterThanOrEqual(name.bottom);

      return summary.left;
    });

    expect(lefts.length).toBeGreaterThan(1);
    expect(new Set(lefts).size).toBe(1);
  });

  it("shows one card per platform, the logo beside the title when it has one", async () => {
    renderSections();

    const opencode = page.getByRole("link", { name: /^OpenCode/ });
    await expect.element(opencode).toHaveAttribute("href", "/opencode");
    const logo = opencode.element().querySelector("img");
    expect(logo?.getAttribute("src")).toBe("/platforms/opencode.svg");
    expect(logo?.getAttribute("alt")).toBe("");
    expect(logo?.getAttribute("width")).toBe("24");
    expect(logo?.getAttribute("height")).toBe("30");
    await expect
      .element(page.getByText("Unattended runs with a permission reviewer."))
      .toBeVisible();
    const orca = page.getByRole("link", { name: /^Orca/ });
    expect(orca.element().querySelector("img")?.getAttribute("src")).toBe(
      "/platforms/orca.svg",
    );
    const skillsCli = page.getByRole("link", { name: /^skills CLI/ });
    expect(skillsCli.element().querySelector("img")).toBeNull();
    await expect.element(page.getByText(/^Guide/).first()).toBeVisible();
  });

  it("ends with the security strip, in generic words, linking /security", async () => {
    renderSections();

    const strip = page.getByRole("link", {
      name: /Every project is held to one standard: reviewed, tested and scanned before it ships\./,
    });
    await expect.element(strip).toHaveAttribute("href", "/security");
    const text: string = strip.element().textContent;

    expect(text).toMatch(/^Security/);
    expect(text).toContain("How we check our work →");
    expect(strip.element().querySelector("svg")).not.toBeNull();
    expect(text).not.toMatch(/OpenSSF|Sonar|Scorecard|attest/i);
  });
});
