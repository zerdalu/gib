import type { ComponentType } from "react";
import * as v from "valibot";

export const PageMetaSchema = v.object({
  title: v.pipe(v.string(), v.minLength(1)),
  description: v.optional(v.string()),
  canonicalPath: v.optional(v.string()),
  ogType: v.optional(v.string()),
  ogTitle: v.optional(v.string()),
  ogDescription: v.optional(v.string()),
  ogImage: v.optional(v.string()),
  ogImageAlt: v.optional(v.string()),
  robots: v.optional(v.string()),
});

export type PageMeta = v.InferOutput<typeof PageMetaSchema>;

export type RouteParams = ReadonlyMap<string, string>;

export interface StaticPageEntry {
  readonly filePath: string;
  readonly path: string;
  readonly component: ComponentType;
  readonly meta?: PageMeta;
}

export interface DynamicRoute {
  readonly path: string;
  readonly component: ComponentType;
  readonly meta?: PageMeta;
}

export interface StaticRouteMatch {
  readonly kind: "static";
  readonly page: StaticPageEntry;
  readonly params: RouteParams;
}

export interface DynamicRouteMatch {
  readonly kind: "dynamic";
  readonly route: DynamicRoute;
  readonly params: RouteParams;
}

export interface NotFoundRouteMatch {
  readonly kind: "not-found";
  readonly params: RouteParams;
}

export type RouteMatch = StaticRouteMatch | DynamicRouteMatch | NotFoundRouteMatch;

const EMPTY_PARAMS: RouteParams = new Map<string, string>();
const IGNORED_TEST_FILE_RE = /\.(?:test|spec|d)\.tsx?$/;
const DYNAMIC_SYNTAX_RE = /[[\]:*]/;
const VALID_PARAM_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function normalizePathname(rawPath: string): string {
  const withoutHash = rawPath.split("#")[0] ?? "";
  const withoutQuery = withoutHash.split("?")[0] ?? "";
  const trimmed = withoutQuery.trim();

  if (trimmed.length === 0) {
    return "/";
  }

  const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const collapsed = withLeadingSlash.replace(/\/{2,}/g, "/");

  if (collapsed.length > 1 && collapsed.endsWith("/")) {
    return collapsed.slice(0, -1);
  }

  return collapsed;
}

export function isReservedApiPath(normalizedPath: string): boolean {
  return normalizedPath === "/api" || normalizedPath.startsWith("/api/");
}

export function isIgnoredPageFile(relativeFilePath: string): boolean {
  const normalized = relativeFilePath.replace(/\\/g, "/").replace(/^\.?\//, "");
  if (IGNORED_TEST_FILE_RE.test(normalized)) {
    return true;
  }

  const segments = normalized.split("/");
  return segments.some((segment) => segment.startsWith("_"));
}

export function resolveStaticPagePath(relativeFilePath: string): string {
  const normalized = relativeFilePath.replace(/\\/g, "/").replace(/^\.?\//, "");
  const withoutExtension = normalized.replace(/\.tsx$/, "");

  if (DYNAMIC_SYNTAX_RE.test(withoutExtension)) {
    throw new Error(
      `Invalid static page file "src/pages/${normalized}": parameterized or wildcard routes are not allowed in src/pages/. Declare dynamic routes in src/app.tsx instead.`,
    );
  }

  let routePath: string;
  if (withoutExtension === "index") {
    routePath = "/";
  } else if (withoutExtension.endsWith("/index")) {
    routePath = normalizePathname(`/${withoutExtension.slice(0, -"/index".length)}`);
  } else {
    routePath = normalizePathname(`/${withoutExtension}`);
  }

  if (isReservedApiPath(routePath)) {
    throw new Error(
      `Reserved route "${routePath}" in "src/pages/${normalized}": "/api" and "/api/*" are reserved for the Cloudflare Worker API.`,
    );
  }

  return routePath;
}

export function validateDynamicPattern(rawPattern: string): string {
  const normalized = normalizePathname(rawPattern);

  if (isReservedApiPath(normalized)) {
    throw new Error(
      `Reserved dynamic route "${normalized}" in src/app.tsx: "/api" and "/api/*" are reserved for the Cloudflare Worker API.`,
    );
  }

  if (normalized.includes("*")) {
    throw new Error(
      `Unsupported wildcard route "${normalized}" in src/app.tsx: use ":param" segments for dynamic routes and the "notFound" component for unmatched paths.`,
    );
  }

  if (normalized === "/") {
    return normalized;
  }

  const seenParams = new Set<string>();
  const segments = normalized.slice(1).split("/");

  for (const segment of segments) {
    if (segment.startsWith(":")) {
      const paramName = segment.slice(1);
      if (!VALID_PARAM_NAME_RE.test(paramName)) {
        throw new Error(
          `Invalid parameter segment "${segment}" in dynamic route "${normalized}". Use alphanumeric names like ":id".`,
        );
      }
      if (seenParams.has(paramName)) {
        throw new Error(`Duplicate parameter ":${paramName}" in dynamic route "${normalized}".`);
      }
      seenParams.add(paramName);
    } else if (segment.includes(":")) {
      throw new Error(`Invalid segment "${segment}" in dynamic route "${normalized}".`);
    }
  }

  return normalized;
}

export function validateRoutes(staticPages: readonly StaticPageEntry[], dynamicRoutes: readonly DynamicRoute[]): void {
  const staticPathToFile = new Map<string, string>();

  for (const page of staticPages) {
    const normalized = normalizePathname(page.path);
    if (isReservedApiPath(normalized)) {
      throw new Error(
        `Reserved static route "${normalized}" in "${page.filePath}": "/api" and "/api/*" are reserved for the Cloudflare Worker API.`,
      );
    }

    const existingFile = staticPathToFile.get(normalized);
    if (existingFile !== undefined) {
      throw new Error(
        `Duplicate static route "${normalized}": defined by both "${existingFile}" and "${page.filePath}".`,
      );
    }

    staticPathToFile.set(normalized, page.filePath);
  }

  const seenDynamicPaths = new Set<string>();

  for (const route of dynamicRoutes) {
    const normalized = validateDynamicPattern(route.path);

    if (seenDynamicPaths.has(normalized)) {
      throw new Error(`Duplicate dynamic route "${normalized}" in src/app.tsx.`);
    }
    seenDynamicPaths.add(normalized);

    const clashingStaticFile = staticPathToFile.get(normalized);
    if (clashingStaticFile !== undefined) {
      throw new Error(
        `Route clash on "${normalized}": already defined as a prerendered static page in "${clashingStaticFile}" and also declared as a dynamic route in src/app.tsx.`,
      );
    }
  }
}

export function matchDynamicPattern(pattern: string, pathname: string): RouteParams | null {
  const normalizedPattern = normalizePathname(pattern);
  const normalizedPath = normalizePathname(pathname);

  if (normalizedPattern === normalizedPath) {
    return EMPTY_PARAMS;
  }

  if (normalizedPattern === "/" || normalizedPath === "/") {
    return null;
  }

  const patternSegments = normalizedPattern.slice(1).split("/");
  const pathSegments = normalizedPath.slice(1).split("/");

  if (patternSegments.length !== pathSegments.length) {
    return null;
  }

  const params = new Map<string, string>();

  for (let index = 0; index < patternSegments.length; index += 1) {
    const patternSegment = patternSegments[index];
    const pathSegment = pathSegments[index];

    if (patternSegment === undefined || pathSegment === undefined) {
      return null;
    }

    if (patternSegment.startsWith(":")) {
      const paramName = patternSegment.slice(1);
      try {
        params.set(paramName, decodeURIComponent(pathSegment));
      } catch {
        return null;
      }
    } else if (patternSegment !== pathSegment) {
      return null;
    }
  }

  return params;
}

export function matchRoute(
  pathname: string,
  staticPages: readonly StaticPageEntry[],
  dynamicRoutes: readonly DynamicRoute[],
): RouteMatch {
  const normalized = normalizePathname(pathname);

  for (const page of staticPages) {
    if (normalizePathname(page.path) === normalized) {
      return {
        kind: "static",
        page,
        params: EMPTY_PARAMS,
      };
    }
  }

  for (const route of dynamicRoutes) {
    const params = matchDynamicPattern(route.path, normalized);
    if (params !== null) {
      return {
        kind: "dynamic",
        route,
        params,
      };
    }
  }

  return {
    kind: "not-found",
    params: EMPTY_PARAMS,
  };
}
