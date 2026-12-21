import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { Breadcrumb } from "./Breadcrumb.tsx";

describe("Breadcrumb", () => {
  it("links every crumb but the last, which is the current page", async () => {
    await render(
      <Breadcrumb
        crumbs={[
          { label: "Skills", href: "/skills" },
          { label: "laravel", href: "/plugins/laravel" },
          { label: "laravel-models" },
        ]}
      />,
    );

    const nav = page.getByRole("navigation", { name: "Breadcrumb" });
    const links = [...nav.element().querySelectorAll("a")];
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/skills",
      "/plugins/laravel",
    ]);
    const current = nav.element().querySelectorAll('[aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0]?.textContent).toBe("laravel-models");
  });

  it("hides the separators from assistive tech", async () => {
    await render(
      <Breadcrumb
        crumbs={[{ label: "Plugins", href: "/plugins" }, { label: "x" }]}
      />,
    );

    const separators = document.querySelectorAll('li[aria-hidden="true"]');
    expect(separators).toHaveLength(1);
    expect(separators[0]?.textContent).toBe("/");
  });

  it("renders crumbs that share a label without a key warning", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await render(
      <Breadcrumb
        crumbs={[
          { label: "Home", href: "/" },
          { label: "x", href: "/x" },
          { label: "x" },
        ]}
      />,
    );

    expect(
      document.querySelectorAll("ol > li:not([aria-hidden])"),
    ).toHaveLength(3);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});
