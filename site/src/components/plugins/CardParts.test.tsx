import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { CardLink } from "./CardParts.tsx";

const ON_BACKGROUND = "focus-visible:ring-offset-background";
const ON_SECONDARY = "focus-visible:ring-offset-secondary-background";

describe("CardLink", () => {
  it("offsets its focus ring with the secondary background by default", async () => {
    await render(<CardLink href="/plugins">All plugins</CardLink>);

    const link = page.getByRole("link", { name: "All plugins" });
    await expect.element(link).toHaveClass(ON_SECONDARY);
    await expect.element(link).not.toHaveClass(ON_BACKGROUND);
  });

  it("offsets its focus ring with the background when told to", async () => {
    await render(
      <CardLink href="/plugins" offset="background">
        All plugins
      </CardLink>,
    );

    const link = page.getByRole("link", { name: "All plugins" });
    await expect.element(link).toHaveClass(ON_BACKGROUND);
    await expect.element(link).not.toHaveClass(ON_SECONDARY);
  });
});
