import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { VerifyBox } from "./VerifyBox.tsx";

const COMMANDS = [
  "gh attestation verify plugin.tgz --repo noppu-labs/plugin",
  "npm audit signatures",
];
const NOTE = "Download the tarball first.";
const LONG_COMMAND =
  "gh attestation verify opencode-permission-reviewer-0.3.0.tgz --repo noppu-labs/opencode-permission-reviewer";

afterEach(() => {
  vi.restoreAllMocks();
});

function copyButton(
  name = "Copy verify commands",
): ReturnType<typeof page.getByRole> {
  return page.getByRole("button", { name, exact: true });
}

/** The framed box around the header bar and the commands. */
function boxOf(container: HTMLElement): Element {
  const box = container.querySelector("h3")?.closest(".bg-terminal");

  if (box === null || box === undefined) {
    throw new Error("the heading is not inside the box");
  }

  return box;
}

describe("VerifyBox", () => {
  it("heads the box with a white bar holding the heading and the Copy button", async () => {
    const { container } = await render(
      <VerifyBox commands={COMMANDS} note={NOTE} />,
    );

    await expect
      .element(
        page.getByRole("heading", { level: 3, name: "Verify a release" }),
      )
      .toBeVisible();
    const bar = container.querySelector("h3")?.parentElement;
    expect(bar?.classList).toContain("bg-white");
    expect(bar?.classList).toContain("text-black");
    expect(bar?.querySelector("button")).toBe(copyButton().element());
    expect(boxOf(container).contains(bar ?? null)).toBe(true);
  });

  it("gives the Copy button a focus ring that shows on the white bar in both themes", async () => {
    await render(<VerifyBox commands={COMMANDS} />);

    await expect
      .element(copyButton())
      .toHaveClass(
        "focus-visible:ring-black",
        "focus-visible:ring-offset-white",
      );
  });

  it("has one Copy button, which copies every command on its own line", async () => {
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue(undefined);
    await render(<VerifyBox commands={COMMANDS} />);

    expect(page.getByRole("button").elements()).toHaveLength(1);
    await copyButton().click();

    expect(writeText).toHaveBeenCalledWith(COMMANDS.join("\n"));
  });

  it("lists each command, in order, in the dark body", async () => {
    const { container } = await render(<VerifyBox commands={COMMANDS} />);
    const lines = [...boxOf(container).querySelectorAll("ol > li code")];

    expect(lines.map((line) => line.textContent)).toEqual(COMMANDS);
  });

  it("lets the keyboard into the command list, to scroll a long command", async () => {
    await render(<VerifyBox commands={COMMANDS} />);
    const list = page.getByRole("list", { name: "Verify commands" });

    await userEvent.tab();
    await userEvent.tab();

    await expect.element(list).toHaveFocus();
    await expect
      .element(list)
      .toHaveClass("focus-visible:ring-inset", "focus-visible:ring-white");
  });

  it("shows the note after the box, not inside it", async () => {
    const { container } = await render(
      <VerifyBox commands={COMMANDS} note={NOTE} />,
    );
    const note = page.getByText(NOTE).element().closest("p");
    const box = boxOf(container);

    expect(box.contains(note)).toBe(false);
    expect(box.nextElementSibling).toBe(note);
  });

  it("renders nothing after the box without a note", async () => {
    const { container } = await render(<VerifyBox commands={COMMANDS} />);

    expect(boxOf(container).nextElementSibling).toBeNull();
  });

  it("names the Copy button in the singular for one command", async () => {
    await render(<VerifyBox commands={COMMANDS.slice(0, 1)} />);

    await expect.element(copyButton("Copy verify command")).toBeInTheDocument();
  });

  it("names the Copy button in the plural for several commands", async () => {
    await render(<VerifyBox commands={COMMANDS} />);

    await expect.element(copyButton()).toBeInTheDocument();
  });

  it("scrolls a long word inside the box instead of widening it", async () => {
    // A grid item, as on the plugin page, grows to its longest word unless told not to.
    const { container } = await render(
      <div className="grid w-72">
        <VerifyBox commands={[LONG_COMMAND]} />
      </div>,
    );
    const frame = container.querySelector(".grid");
    const list = container.querySelector("ol");
    if (list === null) {
      throw new Error("the box has no command list");
    }

    expect(boxOf(container).getBoundingClientRect().right).toBeLessThanOrEqual(
      frame?.getBoundingClientRect().right ?? 0,
    );
    expect(list.scrollWidth).toBeGreaterThan(list.clientWidth);
    expect(getComputedStyle(list).overflowX).toBe("auto");
  });
});
