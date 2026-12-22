import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { resolveSecurity } from "@/lib/security";
import type { SitePlugin } from "@/lib/site-plugins";
import { FIXTURE_SITE_PLUGINS } from "@/test/site-plugins";
import { SecurityPanel } from "./SecurityPanel.tsx";

const EYEBROW = "05 / Security";
const REVIEW: SitePlugin | undefined = FIXTURE_SITE_PLUGINS[0];

if (REVIEW === undefined) {
  throw new Error("the fixture plugins are empty");
}

function linksOf(container: HTMLElement): string[] {
  return [...container.querySelectorAll('ul[aria-label="Evidence"] a')].map(
    (link) => link.textContent?.replace(" ↗", "") ?? "",
  );
}

describe("SecurityPanel", () => {
  it("is the security section, with the eyebrow and the id", async () => {
    const { container } = await render(
      <SecurityPanel eyebrow={EYEBROW} security={REVIEW.security} />,
    );

    expect(container.querySelector("section")?.id).toBe("security");
    expect(container.textContent).toContain(EYEBROW);
    await expect
      .element(page.getByRole("heading", { level: 2 }))
      .toHaveTextContent("Built in CI from a tagged commit, and attested.");
  });

  it("links the security page's standard", async () => {
    await render(
      <SecurityPanel eyebrow={EYEBROW} security={REVIEW.security} />,
    );

    await expect
      .element(
        page.getByRole("link", {
          name: "The standard every project is held to",
        }),
      )
      .toHaveAttribute("href", "/security");
  });

  it("offsets the standard link's focus ring with the page background", async () => {
    await render(
      <SecurityPanel eyebrow={EYEBROW} security={REVIEW.security} />,
    );

    await expect
      .element(
        page.getByRole("link", {
          name: "The standard every project is held to",
        }),
      )
      .toHaveClass("focus-visible:ring-offset-background");
  });

  it("links the repo, the policy, Scorecard and Best Practices of an in-repo plugin", async () => {
    const { container } = await render(
      <SecurityPanel eyebrow={EYEBROW} security={REVIEW.security} />,
    );

    expect(linksOf(container)).toEqual([
      REVIEW.security.repo,
      "Security policy",
      "OpenSSF Scorecard",
      "OpenSSF Best Practices",
      "OpenSSF Baseline",
    ]);
    await expect
      .element(page.getByRole("link", { name: /OpenSSF Baseline/ }))
      .toHaveAttribute(
        "href",
        REVIEW.security.bestPractices?.baselineUrl ?? "",
      );
  });

  it("shows the verify command with a copy button, and the on-your-machine items", async () => {
    const { container } = await render(
      <SecurityPanel eyebrow={EYEBROW} security={REVIEW.security} />,
    );

    expect(container.textContent).toContain(
      `gh attestation verify review-${REVIEW.version}.tgz --repo noppu-labs/ai-toolkit`,
    );
    await expect
      .element(page.getByRole("button", { name: "Copy verify command" }))
      .toBeVisible();
    await expect
      .element(
        page.getByRole("heading", { level: 3, name: "Verify a release" }),
      )
      .toBeVisible();
    await expect
      .element(page.getByRole("heading", { level: 3, name: "On your machine" }))
      .toBeVisible();
    expect(container.querySelectorAll("ul:not([aria-label]) li")).toHaveLength(
      REVIEW.security.onYourMachine.length,
    );
  });

  it("shows a declared note under the verify command", async () => {
    await render(
      <SecurityPanel
        eyebrow={EYEBROW}
        security={resolveSecurity("example/plugin", {
          onYourMachine: [],
          verify: { commands: ["npm audit signatures"], note: "Run it twice." },
        })}
      />,
    );

    await expect.element(page.getByText("Run it twice.")).toBeVisible();
  });

  it("gives an undeclared project two links and the not-published line only", async () => {
    const { container } = await render(
      <SecurityPanel
        eyebrow={EYEBROW}
        security={resolveSecurity("example/plugin", undefined)}
      />,
    );

    expect(linksOf(container)).toEqual(["example/plugin", "Security policy"]);
    expect(container.textContent).toContain(
      "This project has not published provenance details for this page yet.",
    );
    expect(container.textContent).not.toContain("Verify a release");
    expect(container.textContent).not.toContain("On your machine");
    await expect
      .element(page.getByRole("heading", { level: 2 }))
      .toHaveTextContent("What this plugin's project publishes.");
  });
});
