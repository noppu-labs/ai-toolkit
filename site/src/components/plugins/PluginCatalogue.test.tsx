import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PLATFORM_PARAM, readSearchParam } from "@/lib/url-state";
import { FIXTURE_SITE_PLUGINS } from "@/test/site-plugins";
import { PluginCatalogue } from "./PluginCatalogue.tsx";

const CARDS = FIXTURE_SITE_PLUGINS.map((plugin) => ({
  name: plugin.name,
  href: plugin.path,
  version: plugin.version,
  summary: plugin.summary,
  accentClass: plugin.accentClass,
  platforms: plugin.platforms,
  inside: plugin.inside,
}));

const group = page.getByRole("group", { name: "Filter plugins by agent" });

function chip(label: string): ReturnType<typeof page.getByRole> {
  return group.getByRole("button", { name: new RegExp(`^${label} \\d+$`) });
}

function cardNames(): string[] {
  return [...document.querySelectorAll("article h3")].map(
    (heading) => heading.textContent ?? "",
  );
}

function openAt(search: string): void {
  window.history.replaceState(null, "", `${window.location.pathname}${search}`);
}

beforeEach(() => {
  openAt("");
});

afterEach(() => {
  openAt("");
});

describe("PluginCatalogue", () => {
  it("shows a card per plugin and a chip per platform some plugin has, with counts", async () => {
    await render(<PluginCatalogue cards={CARDS} />);

    expect(cardNames()).toEqual(CARDS.map((card) => card.name));
    const labels = [...group.element().querySelectorAll("button")].map(
      (button) => button.textContent,
    );
    expect(labels).toEqual([
      "All6",
      "Claude Code4",
      "Other agents (skills CLI)4",
      "OpenCode4",
    ]);
    await expect.element(chip("All")).toHaveAttribute("aria-pressed", "true");
    await expect
      .element(page.getByText("Showing 6 of 6 plugins"))
      .toBeVisible();
  });

  it("narrows to a platform, and writes it to the URL by replacing the entry", async () => {
    const entries = window.history.length;
    await render(<PluginCatalogue cards={CARDS} />);

    await chip("OpenCode").click();

    expect(cardNames()).toHaveLength(4);
    expect(readSearchParam(PLATFORM_PARAM)).toBe("opencode");
    expect(window.history.length).toBe(entries);
    await expect
      .element(page.getByText("Showing 4 of 6 plugins"))
      .toBeVisible();
    await expect
      .element(chip("OpenCode"))
      .toHaveAttribute("aria-pressed", "true");
  });

  it("clears the filter and the parameter with All", async () => {
    openAt("?platform=opencode&x=1");
    await render(<PluginCatalogue cards={CARDS} />);
    expect(cardNames()).toHaveLength(4);

    await chip("All").click();

    expect(cardNames()).toHaveLength(6);
    expect(readSearchParam(PLATFORM_PARAM)).toBeNull();
    expect(readSearchParam("x")).toBe("1");
  });

  it.each(["?platform=orca", "?platform=x", "?platform="])(
    "shows every card with All pressed for %s, and has no Orca chip",
    async (search) => {
      openAt(search);
      await render(<PluginCatalogue cards={CARDS} />);

      expect(cardNames()).toHaveLength(6);
      await expect.element(chip("All")).toHaveAttribute("aria-pressed", "true");
      expect(group.element().textContent).not.toContain("Orca");
    },
  );
});
