import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { resetPreferences } from "@/test/preferences";
import type { InstallHost } from "../../lib/install-methods.ts";
import { usePreferencesStore } from "../../stores/usePreferencesStore.ts";
import { InstallBox } from "./InstallBox.tsx";

const PLUGIN = "opencode-permission-reviewer";
const V2_COMMAND =
  "opencode plugin add @noppu-labs/opencode-permission-reviewer";
const V1_COMMAND =
  "bunx @noppu-labs/opencode-permission-reviewer init --host auto --npm --tui --yes";

const TWO_HOSTS: InstallHost[] = [
  { platform: "opencode", label: "OpenCode V2", commands: [V2_COMMAND] },
  {
    platform: "opencode",
    label: "OpenCode V1",
    commands: [V1_COMMAND],
    note: "On V1, `opencode plugin` misses the TUI overlay.",
  },
];

const CLAUDE_COMMAND = "/plugin install review@ai-toolkit";
const PACKAGE_COMMAND = "opencode plugin add @noppu-labs/opencode-review";

const MIXED_HOSTS: InstallHost[] = [
  { platform: "claude-code", label: "Claude Code", commands: [CLAUDE_COMMAND] },
  { platform: "opencode", label: "OpenCode", commands: [PACKAGE_COMMAND] },
];

const ACCENT = "bg-plugin-opencode-permission-reviewer";

function mockClipboard(): ReturnType<typeof vi.fn> {
  return vi
    .spyOn(navigator.clipboard, "writeText")
    .mockResolvedValue(undefined);
}

beforeEach(() => {
  resetPreferences();
});

afterEach(() => {
  resetPreferences();
  vi.restoreAllMocks();
});

describe("InstallBox", () => {
  it("gives its Copy button a focus ring that shows on the dark box in both themes", async () => {
    await render(
      <InstallBox
        accentClass={ACCENT}
        hosts={TWO_HOSTS.slice(0, 1)}
        plugin={PLUGIN}
      />,
    );

    const button = page.getByRole("button", { name: /^Copy the / });
    await expect.element(button).toHaveClass("focus-visible:ring-white");
    await expect.element(button).not.toHaveClass("focus-visible:ring-ring");
  });

  it("shows a single host's command with no tabs", async () => {
    const { container } = await render(
      <InstallBox
        accentClass={ACCENT}
        hosts={[
          {
            platform: "opencode",
            label: "OpenCode V2",
            commands: [V2_COMMAND],
          },
        ]}
        plugin={PLUGIN}
      />,
    );

    expect(container.querySelector('[role="tablist"]')).toBeNull();
    await expect
      .element(page.getByText(V2_COMMAND, { exact: true }))
      .toBeVisible();
    await expect
      .element(
        page.getByRole("button", {
          name: `Copy the OpenCode V2 install command for ${PLUGIN}`,
          exact: true,
        }),
      )
      .toBeVisible();
  });

  it("gives two hosts a tab each, with the first selected", async () => {
    await render(
      <InstallBox accentClass={ACCENT} hosts={TWO_HOSTS} plugin={PLUGIN} />,
    );

    await expect.element(page.getByRole("tablist")).toBeVisible();
    await expect
      .element(page.getByRole("tab", { name: "OpenCode V2" }))
      .toHaveAttribute("aria-selected", "true");
    await expect
      .element(page.getByRole("tab", { name: "OpenCode V1" }))
      .toHaveAttribute("aria-selected", "false");
  });

  it("keeps the other host's command in the page, hidden until its tab is chosen", async () => {
    await render(
      <InstallBox accentClass={ACCENT} hosts={TWO_HOSTS} plugin={PLUGIN} />,
    );
    const v1Command = page.getByText(V1_COMMAND, { exact: true });
    const v2Command = page.getByText(V2_COMMAND, { exact: true });

    await expect.element(v1Command).toBeInTheDocument();
    await expect.element(v1Command).not.toBeVisible();
    await expect.element(v2Command).toBeVisible();

    await page.getByRole("tab", { name: "OpenCode V1" }).click();

    await expect.element(v1Command).toBeVisible();
    await expect.element(v2Command).not.toBeVisible();
    await expect.element(v2Command).toBeInTheDocument();
  });

  it("copies the command of the host on show", async () => {
    const writeText = mockClipboard();
    await render(
      <InstallBox accentClass={ACCENT} hosts={TWO_HOSTS} plugin={PLUGIN} />,
    );

    await page
      .getByRole("button", {
        name: `Copy the OpenCode V2 install command for ${PLUGIN}`,
        exact: true,
      })
      .click();
    expect(writeText).toHaveBeenLastCalledWith(V2_COMMAND);

    await page.getByRole("tab", { name: "OpenCode V1" }).click();
    await page
      .getByRole("button", {
        name: `Copy the OpenCode V1 install command for ${PLUGIN}`,
        exact: true,
      })
      .click();
    expect(writeText).toHaveBeenLastCalledWith(V1_COMMAND);
    expect(writeText).toHaveBeenCalledTimes(2);
  });

  it("numbers the Copy buttons of a host with several commands", async () => {
    await render(
      <InstallBox
        accentClass={ACCENT}
        hosts={[
          {
            platform: "opencode",
            label: "OpenCode V2",
            commands: ["first", "second"],
          },
        ]}
        plugin={PLUGIN}
      />,
    );

    await expect
      .element(
        page.getByRole("button", {
          name: `Copy the OpenCode V2 install command for ${PLUGIN} (step 2)`,
          exact: true,
        }),
      )
      .toBeVisible();
  });

  it("renders the host's and the box's notes with inline code", async () => {
    const { container } = await render(
      <InstallBox
        accentClass={ACCENT}
        hosts={TWO_HOSTS}
        note="Restart OpenCode. Settings go in `permission-reviewer.jsonc`."
        plugin={PLUGIN}
      />,
    );

    const codes = [...container.querySelectorAll("p code")].map(
      (code) => code.textContent,
    );
    expect(codes).toEqual(["opencode plugin", "permission-reviewer.jsonc"]);
  });

  it("opens on the host of the stored platform", async () => {
    usePreferencesStore.getState().setInstallMethod("opencode");

    await render(
      <InstallBox accentClass={ACCENT} hosts={MIXED_HOSTS} plugin="review" />,
    );

    await expect
      .element(page.getByRole("tab", { name: "OpenCode" }))
      .toHaveAttribute("aria-selected", "true");
  });

  it("opens on the first host when the stored platform has none", async () => {
    usePreferencesStore.getState().setInstallMethod("orca");

    await render(
      <InstallBox accentClass={ACCENT} hosts={MIXED_HOSTS} plugin="review" />,
    );

    await expect
      .element(page.getByRole("tab", { name: "Claude Code" }))
      .toHaveAttribute("aria-selected", "true");
  });

  it("stores the platform of the tab chosen", async () => {
    await render(
      <InstallBox accentClass={ACCENT} hosts={MIXED_HOSTS} plugin="review" />,
    );

    await page.getByRole("tab", { name: "OpenCode" }).click();

    expect(usePreferencesStore.getState().installMethod).toBe("opencode");
  });

  it("keeps the second of two hosts on one platform selected", async () => {
    await render(
      <InstallBox accentClass={ACCENT} hosts={TWO_HOSTS} plugin={PLUGIN} />,
    );

    await page.getByRole("tab", { name: "OpenCode V1" }).click();

    await expect
      .element(page.getByRole("tab", { name: "OpenCode V1" }))
      .toHaveAttribute("aria-selected", "true");
    expect(usePreferencesStore.getState().installMethod).toBe("opencode");
  });
});
