import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { securityRows } from "@/lib/security";
import { pluginSecurityPath } from "@/lib/site";
import { FIXTURE_SITE_PLUGINS } from "@/test/site-plugins";
import { SecurityProjects } from "./SecurityProjects.tsx";

const ROWS = securityRows(FIXTURE_SITE_PLUGINS);

describe("SecurityProjects", () => {
  it("is a captioned table with a row per repo", async () => {
    await render(<SecurityProjects rows={ROWS} />);

    await expect
      .element(
        page.getByRole("table", { name: "Where each plugin's evidence lives" }),
      )
      .toBeInTheDocument();
    const rows = page.getByRole("row").elements();
    expect(rows).toHaveLength(ROWS.length + 1);
  });

  it("names its scroll region apart from the table", async () => {
    await render(<SecurityProjects rows={ROWS} />);

    await expect
      .element(page.getByRole("region", { name: "Scrollable table" }))
      .toBeInTheDocument();
    await expect
      .element(
        page.getByRole("table", { name: "Where each plugin's evidence lives" }),
      )
      .toBeInTheDocument();
  });

  it("links the repo, each plugin, the evidence and the plugin's panel", async () => {
    const { container } = await render(<SecurityProjects rows={ROWS} />);
    const first = container.querySelectorAll("tbody tr")[0];
    const hrefs = [...(first?.querySelectorAll("a") ?? [])].map((link) =>
      link.getAttribute("href"),
    );

    expect(hrefs).toEqual([
      "https://github.com/noppu-labs/ai-toolkit",
      "/plugins/review",
      "/plugins/investigate",
      "/plugins/laravel",
      "/plugins/inertia-react",
      "https://scorecard.dev/viewer/?uri=github.com/noppu-labs/ai-toolkit",
      "https://www.bestpractices.dev/projects/13473",
      "/plugins/review#security",
      "/plugins/investigate#security",
      "/plugins/laravel#security",
      "/plugins/inertia-react#security",
    ]);
    expect(first?.textContent).toContain("13473");
  });

  it("says Not published for missing evidence, and still links the plugin's panel", async () => {
    const { container } = await render(<SecurityProjects rows={ROWS} />);
    const second = container.querySelectorAll("tbody tr")[1];

    expect(second?.textContent?.match(/Not published/g)).toHaveLength(2);
    expect(
      [...(second?.querySelectorAll('a[href*="#"]') ?? [])].map((link) =>
        link.getAttribute("href"),
      ),
    ).toEqual([pluginSecurityPath("opencode-permission-reviewer")]);
  });
});
