import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { SitePlugin } from "@/lib/site-plugins";
import { FIXTURE_SITE_PLUGINS } from "@/test/site-plugins";
import { PluginHero } from "./PluginHero.tsx";

const IN_REPO: SitePlugin | undefined = FIXTURE_SITE_PLUGINS.find(
  (plugin) => plugin.name === "review",
);
const SYNCED: SitePlugin | undefined = FIXTURE_SITE_PLUGINS.find(
  (plugin) => plugin.name === "opencode-permission-reviewer",
);
const IMAGE = { src: "/hero.png", width: 1280, height: 640, alt: "A diagram" };

if (IN_REPO === undefined || SYNCED === undefined) {
  throw new Error("the fixture plugins lost a plugin");
}

function renderHero(
  plugin: SitePlugin,
  withImage: boolean,
): ReturnType<typeof render> {
  return render(
    <PluginHero
      image={withImage ? IMAGE : undefined}
      plugin={plugin}
      tagline="The tagline."
    >
      <p>install box</p>
    </PluginHero>,
  );
}

describe("PluginHero", () => {
  it("names the plugin in the page's only h1", async () => {
    await renderHero(IN_REPO, false);

    await expect
      .element(page.getByRole("heading", { level: 1 }))
      .toHaveTextContent(IN_REPO.title);
    expect(document.querySelectorAll("h1")).toHaveLength(1);
  });

  it("leads back through Home and Plugins, and marks the plugin's name as current", async () => {
    await renderHero(IN_REPO, false);

    await expect
      .element(page.getByRole("link", { name: "Home" }))
      .toHaveAttribute("href", "/");
    await expect
      .element(page.getByRole("link", { name: "Plugins" }))
      .toHaveAttribute("href", "/plugins");
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
    const current = breadcrumb.element().querySelector('[aria-current="page"]');
    expect(current?.textContent).toBe(IN_REPO.name);
  });

  it("lists the version, the license, then the plugin's chips", async () => {
    const { container } = await renderHero(IN_REPO, false);

    const chips = [
      ...container.querySelectorAll("ul[aria-label='Details'] > li"),
    ].map((chip) => chip.textContent);
    expect(chips).toEqual([
      `v${IN_REPO.version}`,
      IN_REPO.license,
      ...IN_REPO.chips,
    ]);
  });

  it("names the platforms the plugin runs on", async () => {
    const { container } = await renderHero(IN_REPO, false);

    const tags = [
      ...container.querySelectorAll("ul[aria-label='Runs on'] > li"),
    ].map((tag) => tag.textContent);
    expect(tags).toEqual([
      "Claude Code",
      "Other agents (skills CLI)",
      "OpenCode",
    ]);
  });

  it("links an in-repo plugin's source and shows no image", async () => {
    const { container } = await renderHero(IN_REPO, false);

    await expect
      .element(page.getByRole("link", { name: /Source on GitHub/ }))
      .toHaveAttribute("href", IN_REPO.sourceUrl);
    expect(
      page.getByRole("link", { name: /Star on GitHub/ }).elements(),
    ).toHaveLength(0);
    expect(container.querySelector("img")).toBeNull();
  });

  it("asks visitors to star a synced plugin's own repository, beside its image", async () => {
    const { container } = await renderHero(SYNCED, true);

    const star = page.getByRole("link", { name: /Star on GitHub/ });
    await expect.element(star).toHaveAttribute("href", SYNCED.sourceUrl);
    await expect.element(star).toHaveAttribute("target", "_blank");
    expect(container.querySelector("img")?.getAttribute("alt")).toBe(
      "A diagram",
    );
  });

  it("links the npm package only when the plugin has one", async () => {
    await renderHero(SYNCED, true);
    await expect
      .element(page.getByRole("link", { name: /npm/ }))
      .toHaveAttribute(
        "href",
        `https://www.npmjs.com/package/${SYNCED.packageName}`,
      );
  });

  it("leaves the npm link out when the plugin has no package", async () => {
    const laravel: SitePlugin | undefined = FIXTURE_SITE_PLUGINS.find(
      (plugin) => plugin.name === "laravel",
    );
    if (laravel === undefined) {
      throw new Error("the fixture plugins lost laravel");
    }
    await renderHero(laravel, false);

    expect(page.getByRole("link", { name: /npm/ }).elements()).toHaveLength(0);
  });

  it("renders its children", async () => {
    await renderHero(IN_REPO, false);

    await expect.element(page.getByText("install box")).toBeVisible();
  });
});
