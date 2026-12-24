import { NotFound } from "@/components/not-found";
import { AppRouter, STATIC_PAGES, type DynamicRoute } from "@router/index";
import { ToastProvider, TooltipProvider } from "@ui/index";
import type { ReactElement } from "react";

const SPA_ROUTES: readonly DynamicRoute[] = [];

export interface AppProps {
  readonly initialPath?: string;
}

export function App({ initialPath }: AppProps): ReactElement {
  return (
    <TooltipProvider>
      <ToastProvider>
        <AppRouter
          staticPages={STATIC_PAGES}
          dynamicRoutes={SPA_ROUTES}
          notFound={NotFound}
          initialPath={initialPath}
          defaultTitle="Gib"
        />
      </ToastProvider>
    </TooltipProvider>
  );
}

export default App;
