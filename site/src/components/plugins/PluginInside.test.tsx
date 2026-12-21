import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import type { PluginEntry } from "@/catalog-types";
import { catalogSkills } from "@/lib/catalog";
import { EMPTY_INSIDE, FIXTURE_CATALOG } from "@/test/fixture-catalog";
import { PluginInside } from "./PluginInside.tsx";

const EYEBROW = "02 — What's inside";
const [LARAVEL, INERTIA]: (PluginEntry | undefined)[] = FIXTURE_CATALOG.plugins;

if (LARAVEL === undefined || INERTIA === undefined) {
  throw new Error("the fixture catalog lost a plugin");
}

const FULL: PluginEntry = {
  ...LARAVEL,
  inside: {
    ...LARAVEL.inside,
    hooks: [
      { event: "PreToolUse", matchers: ["Bash", "Read"] },
      { event: "SessionStart", matchers: [] },
    ],
  },
};

function skillsOf(plugin: PluginEntry): ReturnType<typeof catalogSkills> {
  return catalogSkills([plugin]);
}

async function renderInside(
  plugin: PluginEntry,
  notes: Readonly<Record<string, string>> = {},
): Promise<HTMLElement> {
  const { container } = await render(
    <PluginInside
      eyebrow={EYEBROW}
      notes={notes}
      plugin={plugin}
      skills={skillsOf(plugin)}
    />,
  );

  return container;
}

function texts(container: HTMLElement, selector: string): string[] {
  return [...container.querySelectorAll(selector)].map(
    (element) => element.textContent ?? "",
  );
}

describe("PluginInside", () => {
  it("is one level-2 section, with the eyebrow and the id of the section", async () => {
    const container = await renderInside(FULL);
    const section = container.querySelector("section");

    expect(section?.id).toBe("inside");
    expect(section?.classList.contains("scroll-mt-header")).toBe(true);
    expect(texts(container, "h2")).toEqual(["What's inside"]);
    expect(container.textContent).toContain(EYEBROW);
  });

  it("#skills clears the sticky header", async () => {
    const container = await renderInside(FULL);

    expect(
      container
        .querySelector("#skills")
        ?.classList.contains("scroll-mt-header"),
    ).toBe(true);
  });

  it("names a group per kind, in order, and keeps the skills id on the skills group", async () => {
    const container = await renderInside(FULL);

    expect(texts(container, "h3")).toEqual([
      "Skills",
      "Workflows",
      "Hooks",
      "Agents",
      "Commands",
      "Rules",
    ]);
    expect(container.querySelector("#inside #skills h3")?.textContent).toBe(
      "Skills",
    );
  });

  it("lists the rows of each group in file order", async () => {
    const container = await renderInside(FULL);

    expect(texts(container, "#skills li")).toEqual([
      expect.stringContaining("laravel-dtos"),
      expect.stringContaining("laravel-enums"),
    ]);
    expect(texts(container, '[data-group="workflows"] li')).toEqual([
      "pr-review-stagesReview a pull request in stages.",
    ]);
    expect(texts(container, '[data-group="agents"] li')).toEqual([
      "agent-0An agent.",
    ]);
    expect(texts(container, '[data-group="commands"] li')).toEqual([
      "/laravel:installInstall the rules.",
    ]);
    expect(texts(container, '[data-group="rules"] li')).toEqual([
      "rule-0",
      "rule-1",
      "rule-2",
      "rule-3",
    ]);
  });

  it("reads a hook as its event on its matchers, and as the event alone with none", async () => {
    const container = await renderInside(FULL);

    expect(texts(container, '[data-group="hooks"] li')).toEqual([
      "PreToolUse on Bash and Read",
      "SessionStart",
    ]);
  });

  it("links each skill to its page", async () => {
    const container = await renderInside(FULL);

    expect(
      [...container.querySelectorAll("#skills a")].map((link) =>
        link.getAttribute("href"),
      ),
    ).toEqual(["/skills/laravel-dtos", "/skills/laravel-enums"]);
  });

  it("shows a note under the row of its component, with code in backticks", async () => {
    const container = await renderInside(FULL, {
      "workflow:pr-review-stages": "Runs the `Brief` phase first.",
      "hook:PreToolUse": "Stops a symlinked read.",
      "skill:laravel-dtos": "Start here.",
    });

    const workflow = container.querySelector('[data-group="workflows"] li');
    const hook = container.querySelector('[data-group="hooks"] li');
    const skill = container.querySelector("#skills li");

    expect(workflow?.textContent).toBe(
      "pr-review-stagesReview a pull request in stages.Runs the Brief phase first.",
    );
    expect(workflow?.querySelector("code")?.textContent).toBe("Brief");
    expect(hook?.textContent).toBe(
      "PreToolUse on Bash and ReadStops a symlinked read.",
    );
    expect(skill?.textContent).toContain("Start here.");
    expect(container.querySelectorAll("[data-note]")).toHaveLength(3);
  });

  it("renders only the skills group for a plugin that ships only skills", async () => {
    const plugin: PluginEntry = { ...LARAVEL, inside: EMPTY_INSIDE };
    const container = await renderInside(plugin);

    expect(texts(container, "h3")).toEqual(["Skills"]);
    expect(container.querySelectorAll("[data-group]")).toHaveLength(0);
  });

  it("renders a synced plugin's items as rows under the same section", async () => {
    const { container } = await render(
      <PluginInside
        eyebrow={EYEBROW}
        items={[
          { label: "Tool", title: "Reviews `bash`", body: "Asks a model." },
          { label: "Config", title: "Settings", body: "Set a `key`." },
        ]}
      />,
    );

    expect(container.querySelector("section")?.id).toBe("inside");
    expect(texts(container, "h2")).toEqual(["What's inside"]);
    expect(texts(container, "li")).toEqual([
      "ToolReviews bashAsks a model.",
      "ConfigSettingsSet a key.",
    ]);
    expect(container.querySelectorAll("code")).toHaveLength(2);
    expect(container.querySelectorAll("h3")).toHaveLength(0);
  });
});
