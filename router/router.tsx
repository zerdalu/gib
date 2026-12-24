import { RouterContext, type RouterContextValue } from "@router/context";
import {
  matchRoute,
  validateRoutes,
  type DynamicRoute,
  type PageMeta,
  type RouteMatch,
  type StaticPageEntry,
} from "@router/matching";
import { getBrowserLocationSnapshot, navigate, parseLocation, subscribeLocation } from "@router/navigation";
import {
  Suspense,
  createElement,
  useEffect,
  useSyncExternalStore,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from "react";

export interface AppRouterProps {
  readonly staticPages: readonly StaticPageEntry[];
  readonly dynamicRoutes?: readonly DynamicRoute[];
  readonly notFound: ComponentType;
  readonly initialPath?: string;
  readonly defaultTitle?: string;
  readonly suspenseFallback?: ReactNode;
}

const EMPTY_DYNAMIC_ROUTES: readonly DynamicRoute[] = [];

function resolveActiveMeta(match: RouteMatch): PageMeta | undefined {
  switch (match.kind) {
    case "static":
      return match.page.meta;
    case "dynamic":
      return match.route.meta;
    case "not-found":
      return undefined;
    default: {
      const _exhaustive: never = match;
      throw new Error(`Unhandled route match kind: ${JSON.stringify(_exhaustive)}`);
    }
  }
}

function renderMatchedRoute(match: RouteMatch, notFound: ComponentType): ReactElement {
  switch (match.kind) {
    case "static":
      return createElement(match.page.component);
    case "dynamic":
      return createElement(match.route.component);
    case "not-found":
      return createElement(notFound);
    default: {
      const _exhaustive: never = match;
      throw new Error(`Unhandled route match kind: ${JSON.stringify(_exhaustive)}`);
    }
  }
}

export function AppRouter({
  staticPages,
  dynamicRoutes = EMPTY_DYNAMIC_ROUTES,
  notFound,
  initialPath,
  defaultTitle = "Gib",
  suspenseFallback = null,
}: AppRouterProps): ReactElement {
  validateRoutes(staticPages, dynamicRoutes);

  const serverSnapshot = initialPath ?? "/";
  const browserHref = useSyncExternalStore(subscribeLocation, getBrowserLocationSnapshot, () => serverSnapshot);
  const activeHref = initialPath ?? browserHref;
  const location = parseLocation(activeHref);
  const match = matchRoute(location.pathname, staticPages, dynamicRoutes);
  const activeMeta = resolveActiveMeta(match);
  const matchedElement = renderMatchedRoute(match, notFound);

  const nextTitle = activeMeta?.title ?? defaultTitle;
  const nextDescription = activeMeta?.description;

  useEffect(() => {
    document.title = nextTitle;

    if (nextDescription !== undefined) {
      const descriptionMeta = document.querySelector('meta[name="description"]');
      if (descriptionMeta !== null) {
        descriptionMeta.setAttribute("content", nextDescription);
      }
    }
  }, [nextTitle, nextDescription]);

  const contextValue: RouterContextValue = {
    location,
    params: match.params,
    navigate,
  };

  return (
    <RouterContext.Provider value={contextValue}>
      <Suspense fallback={suspenseFallback}>{matchedElement}</Suspense>
    </RouterContext.Provider>
  );
}
