import App from "@/app";
import type { PageMeta } from "@router/matching";
import { STATIC_PAGES } from "@router/static-pages";
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";

export interface PrerenderRouteDescriptor {
  readonly path: string;
  readonly filePath: string;
  readonly meta?: PageMeta;
}

export const prerenderRoutes: readonly PrerenderRouteDescriptor[] = STATIC_PAGES.map((page) => ({
  path: page.path,
  filePath: page.filePath,
  meta: page.meta,
}));

export function renderPage(pathname: string): string {
  return renderToString(
    <StrictMode>
      <App initialPath={pathname} />
    </StrictMode>,
  );
}
