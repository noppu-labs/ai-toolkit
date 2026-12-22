import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { platformsWithPages } from "@/lib/platforms";
import { MoreForPlatforms } from "./MoreForPlatforms.tsx";

function linksOf(container: HTMLElement): (string | null)[][] {
  return [...container.querySelectorAll("nav a")].map((link) => [
    link.textContent,
    link.getAttribute("href"),
  ]);
}

describe("MoreForPlatforms", () => {
  it("links each platform's page, then all plugins, in a labelled nav", async () => {
    const { container } = await render(
      <MoreForPlatforms platforms={platformsWithPages(["opencode"])} />,
    );

    await expect
      .element(page.getByRole("navigation", { name: "More plugins" }))
      .toBeVisible();
    expect(linksOf(container)).toEqual([
      ["More for OpenCode", "/opencode"],
      ["All plugins", "/plugins"],
    ]);
  });

  it("offsets each link's focus ring with the page background", async () => {
    const { container } = await render(
      <MoreForPlatforms platforms={platformsWithPages(["opencode"])} />,
    );

    const links = container.querySelectorAll("nav a");
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link.classList).toContain("focus-visible:ring-offset-background");
    }
  });

  it("links only all plugins when no platform has a page", async () => {
    const { container } = await render(<MoreForPlatforms platforms={[]} />);

    expect(linksOf(container)).toEqual([["All plugins", "/plugins"]]);
  });
});
