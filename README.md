# Gib

**Gib** is a full-stack edge application template powered by React, Hono, and Cloudflare Workers. It includes a self-contained, token-driven UI system built on Base UI and Tailwind CSS v4 where colors, theme polarity, typography, geometry, elevation, density, control proportions, focus rings, hit targets, and motion are all controlled via CSS variables—allowing new projects to adopt a completely different visual identity by overriding tokens in `src/styles/` without touching `ui/`.

## Styling Architecture

- **`ui/styles/`** — Self-contained design system stylesheet contract imported via `ui/styles/index.css`. Defines neutral `@theme default` tokens, structural control/spacing/hit-target/focus utilities, motion utilities, and baseline `:root` control geometry and light/dark `color-scheme` rules so `ui/` has zero dependency on `src/`.
- **`src/styles/`** — Application-level theme overrides (`@theme`) and project-specific tokens, utilities, motion rules, and canvas styles. Removing or replacing `src/styles/` leaves all `ui/` primitives functional with neutral, WCAG AA-compliant defaults.

## Secrets & Environment Variables

Local secrets (`.dev.vars`) are stored outside the repository at `~/.config/gib-secrets/<project-name>/` via Vite's `envDir` so AI agents cannot read API keys from the workspace. See [SECRETS.md](./SECRETS.md) for the full setup checklist when cloning Gib for a new project.

## Library Stack

- React > https://react.dev/
- Base UI > https://base-ui.com/
- Tailwind CSS > https://tailwindcss.com/
- cn > https://github.com/shadcn-ui/cn
- Phosphor Icons > https://phosphoricons.com/
- Zustand > https://zustand.docs.pmnd.rs/
- Valibot > https://valibot.dev/
- Hono > https://hono.dev/
- Cloudflare CLI > https://developers.cloudflare.com/cf/get-started/
- Vite > https://vite.dev/
- Oxlint > https://oxc.rs/docs/guide/usage/linter.html
- Oxfmt > https://oxc.rs/docs/guide/usage/formatter.html
- Vitest > https://vitest.dev/
- Babel > https://babel.dev/
- TypeScript > https://www.typescriptlang.org/

### Plugins

- oxlint-tailwindcss > https://github.com/sergioazoc/oxlint-tailwindcss

## TODO

- [ ] Build and publish a personal scaffolding CLI (e.g., `@zerdalu/getir` or `pnpm create @zerdalu/gib`) to bootstrap new projects from this template:
  - Shallow clone `git@github.com:zerdalu/gib.git` over SSH into the target directory and remove `.git`
  - Replace `"name": "gib"` in `package.json` and `cloudflare.config.ts` with the new project name
  - Update `<title>` in `index.html` and remove the template domain route from `cloudflare.config.ts`
  - Initialize a fresh Git repository (`git init`) and install dependencies (`pnpm install`)
