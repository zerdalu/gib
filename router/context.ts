import type { RouteParams } from "@router/matching";
import type { NavigateOptions, RouterLocation } from "@router/navigation";
import { createContext, useContext } from "react";

export interface RouterContextValue {
  readonly location: RouterLocation;
  readonly params: RouteParams;
  readonly navigate: (to: string, options?: NavigateOptions) => void;
}

export const RouterContext = createContext<RouterContextValue | null>(null);

export function useRouter(): RouterContextValue {
  const context = useContext(RouterContext);
  if (context === null) {
    throw new Error("Router hooks must be called inside <AppRouter>.");
  }
  return context;
}

export function useLocation(): RouterLocation {
  return useRouter().location;
}

export function useNavigate(): (to: string, options?: NavigateOptions) => void {
  return useRouter().navigate;
}

export function useParams(): RouteParams {
  return useRouter().params;
}

export function useParam(name: string): string | undefined {
  return useRouter().params.get(name);
}
