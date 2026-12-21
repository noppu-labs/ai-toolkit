import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PageIntro } from "./PageIntro.tsx";

describe("PageIntro", () => {
  it("renders one h1 that labels the section, the lede with code, then children", async () => {
    const { container } = await render(
      <PageIntro
        crumbs={[{ label: "Plugins" }]}
        lede="Install with `npx skills`."
        title="All plugins"
      >
        <p>after</p>
      </PageIntro>,
    );

    expect(document.querySelectorAll("h1")).toHaveLength(1);
    await expect
      .element(page.getByRole("region", { name: "All plugins" }))
      .toBeInTheDocument();
    expect(container.querySelector("code")?.textContent).toBe("npx skills");
    expect(container.textContent).toContain("after");
  });
});
