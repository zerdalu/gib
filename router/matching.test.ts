import {
  isIgnoredPageFile,
  matchRoute,
  normalizePathname,
  resolveStaticPagePath,
  validateRoutes,
  type DynamicRoute,
  type StaticPageEntry,
} from "@router/matching";
import { describe, expect, it } from "vitest";

function StubPage(): null {
  return null;
}

describe("router path normalization and static file discovery", () => {
  it("normalizes pathnames consistently", () => {
    expect(normalizePathname("")).toBe("/");
    expect(normalizePathname("/")).toBe("/");
    expect(normalizePathname("/about/")).toBe("/about");
    expect(normalizePathname("about")).toBe("/about");
    expect(normalizePathname("//docs///setup/?tab=1#top")).toBe("/docs/setup");
  });

  it("ignores underscore-prefixed segments and test files in src/pages", () => {
    expect(isIgnoredPageFile("_components/hero.tsx")).toBe(true);
    expect(isIgnoredPageFile("docs/_sidebar.tsx")).toBe(true);
    expect(isIgnoredPageFile("about.test.tsx")).toBe(true);
    expect(isIgnoredPageFile("about.spec.tsx")).toBe(true);
    expect(isIgnoredPageFile("about.tsx")).toBe(false);
    expect(isIgnoredPageFile("docs/getting-started.tsx")).toBe(false);
  });

  it("resolves flat and index files under src/pages to clean URLs", () => {
    expect(resolveStaticPagePath("index.tsx")).toBe("/");
    expect(resolveStaticPagePath("about.tsx")).toBe("/about");
    expect(resolveStaticPagePath("docs/index.tsx")).toBe("/docs");
    expect(resolveStaticPagePath("docs/getting-started.tsx")).toBe("/docs/getting-started");
  });

  it("rejects parameterized files and reserved /api routes in src/pages", () => {
    expect(() => resolveStaticPagePath("projects/[id].tsx")).toThrow(/not allowed in src\/pages/);
    expect(() => resolveStaticPagePath("api.tsx")).toThrow(/reserved for the Cloudflare Worker API/);
    expect(() => resolveStaticPagePath("api/health.tsx")).toThrow(/reserved for the Cloudflare Worker API/);
  });
});

describe("route clash validation and matching", () => {
  it("throws on exact clashes between src/pages and app.tsx dynamic routes", () => {
    const staticPages: readonly StaticPageEntry[] = [
      { filePath: "src/pages/about.tsx", path: "/about", component: StubPage },
    ];
    const dynamicRoutes: readonly DynamicRoute[] = [{ path: "/about/", component: StubPage }];

    expect(() => validateRoutes(staticPages, dynamicRoutes)).toThrow(/Route clash on "\/about"/);
  });

  it("throws on duplicate static routes or duplicate dynamic routes", () => {
    const duplicateStatic: readonly StaticPageEntry[] = [
      { filePath: "src/pages/about.tsx", path: "/about", component: StubPage },
      { filePath: "src/pages/about/index.tsx", path: "/about", component: StubPage },
    ];
    expect(() => validateRoutes(duplicateStatic, [])).toThrow(/Duplicate static route "\/about"/);

    const duplicateDynamic: readonly DynamicRoute[] = [
      { path: "/dashboard", component: StubPage },
      { path: "/dashboard/", component: StubPage },
    ];
    expect(() => validateRoutes([], duplicateDynamic)).toThrow(/Duplicate dynamic route "\/dashboard"/);
  });

  it("rejects reserved /api and invalid dynamic patterns in app.tsx", () => {
    expect(() => validateRoutes([], [{ path: "/api/items", component: StubPage }])).toThrow(
      /reserved for the Cloudflare Worker API/,
    );
    expect(() => validateRoutes([], [{ path: "/docs/*", component: StubPage }])).toThrow(/Unsupported wildcard route/);
    expect(() => validateRoutes([], [{ path: "/:id/:id", component: StubPage }])).toThrow(/Duplicate parameter ":id"/);
  });

  it("allows static routes to take precedence over broader dynamic patterns", () => {
    const staticPages: readonly StaticPageEntry[] = [
      { filePath: "src/pages/projects/new.tsx", path: "/projects/new", component: StubPage },
    ];
    const dynamicRoutes: readonly DynamicRoute[] = [{ path: "/projects/:id", component: StubPage }];

    expect(() => validateRoutes(staticPages, dynamicRoutes)).not.toThrow();

    const staticMatch = matchRoute("/projects/new", staticPages, dynamicRoutes);
    expect(staticMatch.kind).toBe("static");

    const dynamicMatch = matchRoute("/projects/hello%20world", staticPages, dynamicRoutes);
    expect(dynamicMatch.kind).toBe("dynamic");
    expect(dynamicMatch.params.get("id")).toBe("hello world");

    const notFoundMatch = matchRoute("/unknown/route", staticPages, dynamicRoutes);
    expect(notFoundMatch.kind).toBe("not-found");
  });
});
