import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { ThemeSync } from "@/components/ThemeSync";
import { LOGO_FACE_SRC } from "@/lib/assets";
import { usePreferencesStore } from "@/stores/usePreferencesStore";
import { resetPreferences } from "@/test/preferences";
import { SiteHeader, type SiteHeaderProps } from "./SiteHeader.tsx";

const PAGES = ["Plugins", "Skills", "Security"] as const;
/** Each page link, the paths that mark it current, and paths that must not. */
const CURRENT_PAGE_CASES: readonly {
  label: string;
  current: readonly string[];
  not: readonly string[];
}[] = [
  {
    label: "Plugins",
    current: ["/plugins", "/plugins/review"],
    not: ["/pluginsx", "/"],
  },
  {
    label: "Skills",
    current: ["/skills", "/skills/deep"],
    not: ["/skillsx", "/"],
  },
  {
    label: "Security",
    current: ["/security", "/security/"],
    not: ["/securityx", "/"],
  },
];

const OPENCODE_LINK = { name: "OpenCode", exact: true } as const;

function renderHeader(props: SiteHeaderProps = {}): void {
  render(
    <>
      <ThemeSync />
      <SiteHeader {...props} />
    </>,
  );
}

const menuButton = page.getByRole("button", { name: /^(Open|Close) menu$/ });
const menu = page.getByRole("dialog", { name: "Menu" });

beforeEach(() => {
  resetPreferences();
  usePreferencesStore.getState().setTheme("light");
});

afterEach(() => {
  resetPreferences();
});

describe("SiteHeader", () => {
  it("links the brand to the home page", async () => {
    renderHeader();

    await expect
      .element(page.getByRole("link", { name: /^AI Toolkit/ }))
      .toHaveAttribute("href", "/");
  });

  it("shows the face mark in the brand link", async () => {
    renderHeader();

    const brand = page.getByRole("link", { name: /^AI Toolkit/ });
    await expect.element(brand).toBeVisible();
    expect(brand.element().querySelector("img")).toHaveAttribute(
      "src",
      LOGO_FACE_SRC,
    );
  });

  it("toggles the theme", async () => {
    renderHeader();

    await page.getByRole("button", { name: "Switch to dark theme" }).click();

    await expect
      .poll(() => document.documentElement.classList.contains("dark"))
      .toBe(true);
  });

  it.each([
    [390, 64],
    [1280, 78],
  ])(
    "is as tall as the sections' scroll margin at %ipx wide",
    async (width, height) => {
      await page.viewport(width, 800);
      renderHeader();
      const header = page.getByRole("banner");
      await expect.element(header).toBeVisible();

      expect(header.element().getBoundingClientRect().height).toBe(height);
      expect(
        getComputedStyle(document.documentElement)
          .getPropertyValue("--header-height")
          .trim(),
      ).toBe(`${height / 16}rem`);
    },
  );
});

describe("SiteHeader on wide screens", () => {
  beforeEach(async () => {
    await page.viewport(1280, 800);
  });

  it("links to each page inline and hides the menu button", async () => {
    renderHeader();

    const nav = page.getByRole("navigation", { name: "Main" });
    await expect.element(nav).toBeVisible();
    const hrefs = PAGES.map((name) =>
      nav
        .getByRole("link", { name, exact: true })
        .element()
        .getAttribute("href"),
    );
    expect(hrefs).toEqual(["/plugins", "/skills", "/security"]);
    expect(nav.getByRole("link").elements()).toHaveLength(3);
    await expect.element(menuButton).not.toBeInTheDocument();
  });

  it("has no OpenCode link: the footer lists the platform pages", async () => {
    renderHeader();

    await expect
      .element(
        page
          .getByRole("navigation", { name: "Main" })
          .getByRole("link", OPENCODE_LINK),
      )
      .not.toBeInTheDocument();
  });

  it.each(
    CURRENT_PAGE_CASES.flatMap(({ label, current, not }) => [
      ...current.map((path): [string, string, "page" | null] => [
        label,
        path,
        "page",
      ]),
      ...not.map((path): [string, string, "page" | null] => [
        label,
        path,
        null,
      ]),
    ]),
  )(
    "sets aria-current on the %s link at %s: %s",
    async (label, currentPath, expected) => {
      renderHeader({ currentPath });

      const link = page
        .getByRole("navigation", { name: "Main" })
        .getByRole("link", { name: label, exact: true });
      await expect.element(link).toBeVisible();
      expect(link.element().getAttribute("aria-current")).toBe(expected);
    },
  );

  it("names the maker under the brand", async () => {
    renderHeader();

    await expect
      .element(page.getByRole("link", { name: "AI Toolkit by Noppu Labs" }))
      .toBeVisible();
  });

  it("links to the GitHub repository with the mark, hidden from screen readers", async () => {
    renderHeader();

    const link = page.getByRole("link", { name: "GitHub" });
    await expect
      .element(link)
      .toHaveAttribute("href", "https://github.com/noppu-labs/ai-toolkit");
    const mark = link.element().querySelector("svg");
    expect(mark).toHaveAttribute("aria-hidden", "true");
    expect(mark).toHaveAttribute("fill", "currentColor");
  });

  it("gives the GitHub link the 3px main-colour shadow", async () => {
    renderHeader();

    const link = page.getByRole("link", { name: "GitHub" });
    await expect.element(link).toBeVisible();
    const shadow = getComputedStyle(link.element()).boxShadow;
    expect(shadow).toContain("3px 3px 0px 0px");
    expect(shadow).not.toContain("4px 4px");
  });

  it("wraps rather than clipping when text-only zoom enlarges the row", async () => {
    await page.viewport(768, 800);
    // Text-only zoom raises rem but leaves the `md` media query matching.
    document.documentElement.style.fontSize = "24px";
    try {
      renderHeader();
      const github = page.getByRole("link", { name: "GitHub" });
      await expect.element(github).toBeVisible();

      expect(
        github.element().getBoundingClientRect().right,
      ).toBeLessThanOrEqual(window.innerWidth);
      const header = page.getByRole("banner").element();
      expect(header.scrollWidth).toBeLessThanOrEqual(header.clientWidth);
    } finally {
      document.documentElement.style.fontSize = "";
      await page.viewport(1280, 800);
    }
  });

  it.each([768, 860])(
    "stays one row, at most 80px tall, at %ipx wide",
    async (width) => {
      await page.viewport(width, 800);
      renderHeader();
      const header = page.getByRole("banner");
      await expect.element(header).toBeVisible();
      await expect
        .element(
          page
            .getByRole("navigation", { name: "Main" })
            .getByRole("link", { name: "Security", exact: true }),
        )
        .toBeVisible();

      expect(
        header.element().getBoundingClientRect().height,
      ).toBeLessThanOrEqual(80);
    },
  );

  it("keeps every control at least 44px tall", async () => {
    renderHeader();
    await expect
      .element(page.getByRole("button", { name: "Switch to dark theme" }))
      .toBeVisible();

    const controls = [
      ...page.getByRole("navigation").getByRole("link").elements(),
      page.getByRole("button", { name: "Switch to dark theme" }).element(),
      page.getByRole("link", { name: "GitHub" }).element(),
    ];
    expect(controls).toHaveLength(5);
    for (const control of controls) {
      expect(control.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    }
  });
});

describe("SiteHeader on phones", () => {
  beforeEach(async () => {
    await page.viewport(390, 844);
  });

  it("fits the brand, theme toggle and menu button in one row", async () => {
    renderHeader();

    await expect.element(menuButton).toBeVisible();
    const brand = page.getByRole("link", { name: "AI Toolkit" });
    const theme = page.getByRole("button", { name: "Switch to dark theme" });
    await expect.element(brand).toBeVisible();
    await expect
      .element(page.getByRole("navigation", { name: "Main" }))
      .not.toBeInTheDocument();
    await expect
      .element(page.getByRole("link", { name: "GitHub" }))
      .not.toBeInTheDocument();

    const tops = [brand, theme, menuButton].map(
      (locator) => locator.element().getBoundingClientRect().top,
    );
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(4);
    for (const control of [theme, menuButton]) {
      expect(control.element().getBoundingClientRect().height).toBe(44);
    }
  });

  it("opens the menu with numbered page links and a GitHub button", async () => {
    renderHeader();

    await expect.element(menuButton).toHaveAttribute("aria-expanded", "false");
    await menuButton.click();

    await expect.element(menu).toBeVisible();
    await expect.element(menuButton).toHaveAttribute("aria-expanded", "true");
    await expect
      .element(menuButton)
      .toHaveAttribute("aria-controls", menu.element().id);
    await expect
      .element(page.getByRole("button", { name: "Close menu" }))
      .toBeVisible();

    const links = menu
      .getByRole("navigation", { name: "Main" })
      .getByRole("link")
      .elements();
    expect(
      links.map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["01Plugins", "/plugins"],
      ["02Skills", "/skills"],
      ["03Security", "/security"],
    ]);
    for (const link of links) {
      expect(link.getBoundingClientRect().height).toBeGreaterThanOrEqual(56);
    }
    await expect
      .element(menu.getByRole("link", { name: "View on GitHub" }))
      .toHaveAttribute("href", "https://github.com/noppu-labs/ai-toolkit");
    // The theme toggle stays in the header.
    expect(menu.getByRole("button").elements()).toHaveLength(0);
  });

  it("drops the menu from under the header, full width", async () => {
    renderHeader();

    await menuButton.click();
    await expect.element(menu).toBeVisible();

    const header = page.getByRole("banner").element().getBoundingClientRect();
    const popup = menu.element().getBoundingClientRect();
    expect(Math.round(popup.top)).toBe(Math.round(header.bottom));
    expect(popup.left).toBe(0);
    expect(popup.width).toBe(window.innerWidth);
  });

  it("closes on Escape and returns focus to the menu button", async () => {
    renderHeader();

    await menuButton.click();
    await expect.element(menu).toBeVisible();
    await userEvent.keyboard("{Escape}");

    await expect.element(menu).not.toBeInTheDocument();
    await expect.element(menuButton).toHaveAttribute("aria-expanded", "false");
    await expect.element(menuButton).toHaveFocus();
  });

  it("closes when a link is followed, leaving focus off the menu button", async () => {
    // A followed link would navigate the test page away.
    const stopNavigation = (event: Event): void => event.preventDefault();
    document.addEventListener("click", stopNavigation);
    renderHeader();

    try {
      await menuButton.click();
      await menu.getByRole("link", { name: /Plugins/ }).click();

      await expect.element(menu).not.toBeInTheDocument();
      await expect.element(menuButton).not.toHaveFocus();
    } finally {
      document.removeEventListener("click", stopNavigation);
    }
  });

  it("closes when the window widens past the menu's breakpoint", async () => {
    renderHeader();

    await menuButton.click();
    await expect.element(menu).toBeVisible();
    await page.viewport(1280, 800);

    await expect.element(menu).not.toBeInTheDocument();
  });

  it("closes on a click outside the menu", async () => {
    renderHeader();

    await menuButton.click();
    await expect.element(menu).toBeVisible();
    await userEvent.click(document.body, { position: { x: 200, y: 700 } });

    await expect.element(menu).not.toBeInTheDocument();
  });

  it("does not lock the page scroll while open", async () => {
    renderHeader();

    await menuButton.click();
    await expect.element(menu).toBeVisible();

    expect(getComputedStyle(document.documentElement).overflow).not.toBe(
      "hidden",
    );
    expect(getComputedStyle(document.body).overflow).not.toBe("hidden");
  });
});
