import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const DIST: string = fileURLToPath(new URL("../../dist", import.meta.url));
const SKIPPED_PREFIXES: string[] = ["/_astro/", "/api/"];

/**
 * Fragments an island renders only after hydration, as `<built page path>#<id>`.
 * Empty: add an entry only with a comment giving the reason.
 */
const HYDRATION_ONLY_FRAGMENTS: string[] = [];

interface Link {
  page: string;
  href: string;
}

function htmlFilesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);

    if (statSync(path).isDirectory()) {
      return htmlFilesUnder(path);
    }

    return path.endsWith(".html") ? [path] : [];
  });
}

function hrefsIn(html: string): string[] {
  return [
    ...html.matchAll(/<(?:a|link)\b[^>]*?\shref=(?:"([^"]*)"|'([^']*)')/g),
  ].map(([, double, single]) =>
    (double ?? single ?? "").replaceAll("&amp;", "&"),
  );
}

function idsIn(html: string): Set<string> {
  return new Set(
    [...html.matchAll(/\sid=(?:"([^"\s]+)"|'([^'\s]+)')/g)].map(
      ([, double, single]) => double ?? single ?? "",
    ),
  );
}

function redirectSources(): Set<string> {
  const lines = readFileSync(join(DIST, "_redirects"), "utf8").split("\n");

  return new Set(
    lines.map((line) => line.trim().split(/\s+/)[0] ?? "").filter(Boolean),
  );
}

/** The built HTML file that serves a path, or undefined when none does. */
function pageFile(path: string): string | undefined {
  const bare = path.replace(/\/+$/, "");
  const candidates = [
    join(DIST, bare, "index.html"),
    join(DIST, `${bare}.html`),
  ];

  return candidates.find((file) => existsSync(file) && statSync(file).isFile());
}

function isFile(path: string): boolean {
  const file = join(DIST, path);

  return existsSync(file) && statSync(file).isFile();
}

function decoded(fragment: string): string | null {
  try {
    return decodeURIComponent(fragment);
  } catch {
    return null;
  }
}

function fragmentProblem(
  { page, href }: Link,
  targetFile: string | undefined,
  fragment: string,
): string | null {
  if (!targetFile) {
    return `${page}: ${href} has a fragment but its target is not a page`;
  }

  const id = decoded(fragment);

  if (id === null) {
    return `${page}: ${href} has a malformed percent sequence in its fragment`;
  }

  const key = `/${relative(DIST, targetFile)}#${fragment}`;

  if (
    idsIn(readFileSync(targetFile, "utf8")).has(id) ||
    HYDRATION_ONLY_FRAGMENTS.includes(key)
  ) {
    return null;
  }

  return `${page}: ${href} names no id in ${relative(DIST, targetFile)}`;
}

function problemWith(link: Link, redirects: Set<string>): string | null {
  const { page, href } = link;
  const [beforeHash = "", fragment] = href.split("#", 2);
  const path = beforeHash.split("?", 1)[0] ?? "";
  const target = path === "" ? join(DIST, page) : pageFile(path);

  if (path !== "" && !target && !isFile(path) && !redirects.has(path)) {
    return `${page}: ${href} points at no built page, file or redirect`;
  }

  if (fragment === undefined || fragment === "") {
    return null;
  }

  return fragmentProblem(link, target, fragment);
}

function internalLinks(): Link[] {
  return htmlFilesUnder(DIST).flatMap((file) => {
    const page = relative(DIST, file);

    return hrefsIn(readFileSync(file, "utf8"))
      .filter(
        (href) =>
          (href.startsWith("/") && !href.startsWith("//")) ||
          href.startsWith("#"),
      )
      .filter((href) => !SKIPPED_PREFIXES.some((p) => href.startsWith(p)))
      .map((href) => ({ page, href }));
  });
}

describe("idsIn", () => {
  it("collects only valid ids", () => {
    expect(idsIn('<a id=""><b id="a b"><c id="ok">')).toEqual(new Set(["ok"]));
  });
});

describe("internal links in the built site", () => {
  it("scans the built pages", () => {
    const links = internalLinks();

    expect(links.length).toBeGreaterThan(0);
    expect(links.map(({ page }) => page)).toContain("404.html");
    expect(links.some(({ href }) => href.includes("#"))).toBe(true);
  });

  it("resolve to a built page, a file or a redirect, with every fragment an id on its target", () => {
    const redirects = redirectSources();
    const problems = internalLinks()
      .map((link) => problemWith(link, redirects))
      .filter((problem): problem is string => problem !== null);

    expect([...new Set(problems)]).toEqual([]);
  });
});
