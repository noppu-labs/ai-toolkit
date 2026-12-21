import { beforeEach, describe, expect, inject, it } from "vitest";

const PREVIEW_URL: string = inject("previewUrl");

// A newer push replaced the commit under test, so the preview no longer shows it.
beforeEach(({ skip }) => {
  skip(inject("previewIsNewer"), "the preview shows a newer commit");
});

/** Fetches `path` of the preview without following redirects, so the test sees Cloudflare's own answer. */
function get(path: string): Promise<Response> {
  return fetch(`${PREVIEW_URL}${path}`, { redirect: "manual" });
}

describe("Cloudflare's preview", () => {
  it("serves a skill's page at its URL with no trailing slash, canonical to production", async () => {
    const response = await get("/skills/deep");

    expect(response.status).toBe(200);
    expect(await response.text()).toContain(
      '<link rel="canonical" href="https://toolkit.noppu.com/skills/deep">',
    );
  });

  it.each(["/skills/deep/", "/skills/deep.html"])(
    "redirects %s to the URL with no trailing slash",
    async (path) => {
      const response = await get(path);

      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toMatch(/\/skills\/deep$/);
    },
  );

  it("answers an unknown skill with the 404 page", async () => {
    const response = await get("/skills/not-a-skill");

    expect(response.status).toBe(404);
    expect(await response.text()).toContain("This page wandered off");
  });

  it("serves a plugin's page at its URL with no trailing slash, canonical to production", async () => {
    const response = await get("/plugins/review");

    expect(response.status).toBe(200);
    expect(await response.text()).toContain(
      '<link rel="canonical" href="https://toolkit.noppu.com/plugins/review">',
    );
  });

  it.each(["/plugins/review/", "/plugins/review.html"])(
    "redirects %s to the URL with no trailing slash",
    async (path) => {
      const response = await get(path);

      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toMatch(/\/plugins\/review$/);
    },
  );

  it("answers an unknown plugin with the 404 page", async () => {
    const response = await get("/plugins/not-a-plugin");

    expect(response.status).toBe(404);
    expect(await response.text()).toContain("This page wandered off");
  });

  it.each([
    "/opencode/opencode-cache-manager",
    "/opencode/opencode-cache-manager/",
  ])(
    "redirects the old OpenCode plugin URL %s to its /plugins page",
    async (path) => {
      const response = await get(path);

      expect(response.status).toBe(301);
      expect(response.headers.get("location")).toMatch(
        /\/plugins\/opencode-cache-manager$/,
      );
    },
  );

  it("redirects the OpenCode hub's trailing slash to /opencode", async () => {
    const response = await get("/opencode/");

    expect([307, 308]).toContain(response.status);
    expect(response.headers.get("location")).toMatch(/\/opencode$/);
  });

  it("answers an unknown OpenCode plugin with the 404 page", async () => {
    const response = await get("/opencode/nope");

    expect(response.status).toBe(404);
    expect(await response.text()).toContain("This page wandered off");
  });

  it("keeps the preview out of search results", async () => {
    const response = await get("/");

    expect(response.headers.get("x-robots-tag")).toBe("noindex");
  });

  it("sends the security headers on the home page", async () => {
    const response = await get("/");

    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("referrer-policy")).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(response.headers.get("permissions-policy")).toBe(
      "camera=(), microphone=(), geolocation=()",
    );
    expect(response.headers.get("x-frame-options")).toBe("DENY");
  });

  it("sandboxes an emitted SVG opened directly", async () => {
    const html = await (
      await get("/plugins/opencode-permission-reviewer")
    ).text();
    // The How it works figure, which the page shows through an <img>.
    const svg = /<img\b[^>]*\bsrc="(\/_astro\/[^"]+\.svg)"/.exec(html)?.[1];
    expect(svg).toBeDefined();

    const response = await get(svg ?? "");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^image\/svg\+xml/);
    expect(response.headers.get("content-security-policy")).toBe(
      "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
    );
  });

  it("redirects the old sitemap URL to the sitemap index, which it serves", async () => {
    const old = await get("/sitemap.xml");
    const index = await get("/sitemap-index.xml");

    expect(old.status).toBe(301);
    expect(old.headers.get("location")).toMatch(/\/sitemap-index\.xml$/);
    expect(index.status).toBe(200);
  });
});
