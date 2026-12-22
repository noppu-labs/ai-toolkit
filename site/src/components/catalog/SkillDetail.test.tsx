import { beforeEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { catalogSkills } from "@/lib/catalog";
import { FIXTURE_CATALOG } from "@/test/fixture-catalog";
import { resetPreferences } from "@/test/preferences";
import { SkillDetailBody } from "./SkillDetail.tsx";

const [skill] = catalogSkills(FIXTURE_CATALOG.plugins);

if (skill === undefined) {
  throw new Error("the fixture catalog has no skills");
}

describe("SkillDetailBody", () => {
  beforeEach(resetPreferences);

  it.each([
    { surface: "pane", offset: "background" },
    { surface: "sheet", offset: "secondary-background" },
  ] as const)(
    "offsets both page links' focus rings with the $surface's surface",
    async ({ surface, offset }) => {
      await render(
        <SkillDetailBody skill={skill} surface={surface} pageLink />,
      );

      await expect
        .element(page.getByRole("link", { name: `Part of ${skill.plugin}` }))
        .toHaveClass(`focus-visible:ring-offset-${offset}`);
      await expect
        .element(
          page.getByRole("link", {
            name: `Read the full skill of ${skill.name}`,
          }),
        )
        .toHaveClass(`focus-visible:ring-offset-${offset}`);
    },
  );

  it("gives the install commands' Copy buttons a focus ring that shows on the dark box", async () => {
    await render(<SkillDetailBody skill={skill} surface="pane" />);

    const buttons = page
      .getByRole("listitem")
      .getByRole("button", { name: /^Copy / })
      .elements();

    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) {
      expect(button.classList).toContain("focus-visible:ring-white");
      expect(button.classList).not.toContain("focus-visible:ring-ring");
    }
  });
});
