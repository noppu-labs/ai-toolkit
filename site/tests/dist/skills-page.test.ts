import type { Locator, Page } from "playwright";
import { describe, expect, it } from "vitest";
import { catalogSkills, groupSkills } from "../../src/lib/catalog.ts";
import { canonicalUrl } from "../../src/lib/head.ts";
import { SKILLS_HEAD, skillsLede } from "../../src/lib/pages.ts";
import { sortPlugins } from "../../src/lib/plugins.ts";
import { pluginPath, SKILLS_PATH, skillPath } from "../../src/lib/site.ts";
import {
  belowHeader,
  hydrated,
  isFocused,
  openPage,
  settle,
  trackPages,
} from "./browser.ts";
import { CATALOG } from "./site-model.ts";

const SKILLS = catalogSkills(CATALOG.plugins);
const PLUGIN_NAMES: string[] = sortPlugins(CATALOG.plugins).map(
  (plugin) => plugin.name,
);

const DESKTOP = { width: 1440, height: 900 } as const;
const PHONE = { width: 390, height: 844 } as const;

/** `SkillsCatalog`'s `COLLAPSED_ROWS.phone`: the rows a long group shows on a phone before "Show more". */
const PHONE_ROWS = 4;

/** The preferences store's entry for a visitor who chose the skills CLI. */
const SKILLS_CLI_SAVED = {
  "ai-toolkit-preferences":
    '{"state":{"installMethod":"skills-cli"},"version":1}',
} as const;

const { open, track } = trackPages();

/** Waits until Astro has handed the catalog island to React, which hydrates it next. */
async function catalogHydrating(page: Page): Promise<void> {
  await page.waitForFunction(
    () =>
      document.querySelector(
        'astro-island[component-export="CatalogIsland"]:not([ssr])',
      ) !== null,
  );
}

/** The first skill a phone hides until its group's "Show more", by the catalog's own grouping. */
function pastThePhoneFold(): string {
  const groups = groupSkills(SKILLS, PLUGIN_NAMES, {
    collapseAt: PHONE_ROWS,
    expanded: new Set(),
    pinned: null,
  });
  const collapsed = groups.find(
    (group) => group.shown.length < group.skills.length,
  );
  const skill = collapsed?.skills[collapsed.shown.length];
  if (skill === undefined) {
    throw new Error("No group of the catalog collapses on a phone");
  }
  return skill.name;
}

describe("/skills before any script runs", () => {
  it("is served with the head SKILLS_HEAD names", async () => {
    const { page, response } = track(
      await openPage(SKILLS_PATH, { javaScript: false }),
    );

    expect(response?.status()).toBe(200);
    expect(await page.title()).toBe(SKILLS_HEAD.title);
    expect(
      await page.locator('meta[name="description"]').getAttribute("content"),
    ).toBe(SKILLS_HEAD.description);
    expect(
      await page.locator('link[rel="canonical"]').getAttribute("href"),
    ).toBe(canonicalUrl(SKILLS_PATH));
  });

  it("has one h1, and a lede that counts the skills and plugins from the catalog", async () => {
    const { page } = track(await openPage(SKILLS_PATH, { javaScript: false }));

    expect(await page.locator("h1").allTextContents()).toEqual(["Skills"]);
    expect(await page.locator("h1 + p").textContent()).toBe(
      skillsLede(SKILLS.length, CATALOG.plugins.length),
    );
  });

  it("describes its breadcrumb as JSON-LD", async () => {
    const { page } = track(await openPage(SKILLS_PATH, { javaScript: false }));
    const scripts = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();

    expect(scripts).toHaveLength(1);
    expect(JSON.parse(scripts[0] ?? "").itemListElement).toMatchObject([
      { position: 1, name: "Home", item: canonicalUrl("/") },
      { position: 2, name: "Skills", item: canonicalUrl(SKILLS_PATH) },
    ]);
  });

  it("links every skill's page once, and every plugin's page from its group", async () => {
    const { page } = track(await openPage(SKILLS_PATH, { javaScript: false }));
    const hrefs = await page
      .locator('main a[href^="/skills/"]')
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
    const pluginHrefs = await page
      .locator('main a[href^="/plugins/"]')
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));

    expect(SKILLS.length).toBeGreaterThan(0);
    expect(hrefs.toSorted()).toEqual(
      SKILLS.map((skill) => skillPath(skill.name)).toSorted(),
    );
    expect(pluginHrefs.toSorted()).toEqual(
      PLUGIN_NAMES.map(pluginPath).toSorted(),
    );
  });

  it("marks Skills as the current page in the header, and nothing else", async () => {
    const { page } = track(await openPage(SKILLS_PATH, { javaScript: false }));

    expect(
      await page.locator('header nav a[aria-current="page"]').allTextContents(),
    ).toEqual(["Skills"]);
  });
});

describe.each([DESKTOP, PHONE])(
  "/skills hydrating at $width × $height",
  (viewport) => {
    it("hydrates the bare page", async () => {
      const { errors } = await open(SKILLS_PATH, viewport);

      expect(errors).toEqual([]);
    });

    it("hydrates a deep link to a skill", async () => {
      const { page, errors } = await open(
        `${SKILLS_PATH}?skill=deep#skills`,
        viewport,
      );

      // The desktop pane's title, or the phone sheet's.
      expect(
        await page
          .getByRole("heading", { name: "deep", exact: true })
          .isVisible(),
      ).toBe(true);
      expect(errors).toEqual([]);
    });

    it("hydrates a filtered catalog", async () => {
      const { page, errors } = await open(
        `${SKILLS_PATH}?q=review#skills`,
        viewport,
      );

      expect(
        await page
          .getByRole("searchbox", { name: "Filter skills" })
          .inputValue(),
      ).toBe("review");
      expect(errors).toEqual([]);
    });
  },
);

describe("/skills", () => {
  it("filters the catalog to the plugin in the URL", async () => {
    const { page, errors } = await open(`${SKILLS_PATH}?plugin=laravel`, {
      reducedMotion: true,
    });
    const laravel = page
      .getByRole("region", { name: "Skills catalogue" })
      .getByRole("group", { name: "Filter by plugin" })
      .getByRole("button", { name: /^laravel \d+ skills$/ });

    // The catalog reads the URL after hydrating, so the first read can come too early.
    await expect.poll(() => laravel.getAttribute("aria-pressed")).toBe("true");
    expect(errors).toEqual([]);
  });

  it("selects a deep-linked skill and still scrolls to the catalog", async () => {
    const investigate = SKILLS.filter(
      (skill) => skill.plugin === "investigate",
    );
    const place = investigate.findIndex((skill) => skill.name === "deep") + 1;
    const { page, errors } = await open(
      `${SKILLS_PATH}?skill=deep&plugin=investigate#skills`,
      { width: 1280, height: 900, reducedMotion: true },
    );

    await expect
      .poll(async () => Math.abs(await belowHeader(page, "#skills")))
      .toBeLessThanOrEqual(2);
    expect(
      await page
        .getByRole("link", { name: /^deep\b/ })
        .getAttribute("aria-current"),
    ).toBe("true");
    expect(
      await page
        .getByRole("complementary", { name: "Skill details" })
        .textContent(),
    ).toContain(`investigate${place} of ${investigate.length}`);
    expect(errors).toEqual([]);
  });

  it("links the open skill to its plugin's page", async () => {
    const { page, errors } = await open(
      `${SKILLS_PATH}?skill=deep&plugin=investigate`,
      { width: 1280, height: 900 },
    );

    expect(
      await page
        .getByRole("complementary", { name: "Skill details" })
        .getByRole("link", { name: "Part of investigate" })
        .getAttribute("href"),
    ).toBe(pluginPath("investigate"));
    expect(errors).toEqual([]);
  });

  it("returns focus to a phone deep link's row past the fold", async () => {
    const skill = pastThePhoneFold();
    const { page, errors } = await open(
      `${SKILLS_PATH}?skill=${skill}#skills`,
      PHONE,
    );
    const sheet = page.getByRole("dialog", { name: skill });
    await sheet.waitFor();
    // The fragment's late scroll leaves focus in the modal sheet.
    expect(
      await page.evaluate(
        () => document.activeElement?.closest("[role=dialog]") != null,
      ),
    ).toBe(true);

    await page.keyboard.press("Escape");

    await sheet.waitFor({ state: "detached" });
    await expect
      .poll(() =>
        page.evaluate(
          () => document.activeElement?.getAttribute("data-skill-row") ?? null,
        ),
      )
      .toBe(skill);
    expect(errors).toEqual([]);
  });

  it("dims the header under the phone sheet", async () => {
    const { page, errors } = await open(
      `${SKILLS_PATH}?skill=deep#skills`,
      PHONE,
    );
    await page.getByRole("dialog", { name: "deep" }).waitFor();

    const covered = await page.evaluate((): boolean => {
      const header = document.querySelector("header");
      if (header === null) {
        return false;
      }
      const { left, top, width, height } = header.getBoundingClientRect();
      const hit = document.elementFromPoint(left + width / 2, top + height / 2);
      return hit !== null && !header.contains(hit);
    });

    expect(covered).toBe(true);
    expect(errors).toEqual([]);
  });

  it("lands a fragment after late islands hydrate", async () => {
    const { page, errors } = await open(`${SKILLS_PATH}#skills`, {
      reducedMotion: true,
      storage: SKILLS_CLI_SAVED,
    });

    expect(Math.abs(await belowHeader(page, "#skills"))).toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
  });

  it("leaves focus where the visitor put it while a fragment waits to land", async () => {
    const { page, errors } = track(
      await openPage(`${SKILLS_PATH}#skills`, {
        storage: SKILLS_CLI_SAVED,
        waitForHydration: false,
      }),
    );
    const search = page.getByRole("searchbox", { name: "Filter skills" });

    await catalogHydrating(page);
    await search.focus();
    await hydrated(page);
    await settle(page);

    expect(await isFocused(search)).toBe(true);
    expect(errors).toEqual([]);
  });

  it("leaves the page where the visitor scrolled it while a fragment waits to land", async () => {
    // The footer's script is held until the visitor has scrolled, so the
    // fragment's late scroll, which waits for every island, is still pending.
    const footer = Promise.withResolvers<void>();
    let held = false;
    const { page, errors } = track(
      await openPage(`${SKILLS_PATH}#skills`, {
        reducedMotion: true,
        waitForHydration: false,
        beforeLoad: async (opening: Page): Promise<void> => {
          await opening.route("**/_astro/Footer.*.js", async (route) => {
            held = true;
            await footer.promise;
            await route.continue();
          });
        },
      }),
    );

    // The desktop pane appears on the catalog's first render with the
    // browser's values, so the catalog's effects have run by then.
    await page.getByRole("complementary", { name: "Skill details" }).waitFor();
    const scrollY = (): Promise<number> => page.evaluate(() => window.scrollY);
    const jumped = await scrollY();
    await page.mouse.wheel(0, -600);
    await expect.poll(scrollY).toBeLessThan(jumped);
    const scrolled = await scrollY();
    footer.resolve();
    await hydrated(page);
    await settle(page);

    // Measured at 1440 × 900: the fragment jump leaves scrollY at 305; the wheel takes it to 0, where it must stay.
    expect(held).toBe(true);
    expect(jumped).toBeGreaterThan(0);
    expect(await scrollY()).toBe(scrolled);
    expect(errors).toEqual([]);
  });
});

/** The focus ring and its offset, which reach this far outside the element. */
const FOCUS_RING = 4;

/** More Tab presses than it takes to get from the top of the page into the pane. */
const TAB_LIMIT = 200;

/** The space between an element and the edges of its scrolling pane. */
interface Room {
  above: number;
  below: number;
  /** How far the pane is scrolled. */
  scrollTop: number;
}

/**
 * The room around `link` inside the pane that `selector` matches. With `straddle`, it first
 * scrolls that pane until the link sits half below its bottom edge, so focusing it must scroll.
 */
function measureRoom(
  link: Locator,
  selector: string,
  straddle = false,
): Promise<Room> {
  return link.evaluate(
    (node: Element, options: { selector: string; straddle: boolean }): Room => {
      const pane = node.closest(options.selector);
      if (pane === null) {
        throw new Error(`the link is not inside ${options.selector}`);
      }
      if (options.straddle) {
        pane.scrollIntoView({ block: "end", behavior: "instant" });
      }
      const getBottom = (): number =>
        pane.getBoundingClientRect().top + pane.clientTop + pane.clientHeight;
      if (options.straddle) {
        const box = node.getBoundingClientRect();
        pane.scrollTop += box.bottom - getBottom() - box.height / 2;
      }
      const top = pane.getBoundingClientRect().top + pane.clientTop;
      const box = node.getBoundingClientRect();

      return {
        above: box.top - top,
        below: Math.min(getBottom(), window.innerHeight) - box.bottom,
        scrollTop: pane.scrollTop,
      };
    },
    { selector, straddle },
  );
}

async function tabTo(
  page: Page,
  target: Locator,
  presses: number,
): Promise<void> {
  if (presses === 0 || (await isFocused(target))) {
    return;
  }
  await page.keyboard.press("Tab");

  return tabTo(page, target, presses - 1);
}

describe("/skills with the keyboard", () => {
  it.each([
    {
      name: "pane",
      size: { width: 1440, height: 600 },
      path: SKILLS_PATH,
      role: "complementary",
      selector: "aside",
    },
    {
      name: "sheet",
      size: { width: 390, height: 500 },
      path: `${SKILLS_PATH}?skill=${SKILLS[0]?.name}`,
      role: "dialog",
      selector: '[role="dialog"]',
    },
  ] as const)(
    "scrolls the $name far enough to leave room for the focus ring of its Part of link",
    async ({ size, path, role, selector }) => {
      const { page } = await open(path, { ...size, reducedMotion: true });
      const link = page
        .getByRole(role)
        .getByRole("link", { name: /^Part of / });

      await tabTo(page, link, TAB_LIMIT);
      expect(await isFocused(link)).toBe(true);
      await page.keyboard.press("Shift+Tab");
      const before = await measureRoom(link, selector, true);
      await page.keyboard.press("Tab");
      expect(await isFocused(link)).toBe(true);
      const room = await measureRoom(link, selector);

      expect(before.below).toBeLessThan(0);
      expect(room.scrollTop).toBeGreaterThan(before.scrollTop);
      expect(room.below).toBeGreaterThanOrEqual(FOCUS_RING);
      expect(room.above).toBeGreaterThanOrEqual(FOCUS_RING);
    },
  );
});
