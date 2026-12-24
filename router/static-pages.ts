import {
  PageMetaSchema,
  isIgnoredPageFile,
  resolveStaticPagePath,
  validateRoutes,
  type PageMeta,
  type StaticPageEntry,
} from "@router/matching";
import type { ComponentType } from "react";
import * as v from "valibot";

interface PageModuleShape {
  readonly default: ComponentType;
  readonly meta?: PageMeta;
}

function isComponentType(value: unknown): value is ComponentType {
  return typeof value === "function";
}

function parsePageModule(filePath: string, mod: unknown): PageModuleShape {
  if (typeof mod !== "object" || mod === null || !("default" in mod) || !isComponentType(mod.default)) {
    throw new Error(`Static page "${filePath}" must default-export a React component.`);
  }

  let parsedMeta: PageMeta | undefined;
  if ("meta" in mod && mod.meta !== undefined) {
    const result = v.safeParse(PageMetaSchema, mod.meta);
    if (!result.success) {
      throw new Error(`Static page "${filePath}" has an invalid "meta" export: ${result.issues[0].message}`);
    }
    parsedMeta = result.output;
  }

  return {
    default: mod.default,
    meta: parsedMeta,
  };
}

const rawStaticPageModules = import.meta.glob<unknown>("/src/pages/**/*.tsx", { eager: true });

function loadStaticPages(): readonly StaticPageEntry[] {
  const entries: StaticPageEntry[] = [];

  for (const [globKey, rawModule] of Object.entries(rawStaticPageModules)) {
    const relativePath = globKey.replace(/^\/src\/pages\//, "");
    if (isIgnoredPageFile(relativePath)) {
      continue;
    }

    const filePath = `src/pages/${relativePath}`;
    const routePath = resolveStaticPagePath(relativePath);
    const parsedModule = parsePageModule(filePath, rawModule);

    entries.push({
      filePath,
      path: routePath,
      component: parsedModule.default,
      meta: parsedModule.meta,
    });
  }

  entries.sort((left, right) => left.path.localeCompare(right.path));
  validateRoutes(entries, []);
  return entries;
}

export const STATIC_PAGES: readonly StaticPageEntry[] = loadStaticPages();
