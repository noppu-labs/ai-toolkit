import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PlatformHero } from "./PlatformHero.tsx";

const PROPS = {
  label: "OpenCode",
  title: "Plugins for OpenCode.",
  chip: "OpenCode plugins · noppu-labs",
  tagline: "Run `opencode plugin add` to install.",
  accentClass: "bg-plugin-opencode-permission-reviewer",
} as const;

describe("PlatformHero", () => {
  it("has one h1 with the whole title", async () => {
    await render(<PlatformHero {...PROPS} />);

    const headings = page.getByRole("heading", { level: 1 });
    await expect.element(headings).toHaveTextContent("Plugins for OpenCode.");
    expect(headings.elements()).toHaveLength(1);
  });

  it("highlights the platform label, and only the label", async () => {
    await render(<PlatformHero {...PROPS} />);

    const highlight = page
      .getByRole("heading", { level: 1 })
      .element()
      .querySelector("span");
    expect(highlight?.textContent).toBe("OpenCode");
  });

  it("shows the breadcrumb Home, then the label as the current page", async () => {
    await render(<PlatformHero {...PROPS} />);

    await expect
      .element(page.getByRole("link", { name: "Home" }))
      .toHaveAttribute("href", "/");
    const current = page
      .getByRole("navigation", { name: "Breadcrumb" })
      .element()
      .querySelector("[aria-current]");
    expect(current?.textContent).toBe("OpenCode");
  });

  it("shows the chip and renders backticks in the tagline as code", async () => {
    await render(<PlatformHero {...PROPS} />);

    await expect
      .element(page.getByText("OpenCode plugins · noppu-labs"))
      .toBeVisible();
    await expect
      .element(page.getByText("opencode plugin add", { exact: true }))
      .toBeVisible();
    expect(document.querySelector("p code")?.textContent).toBe(
      "opencode plugin add",
    );
  });
});
