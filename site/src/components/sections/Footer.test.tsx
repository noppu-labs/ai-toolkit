import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { prefersReducedMotionQuery } from "@/lib/scroll";
import { useConsentStore } from "@/stores/useConsentStore";
import { stubMediaQuery } from "@/test/media";
import { Footer } from "./Footer.tsx";

afterEach(() => {
  vi.restoreAllMocks();
  useConsentStore.setState(useConsentStore.getInitialState(), true);
});

describe("Footer", () => {
  it("names the project and links to the repository pages", async () => {
    render(<Footer />);

    await expect
      .element(page.getByText("AI Toolkit by Noppu Labs"))
      .toBeVisible();
    await expect
      .element(
        page.getByText("Open-source tooling for coding agents, by Noppu Labs."),
      )
      .toBeVisible();
    const links = page
      .getByRole("contentinfo")
      .getByRole("link")
      .elements()
      .map((link) => [link.textContent, link.getAttribute("href")]);
    expect(links).toEqual([
      ["Plugins", "/plugins"],
      ["Skills", "/skills"],
      ["Security", "/security"],
      ["Claude Code", "/claude-code"],
      ["OpenCode", "/opencode"],
      ["Orca", "/orca"],
      ["GitHub", "https://github.com/noppu-labs/ai-toolkit"],
      ["License", "https://github.com/noppu-labs/ai-toolkit/blob/main/LICENSE"],
      [
        "Contributing",
        "https://github.com/noppu-labs/ai-toolkit/blob/main/CONTRIBUTING.md",
      ],
      ["Releases", "https://github.com/noppu-labs/ai-toolkit/releases"],
      ["Privacy", "/privacy"],
    ]);
  });

  it("reopens the consent banner from Cookie settings", async () => {
    render(<Footer />);

    await page.getByRole("button", { name: "Cookie settings" }).click();

    expect(useConsentStore.getState().panel).toBe("settings");
  });

  it("sets the maker in a lighter weight than the project name", async () => {
    render(<Footer />);

    const maker = page.getByText("by Noppu Labs", { exact: true });
    await expect.element(maker).toBeVisible();
    const name = maker.element().parentElement;
    expect(name).not.toBeNull();
    const weight = (element: Element): number =>
      Number(getComputedStyle(element).fontWeight);
    expect(weight(maker.element())).toBeLessThan(weight(name as Element));
  });

  it("shows the GitHub mark, hidden from screen readers, in the GitHub link", async () => {
    render(<Footer />);

    const link = page.getByRole("link", { name: "GitHub" });
    await expect.element(link).toBeVisible();
    expect(link.element().querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  it("opens only the external links in a new tab", async () => {
    render(<Footer />);

    const opencode = page.getByRole("link", { name: "OpenCode" });
    await expect.element(opencode).toBeVisible();
    expect(opencode.element()).not.toHaveAttribute("target");
    expect(opencode.element()).not.toHaveAttribute("rel");
    await expect
      .element(page.getByRole("link", { name: "GitHub" }))
      .toHaveAttribute("target", "_blank");
  });

  it("groups the links under Browse, Platforms and Project", async () => {
    render(<Footer />);
    await expect
      .element(page.getByText("Browse", { exact: true }))
      .toBeVisible();

    const groups = page
      .getByRole("contentinfo")
      .getByRole("list")
      .elements()
      .map((list) => [
        list.getAttribute("aria-labelledby"),
        [...list.querySelectorAll("a, button")].map((item) => item.textContent),
      ]);
    expect(groups).toEqual([
      ["footer-browse", ["Plugins", "Skills", "Security"]],
      ["footer-platforms", ["Claude Code", "OpenCode", "Orca"]],
      [
        "footer-project",
        [
          "GitHub",
          "License",
          "Contributing",
          "Releases",
          "Privacy",
          "Cookie settings",
        ],
      ],
    ]);
    expect(
      page
        .getByRole("contentinfo")
        .getByText(/^(Browse|Platforms|Project)$/)
        .elements()
        .map((heading) => heading.textContent),
    ).toEqual(["Browse", "Platforms", "Project"]);
  });

  it("gives every link and button a touch target of at least 44px on phones", async () => {
    await page.viewport(390, 844);
    render(<Footer />);
    await expect
      .element(page.getByText("Browse", { exact: true }))
      .toBeVisible();

    const items = page
      .getByRole("contentinfo")
      .getByRole("listitem")
      .elements()
      .map((item) => item.firstElementChild?.getBoundingClientRect());
    expect(items).toHaveLength(12);
    for (const box of items) {
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    for (const box of items) {
      expect(box?.right ?? 0).toBeLessThanOrEqual(390);
    }
  });

  it("goes back to the top and moves focus to the main content", async () => {
    await page.viewport(390, 844);
    const scrollTo = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => undefined);
    render(
      <>
        {/* biome-ignore lint/correctness/useUniqueElementIds: stands in for the skip link's target. */}
        <main id="main" tabIndex={-1} />
        <Footer />
      </>,
    );

    await page.getByRole("button", { name: "Back to top" }).click();

    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({
      top: 0,
      behavior: "smooth",
    });
    await expect.element(page.getByRole("main")).toHaveFocus();
  });

  it("jumps without animating when the visitor prefers less motion", async () => {
    await page.viewport(390, 844);
    stubMediaQuery(prefersReducedMotionQuery, true);
    const scrollTo = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => undefined);
    render(<Footer />);

    await page.getByRole("button", { name: "Back to top" }).click();

    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({
      top: 0,
      behavior: "instant",
    });
  });

  it("leaves “Back to top” to phones", async () => {
    await page.viewport(1280, 800);
    render(<Footer />);

    await expect
      .element(page.getByRole("link", { name: "GitHub" }))
      .toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Back to top" }))
      .not.toBeInTheDocument();
  });
});
