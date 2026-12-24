import react from "@vitejs/plugin-react";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import * as v from "valibot";
import { build, type Plugin } from "vite";

const PrerenderMetaSchema = v.object({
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

export type PrerenderPageMeta = v.InferOutput<typeof PrerenderMetaSchema>;

const PrerenderRouteDescriptorSchema = v.object({
  path: v.string(),
  filePath: v.string(),
  meta: v.optional(PrerenderMetaSchema),
});

const PrerenderRoutesSchema = v.array(PrerenderRouteDescriptorSchema);

interface ServerEntryModule {
  readonly prerenderRoutes: readonly v.InferOutput<typeof PrerenderRouteDescriptorSchema>[];
  readonly renderPage: (pathname: string) => string;
}

export interface PrerenderHtmlOptions {
  readonly routePath: string;
  readonly appHtml: string;
  readonly meta?: PrerenderPageMeta;
}

const ROOT_DIV_RE = /<div\s+id="root"\s*><\/div>/;
const TITLE_TAG_RE = /<title>[\s\S]*?<\/title>/i;
const OG_URL_CONTENT_RE = /<meta\s+[^>]*property="og:url"[^>]*content="([^"]+)"[^>]*\/?>/i;
const CANONICAL_LINK_RE = /<link\s+[^>]*rel="canonical"[^>]*\/?>/i;
const CLOSING_HEAD_RE = /<\/head>/i;

function isRenderPageFn(value: unknown): value is (pathname: string) => string {
  return typeof value === "function";
}

function parseServerEntryModule(rawModule: unknown): ServerEntryModule {
  if (
    typeof rawModule !== "object" ||
    rawModule === null ||
    !("prerenderRoutes" in rawModule) ||
    !("renderPage" in rawModule) ||
    !isRenderPageFn(rawModule.renderPage)
  ) {
    throw new Error('router/entry-server.tsx must export "prerenderRoutes" and "renderPage(pathname)".');
  }

  const parsedRoutes = v.parse(PrerenderRoutesSchema, rawModule.prerenderRoutes);
  return {
    prerenderRoutes: parsedRoutes,
    renderPage: rawModule.renderPage,
  };
}

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function resolveOutputHtmlPath(clientOutDir: string, routePath: string): string {
  const normalized = routePath.trim().replace(/\/+$/, "") || "/";
  if (normalized === "/") {
    return join(clientOutDir, "index.html");
  }

  const segments = normalized.replace(/^\/+/, "").split("/");
  return join(clientOutDir, `${segments.join("/")}.html`);
}

function extractSiteOrigin(templateHtml: string): string | undefined {
  const match = OG_URL_CONTENT_RE.exec(templateHtml);
  const rawUrl = match?.[1];
  if (rawUrl === undefined) {
    return undefined;
  }

  try {
    return new URL(rawUrl).origin;
  } catch {
    return undefined;
  }
}

function resolveAbsoluteUrl(siteOrigin: string | undefined, value: string): string {
  if (/^https?:\/\//i.test(value)) {
    return value;
  }
  if (siteOrigin === undefined) {
    return value;
  }
  const normalizedPath = value.startsWith("/") ? value : `/${value}`;
  return `${siteOrigin}${normalizedPath}`;
}

function upsertMetaTag(html: string, attribute: "name" | "property", key: string, content: string): string {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const existingRe = new RegExp(`<meta\\s+[^>]*${attribute}="${escapedKey}"[^>]*\\/?>`, "i");
  const replacement = `<meta ${attribute}="${key}" content="${escapeHtml(content)}" />`;

  if (existingRe.test(html)) {
    return html.replace(existingRe, () => replacement);
  }

  return html.replace(CLOSING_HEAD_RE, () => `    ${replacement}\n  </head>`);
}

function upsertCanonicalLink(html: string, href: string): string {
  const replacement = `<link rel="canonical" href="${escapeHtml(href)}" />`;

  if (CANONICAL_LINK_RE.test(html)) {
    return html.replace(CANONICAL_LINK_RE, () => replacement);
  }

  return html.replace(CLOSING_HEAD_RE, () => `    ${replacement}\n  </head>`);
}

export function injectPrerenderedHtml(templateHtml: string, options: PrerenderHtmlOptions): string {
  if (!ROOT_DIV_RE.test(templateHtml)) {
    throw new Error('Could not find `<div id="root"></div>` in built index.html template.');
  }

  const normalizedRoutePath = options.routePath.trim().replace(/\/+$/, "") || "/";
  let output = templateHtml.replace(
    ROOT_DIV_RE,
    () => `<div id="root" data-prerendered-path="${escapeHtml(normalizedRoutePath)}">${options.appHtml}</div>`,
  );

  const siteOrigin = extractSiteOrigin(templateHtml);
  const canonicalPath = options.meta?.canonicalPath ?? normalizedRoutePath;
  const canonicalUrl = siteOrigin !== undefined ? resolveAbsoluteUrl(siteOrigin, canonicalPath) : undefined;

  if (canonicalUrl !== undefined) {
    output = upsertMetaTag(output, "property", "og:url", canonicalUrl);
    output = upsertCanonicalLink(output, canonicalUrl);
  }

  if (options.meta === undefined) {
    return output;
  }

  const { meta } = options;
  const escapedTitle = escapeHtml(meta.title);
  if (TITLE_TAG_RE.test(output)) {
    output = output.replace(TITLE_TAG_RE, () => `<title>${escapedTitle}</title>`);
  } else {
    output = output.replace(CLOSING_HEAD_RE, () => `    <title>${escapedTitle}</title>\n  </head>`);
  }

  const ogTitle = meta.ogTitle ?? meta.title;
  output = upsertMetaTag(output, "property", "og:title", ogTitle);
  output = upsertMetaTag(output, "name", "twitter:title", ogTitle);

  if (meta.description !== undefined) {
    output = upsertMetaTag(output, "name", "description", meta.description);
  }

  const ogDescription = meta.ogDescription ?? meta.description;
  if (ogDescription !== undefined) {
    output = upsertMetaTag(output, "property", "og:description", ogDescription);
    output = upsertMetaTag(output, "name", "twitter:description", ogDescription);
  }

  if (meta.ogType !== undefined) {
    output = upsertMetaTag(output, "property", "og:type", meta.ogType);
  }

  if (meta.ogImage !== undefined) {
    const resolvedImage = resolveAbsoluteUrl(siteOrigin, meta.ogImage);
    output = upsertMetaTag(output, "property", "og:image", resolvedImage);
    output = upsertMetaTag(output, "name", "twitter:image", resolvedImage);
  }

  if (meta.ogImageAlt !== undefined) {
    output = upsertMetaTag(output, "property", "og:image:alt", meta.ogImageAlt);
  }

  if (meta.robots !== undefined) {
    output = upsertMetaTag(output, "name", "robots", meta.robots);
  }

  return output;
}

export async function prerenderStaticPages(rootDir: string, clientOutDir: string): Promise<readonly string[]> {
  const indexHtmlPath = join(clientOutDir, "index.html");
  if (!existsSync(indexHtmlPath)) {
    throw new Error(`Expected client build output at "${indexHtmlPath}" before prerendering.`);
  }

  const templateHtml = readFileSync(indexHtmlPath, "utf8");
  const tempOutDir = join(rootDir, "node_modules", ".tmp", "prerender");

  rmSync(tempOutDir, { recursive: true, force: true });

  try {
    await build({
      configFile: false,
      root: rootDir,
      logLevel: "silent",
      plugins: [react()],
      resolve: {
        tsconfigPaths: true,
      },
      build: {
        ssr: resolve(rootDir, "router/entry-server.tsx"),
        outDir: tempOutDir,
        emptyOutDir: true,
        copyPublicDir: false,
        rollupOptions: {
          output: {
            format: "es",
            entryFileNames: "entry-server.mjs",
          },
        },
      },
    });

    const bundleUrl = `${pathToFileURL(join(tempOutDir, "entry-server.mjs")).href}?t=${String(Date.now())}`;
    const rawModule: unknown = await import(bundleUrl);
    const { prerenderRoutes, renderPage } = parseServerEntryModule(rawModule);

    if (prerenderRoutes.length === 0) {
      // Validate SPA_ROUTES in src/app.tsx even when no static pages exist.
      renderPage("/");
      return [];
    }

    const writtenPaths: string[] = [];

    for (const route of prerenderRoutes) {
      const appHtml = renderPage(route.path);
      const renderedHtml = injectPrerenderedHtml(templateHtml, {
        routePath: route.path,
        appHtml,
        meta: route.meta,
      });

      const outputPath = resolveOutputHtmlPath(clientOutDir, route.path);
      mkdirSync(dirname(outputPath), { recursive: true });
      writeFileSync(outputPath, renderedHtml, "utf8");
      writtenPaths.push(route.path);
    }

    return writtenPaths;
  } finally {
    rmSync(tempOutDir, { recursive: true, force: true });
  }
}

export function prerenderPlugin(): Plugin {
  let rootDir = process.cwd();

  return {
    name: "gib:prerender",
    apply: "build",
    configResolved(config) {
      rootDir = config.root;
    },
    async closeBundle() {
      if (this.environment.name !== "client") {
        return;
      }

      const clientOutDir = resolve(rootDir, this.environment.config.build.outDir);
      const routes = await prerenderStaticPages(rootDir, clientOutDir);

      if (routes.length > 0) {
        this.environment.logger.info(`✓ Prerendered ${String(routes.length)} static route(s): ${routes.join(", ")}`);
      }
    },
  };
}
