export { useLocation, useNavigate, useParam, useParams, useRouter, type RouterContextValue } from "@router/context";
export { Link, type LinkProps } from "@router/link";
export {
  PageMetaSchema,
  isIgnoredPageFile,
  isReservedApiPath,
  matchDynamicPattern,
  matchRoute,
  normalizePathname,
  resolveStaticPagePath,
  validateDynamicPattern,
  validateRoutes,
  type DynamicRoute,
  type DynamicRouteMatch,
  type NotFoundRouteMatch,
  type PageMeta,
  type RouteMatch,
  type RouteParams,
  type StaticPageEntry,
  type StaticRouteMatch,
} from "@router/matching";
export { isExternalHref, navigate, parseLocation, type NavigateOptions, type RouterLocation } from "@router/navigation";
export { AppRouter, type AppRouterProps } from "@router/router";
export { STATIC_PAGES } from "@router/static-pages";
