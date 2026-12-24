# Routing & Prerendering

Gib ships a lightweight, zero-dependency **History API router** paired with a **build-time static prerenderer**. There is no runtime SSR on Cloudflare Workers—static SEO pages are compiled into plain `.html` files at build time and served straight from Cloudflare Static Assets, while interactive application routes run as a standard React SPA.

---

## Mental Model

One simple split governs every route in your application:

| Where it lives                    | How it is served                                                                          | Best for                                                                                                         |
| :-------------------------------- | :---------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------- |
| **`src/pages/*.tsx`**             | Automatically prerendered to static `.html` at build time and hydrated on the client      | Landing pages, marketing, pricing, docs, legal pages—anything crawlers and link previews should read immediately |
| **`SPA_ROUTES` in `src/app.tsx`** | Client-rendered SPA routes (supports `:param` segments and `React.lazy()` code splitting) | Dashboards, authenticated views, editors, and dynamic parameterized views                                        |
| **`worker/index.ts` (`/api/*`)**  | Handled by Hono on Cloudflare Workers (`runWorkerFirst: ["/api", "/api/*"]`)              | Backend endpoints, webhooks, and edge APIs                                                                       |

All routing and prerendering plumbing lives **outside `src/`** (just like `ui/` and `tools/`) so cloned workspaces stay focused on application code:

```text
router/                 # @router/* — Client History API router & build-time render entry
  index.ts              # Public barrel exports (AppRouter, Link, hooks, types)
  matching.ts           # Path normalization, :param matching, and clash validation
  navigation.ts         # Browser History API external store (pushState / popstate)
  context.ts            # RouterContext and hooks (useLocation, useNavigate, useParams, useParam)
  static-pages.ts       # Eager import.meta.glob discovery of /src/pages/**/*.tsx
  router.tsx            # <AppRouter> component
  link.tsx              # <Link> component
  entry-server.tsx      # Build-time renderToString(pathname) entry
tools/
  prerender.ts          # Vite plugin that prerenders src/pages/ during production builds
src/
  pages/                # Your prerendered static pages (e.g., index.tsx -> /)
  app.tsx               # Root providers + SPA_ROUTES + <AppRouter>
  main.tsx              # Client hydration / mount entry
  components/
    not-found.tsx       # Fallback 404 page
```

---

## 1. Prerendered Static Routes (`src/pages/`)

Drop any `.tsx` file into `src/pages/` to create a prerendered route—no manual route registration or prerender flags required.

### File-to-URL Mapping

| Source File                          | URL Path                | Built HTML Asset            |
| :----------------------------------- | :---------------------- | :-------------------------- |
| `src/pages/index.tsx`                | `/`                     | `index.html`                |
| `src/pages/about.tsx`                | `/about`                | `about.html`                |
| `src/pages/docs/index.tsx`           | `/docs`                 | `docs.html`                 |
| `src/pages/docs/getting-started.tsx` | `/docs/getting-started` | `docs/getting-started.html` |
| `src/pages/_components/hero.tsx`     | _(ignored)_             | _(none)_                    |
| `src/pages/about.test.tsx`           | _(ignored)_             | _(none)_                    |

**Ignore rules:**

- Any file or directory whose name starts with `_` (such as `src/pages/_components/` or `src/pages/_helpers.ts`) is ignored so you can colocate page-private helpers safely.
- Test and declaration files (`*.test.tsx`, `*.spec.tsx`, `*.d.ts`) are ignored.

### Creating a Static Page

Each static page default-exports a React component and may optionally export a `meta` object (`PageMeta`) for SEO and social tags:

```tsx
import { Link, type PageMeta } from "@router/index";
import type { ReactElement } from "react";

export const meta: PageMeta = {
  title: "Pricing — My App",
  description: "Simple, transparent pricing for teams of every size.",
  ogTitle: "Pricing — My App",
  ogDescription: "Simple, transparent pricing for teams of every size.",
};

export function PricingPage(): ReactElement {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <h1 className="font-title text-2xl font-heading">Pricing</h1>
      <Link to="/">Back to home</Link>
    </main>
  );
}

export default PricingPage;
```

> **Lint note:** `.oxlintrc.json` allows exporting `meta` alongside components under `src/pages/**` via `react/only-export-components` (`allowExportNames: ["meta"]`).

### Supported `PageMeta` Fields

`meta` is validated at load time with Valibot (`PageMetaSchema`):

| Field           | Required | Effect                                                                                                                                          |
| :-------------- | :------: | :---------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`         |   Yes    | Updates `<title>`, `og:title` (fallback), `twitter:title` (fallback), and client `document.title` on navigation                                 |
| `description`   |    No    | Updates `<meta name="description">`, `og:description` (fallback), `twitter:description` (fallback), and client description tag                  |
| `canonicalPath` |    No    | Overrides the path used for `<link rel="canonical">` and `og:url` (defaults to the route's own path combined with the origin from `index.html`) |
| `ogType`        |    No    | Updates `<meta property="og:type">`                                                                                                             |
| `ogTitle`       |    No    | Overrides `og:title` and `twitter:title` independently of `<title>`                                                                             |
| `ogDescription` |    No    | Overrides `og:description` and `twitter:description` independently of `description`                                                             |
| `ogImage`       |    No    | Updates `og:image` and `twitter:image` (relative paths resolve against the site origin)                                                         |
| `ogImageAlt`    |    No    | Updates `og:image:alt`                                                                                                                          |
| `robots`        |    No    | Injects or updates `<meta name="robots">` (e.g., `"noindex, nofollow"`)                                                                         |

### Optional Homepage Prerendering

- When **`src/pages/index.tsx` exists**, `/` is prerendered into the built `index.html` (source `index.html` in the repository root is never modified).
- If your project is a pure logged-in web app and shouldn't prerender `/`, simply **delete `src/pages/index.tsx`** and add `{ path: "/", component: ... }` to `SPA_ROUTES` in `src/app.tsx`. The built `index.html` stays an empty SPA shell automatically while any other pages in `src/pages/` (like `/privacy` or `/terms`) still prerender.

---

## 2. Dynamic SPA Routes (`src/app.tsx`)

Declare client-only or parameterized routes in `SPA_ROUTES` inside `src/app.tsx`. Because dynamic routes live in plain React code, you can compose layouts, auth guards, Zustand stores, and `React.lazy()` code splitting directly:

```tsx
import { NotFound } from "@/components/not-found";
import { AppRouter, STATIC_PAGES, type DynamicRoute } from "@router/index";
import { ToastProvider, TooltipProvider } from "@ui/index";
import { lazy, type ReactElement } from "react";

const DashboardPage = lazy(() => import("@/views/dashboard"));
const ProjectDetailPage = lazy(() => import("@/views/project-detail"));

const SPA_ROUTES: readonly DynamicRoute[] = [
  {
    path: "/dashboard",
    component: DashboardPage,
    meta: { title: "Dashboard" },
  },
  {
    path: "/projects/:id",
    component: ProjectDetailPage,
    meta: { title: "Project" },
  },
];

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
```

> **Tip:** Keep global React providers inside `src/app.tsx` rather than `src/main.tsx`. Because `router/entry-server.tsx` renders `<App />` directly, any provider you add in `src/app.tsx` automatically wraps both client rendering and build-time prerendering with zero duplication.

### Client Navigation & Hooks

Import everything from `@router/index`:

- **`<Link to="/about">`** — Renders a native `<a href>`. Intercepts unmodified primary clicks for client-side History API navigation, leaves `Cmd`/`Ctrl`/`Shift`/middle clicks, `download`, `target="_blank"`, and external URLs untouched, and automatically sets `aria-current="page"` when active. Supports `replace` and `scroll={false}`.
- **`useNavigate()`** — Programmatic navigation: `navigate("/dashboard", { replace: true })`.
- **`useLocation()`** — Returns `{ pathname, search, hash }`.
- **`useParams()`** — Returns a `ReadonlyMap<string, string>` of decoded `:param` segments.
- **`useParam(name)`** — Convenience accessor returning `string | undefined` (e.g., `const projectId = useParam("id")`).

```tsx
import { Link, useNavigate, useParam } from "@router/index";
import type { ReactElement } from "react";

export default function ProjectDetailPage(): ReactElement {
  const projectId = useParam("id");
  const navigate = useNavigate();

  return (
    <main>
      <h1>Project {projectId ?? "Unknown"}</h1>
      <Link to="/dashboard">All projects</Link>
      <button type="button" onClick={() => navigate("/", { replace: true })}>
        Exit
      </button>
    </main>
  );
}
```

### Customizing the 404 Page

Unmatched routes render the component passed to `notFound` on `<AppRouter>` (defaults to `src/components/not-found.tsx`). Edit that file directly to customize copy, layout, and recovery links.

---

## 3. Route Precedence & Clash Protection

Every time `<AppRouter>` initializes—during **`pnpm dev`**, **`pnpm test`**, and **`pnpm run build`** (even when `src/pages/` is empty)—`validateRoutes(staticPages, dynamicRoutes)` verifies the entire route table and throws immediately on conflicts:

| Condition                                  | Example                                                    | Result                                                 |
| :----------------------------------------- | :--------------------------------------------------------- | :----------------------------------------------------- |
| **Static ↔ Dynamic exact clash**           | `src/pages/about.tsx` + `{ path: "/about" }` in `app.tsx`  | **Throws error**                                       |
| **Static ↔ Static duplicate**              | `src/pages/about.tsx` + `src/pages/about/index.tsx`        | **Throws error**                                       |
| **Dynamic ↔ Dynamic duplicate**            | `{ path: "/dashboard" }` + `{ path: "/dashboard/" }`       | **Throws error**                                       |
| **Parameterized file in `src/pages/`**     | `src/pages/projects/[id].tsx`                              | **Throws error** (move dynamic params to `SPA_ROUTES`) |
| **Reserved `/api` prefix**                 | `src/pages/api.tsx` or `{ path: "/api/foo" }` in `app.tsx` | **Throws error** (shadowed by Worker `runWorkerFirst`) |
| **Wildcard `*` in `SPA_ROUTES`**           | `{ path: "/docs/*" }`                                      | **Throws error** (use `:param` segments + `notFound`)  |
| **Static page + broader `:param` pattern** | `src/pages/projects/new.tsx` + `{ path: "/projects/:id" }` | **Allowed** — static routes always match first         |

---

## 4. How Build-Time Prerendering Works

Prerendering is wired into `vite.config.ts` via `prerenderPlugin()` from `tools/prerender.ts`, so **`pnpm run build`**, **`pnpm run deploy`**, and **`vite build`** all run it automatically without any extra CLI command.

### Build Lifecycle

1. Vite builds the `worker` and `client` environments into `.cloudflare/output/v1/workers/default/`.
2. When the `client` environment finishes (`closeBundle`), `prerenderPlugin()` runs `prerenderStaticPages(rootDir, clientOutDir)`:
   - Reads the freshly built `index.html` (which already contains the hashed JS and CSS bundle tags) into memory as the HTML template.
   - Runs a fast, isolated Vite SSR build of `router/entry-server.tsx` into `node_modules/.tmp/prerender/` (using `configFile: false` so it doesn't recursively invoke `@cloudflare/vite-plugin`).
   - Renders each route in `src/pages/` via `renderToString(<StrictMode><App initialPath={path} /></StrictMode>)`, which also executes `validateRoutes()`.
   - Stamps `data-prerendered-path="/..."` on `<div id="root">`, injects the rendered HTML and escaped per-route `<head>` tags (`<title>`, `<meta>`, Open Graph, `<link rel="canonical">`), and writes flat `.html` files into the client assets directory.
   - Deletes `node_modules/.tmp/prerender/` in a `finally` block.

### Cloudflare Static Assets Routing

`cloudflare.config.ts` uses:

- `htmlHandling: "auto-trailing-slash"`
- `notFoundHandling: "single-page-application"`
- `runWorkerFirst: ["/api", "/api/*"]`

At runtime on Cloudflare's edge, incoming requests resolve as follows:

| Request           | What Cloudflare Does                                               | Worker Invoked? |
| :---------------- | :----------------------------------------------------------------- | :-------------: |
| `GET /`           | Serves prerendered `index.html` (`200 OK`)                         |       No        |
| `GET /about`      | Serves prerendered `about.html` (`200 OK`)                         |       No        |
| `GET /about/`     | Redirects to canonical `/about` (`auto-trailing-slash`)            |       No        |
| `GET /dashboard`  | Falls back to `index.html` (`single-page-application`), mounts SPA |       No        |
| `GET /api/health` | Runs Hono in `worker/index.ts` (`runWorkerFirst`)                  |       Yes       |

---

## 5. Hydration & Browser-State Hygiene

### Preventing Flash & Mismatches on Dynamic Routes

When `src/pages/index.tsx` exists, the built `index.html` contains the prerendered `/` markup inside `<div id="root" data-prerendered-path="/">`. If a user loads a non-prerendered SPA route like `/dashboard` directly, Cloudflare's SPA fallback serves that `index.html`.

Two lightweight safeguards keep this seamless:

1. **Pre-paint anti-flash script in `index.html`:** Runs synchronously right after `<div id="root">` before first paint. If `data-prerendered-path` doesn't match the current pathname, it clears `#root` and removes `data-prerendered-path` immediately—so users on `/dashboard` never flash the landing page, while crawlers and direct hits to `/` or `/about` keep the full prerendered DOM intact.
2. **Conditional hydration in `src/main.tsx`:** Calls `hydrateRoot()` only when `data-prerendered-path` matches the current pathname and `#root` has child nodes; otherwise calls `createRoot()`.

### Writing Prerender-Safe Components & Stores

Because every component rendered by a page in `src/pages/` runs once in Node during build-time prerendering:

- **Guard browser globals** (`window`, `document`, `navigator`, `localStorage`) inside `useEffect`, event handlers, or `typeof window !== "undefined"` checks.
- **Avoid initial-render hydration mismatches** when reading persisted browser state. For example, `src/stores/theme-store.ts` initializes Zustand's `theme` to `"system"` (so `useSyncExternalStore`'s `getServerSnapshot` matches the prerendered DOM during hydration) and applies the stored `localStorage` value right after store creation—avoiding both hydration warnings and `react/set-state-in-effect` lint violations.

---

## 6. Verification

```sh
pnpm test          # Runs router matching/clash tests, prerender HTML tests, and Worker API tests
pnpm run lint      # Runs type-aware Oxlint (including React Compiler and Tailwind rules)
pnpm run build     # Runs cf-typegen, tsc -b, cf build, and static prerendering
```

After `pnpm run build`, verify prerendered HTML outputs directly under:

```text
.cloudflare/output/v1/workers/default/assets/
```
