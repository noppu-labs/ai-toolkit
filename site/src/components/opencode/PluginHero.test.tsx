import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { OpenCodePage } from "@/lib/load-opencode";
import { githubRepoUrl, npmPackageUrl } from "@/lib/opencode";
import { REVIEWER_PLUGIN } from "@/test/opencode-plugins";
import { PluginHero } from "./PluginHero.tsx";

const manifest: OpenCodePage = REVIEWER_PLUGIN.page;

async function renderHero(): Promise<void> {
  await render(
    <PluginHero
      accentClass="bg-plugin-opencode-permission-reviewer"
      image={{
        src: manifest.image.src.src,
        width: manifest.image.src.width,
        height: manifest.image.src.height,
        alt: manifest.image.alt,
      }}
      license={REVIEWER_PLUGIN.license}
      name={REVIEWER_PLUGIN.name}
      packageUrl={npmPackageUrl(REVIEWER_PLUGIN.package)}
      repoUrl={githubRepoUrl(REVIEWER_PLUGIN.repo)}
      tagline={manifest.tagline}
      title={manifest.title}
      version={REVIEWER_PLUGIN.version}
    >
      <div />
    </PluginHero>,
  );
}

describe("PluginHero", () => {
  it("asks visitors to star the plugin's own repository", async () => {
    await renderHero();
    const star = page.getByRole("link", { name: "Star on GitHub" });

    await expect.element(star).toBeVisible();
    await expect
      .element(star)
      .toHaveAttribute(
        "href",
        "https://github.com/noppu-labs/opencode-permission-reviewer",
      );
    await expect.element(star).toHaveAttribute("target", "_blank");
  });

  it("links the npm package beside it", async () => {
    await renderHero();

    await expect
      .element(page.getByRole("link", { name: "npm" }))
      .toHaveAttribute(
        "href",
        "https://www.npmjs.com/package/@noppu-labs/opencode-permission-reviewer",
      );
  });
});
