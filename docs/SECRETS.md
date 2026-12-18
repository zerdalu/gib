# Secrets & Environment Variables

This template keeps local API keys and secrets **outside the repository** so AI agents, editors, and accidental git operations cannot read them from the workspace, while `pnpm dev` (`cf dev` / Vite) still loads them automatically.

## What Is Configured in the Template

1. **No `.dev.vars` in the repository root**
   - `.dev.vars*` remains in `.gitignore` as a fallback safety net.
2. **External `envDir` via `tools/secrets.ts` and `vite.config.ts`**
   - `tools/secrets.ts` exports `resolveSecretsEnvDir()`, which reads and validates `"name"` from `package.json` and returns:
     ```text
     ~/.esrar/<project-name>
     ```
   - `vite.config.ts` imports `resolveSecretsEnvDir` from `./tools/secrets.ts` and passes `envDir: resolveSecretsEnvDir()` to `defineConfig(...)`.
   - Both Vite and `@cloudflare/vite-plugin` load `.dev.vars` (and `.env*`) from `envDir` automatically and watch it for changes during `pnpm dev`.
3. **Node TypeScript coverage in `tsconfig.node.json`**
   - `tsconfig.node.json` includes `"tools"` so `tsc -b` and type-aware Oxlint typecheck `tools/secrets.ts`.
4. **Zed IDE fallback protection in `.zed/settings.json`**
   - `private_files` includes `**/.dev.vars*` alongside Zed's default sensitive file patterns (`**/.env*`, `**/*.pem`, `**/*.key`, `**/*.cert`, `**/*.crt`, `**/secrets.yml`), blocking Zed's built-in agent from reading a `.dev.vars` file if one is ever recreated inside the workspace.

---

## Implementing in an Existing Project

Use this section to retrofit projects scaffolded from Gib before this secrets mechanism existed.

> **Rules for implementing agents:**
>
> - Implement every file path, export name, import specifier, and config entry below **verbatim**—do not rename `tools/secrets.ts`, `resolveSecretsEnvDir`, or `.esrar`, and do not substitute `XDG_CONFIG_HOME` or add extra indirection.
> - **Never** read, list, create, edit, move, or delete `~/.esrar/`, `.dev.vars*`, or `.env*` files. If the project already has an in-repo `.dev.vars*` file, leave moving and deleting it to the user in their own terminal.

### 1. Create `tools/secrets.ts`

Create `tools/secrets.ts` at the project root with these exact contents:

```ts
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export function resolveSecretsEnvDir(): string {
  const pkg: unknown = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const projectName =
    typeof pkg === "object" && pkg !== null && "name" in pkg && typeof pkg.name === "string" ? pkg.name.trim() : "";

  if (!projectName) {
    throw new Error('package.json must define a non-empty "name" field.');
  }

  return join(homedir(), ".esrar", projectName);
}
```

Requirements to preserve verbatim:

- File path must be `tools/secrets.ts` (one directory below root so `new URL("../package.json", import.meta.url)` resolves to the root `package.json`).
- Keep the `node:` protocol specifiers (`node:fs`, `node:os`, `node:path`).
- Keep the `unknown` parse + runtime validation so `package.json` missing or blank `"name"` fails fast with an explicit error and satisfies strict type-aware linting (no unsafe `any` or unchecked casts).
- Return `join(homedir(), ".esrar", projectName)` with no `XDG_CONFIG_HOME` or repo-specific prefix (so search-and-replacing the project name never breaks the secrets root folder).

### 2. Update `vite.config.ts`

1. Add the import with the explicit `.ts` extension:

   ```ts
   import { resolveSecretsEnvDir } from "./tools/secrets.ts";
   ```

2. Add `envDir: resolveSecretsEnvDir()` to the top-level config object passed to `defineConfig(...)`.
3. Remove any previous inline `envDir` or `package.json` secret-path code if present, while preserving all existing `plugins`, `resolve`, `environments`, and other project-specific options.

Reference `vite.config.ts`:

```ts
import { defineConfig } from "vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { resolveSecretsEnvDir } from "./tools/secrets.ts";

// https://vite.dev/config/
export default defineConfig({
  envDir: resolveSecretsEnvDir(),
  plugins: [
    tailwindcss(),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    cloudflare({ viteEnvironment: { name: "worker" } }),
  ],
  resolve: {
    tsconfigPaths: true,
  },
  environments: {
    worker: { build: { sourcemap: true } },
  },
});
```

### 3. Update `tsconfig.node.json`

1. Add `"tools"` to the `"include"` array so `tsc -b` and type-aware Oxlint check `tools/secrets.ts` (preserve any other existing entries such as `"vite.config.ts"` and `"vitest.config.ts"`):

   ```json
   "include": ["vite.config.ts", "vitest.config.ts", "tools"]
   ```

2. Verify `compilerOptions` in `tsconfig.node.json` includes:
   - `"types": ["node"]` (for `node:fs`, `node:os`, `node:path`)
   - `"allowImportingTsExtensions": true` and `"noEmit": true` (required for `import { resolveSecretsEnvDir } from "./tools/secrets.ts"`)
   - `"module": "nodenext"` (or `"module": "esnext"` with `"moduleResolution": "bundler"` if the older project uses bundler mode)

Reference `tsconfig.node.json`:

```json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.node.tsbuildinfo",
    "target": "es2023",
    "lib": ["ES2023"],
    "types": ["node"],
    "skipLibCheck": true,

    /* Bundler mode */
    "strict": true,
    "module": "nodenext",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,

    /* Linting */
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "erasableSyntaxOnly": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["vite.config.ts", "vitest.config.ts", "tools"]
}
```

### 4. Verify `.gitignore`

Confirm `.gitignore` contains:

```gitignore
.dev.vars*
```

If `.dev.vars*` is missing, add it. Do not inspect or modify any existing `.dev.vars*` file in the repository—inform the user to move it to `~/.esrar/<project-name>/.dev.vars` (with `chmod 700 ~/.esrar ~/.esrar/<project-name>` and `chmod 600 ~/.esrar/<project-name>/.dev.vars`) and remove the in-repo copy manually.

### 5. Update `.zed/settings.json`

If the repository has `.zed/settings.json`, ensure top-level `"private_files"` includes `"**/.dev.vars*"` alongside Zed's default sensitive patterns:

```json
"private_files": ["**/.env*", "**/.dev.vars*", "**/*.pem", "**/*.key", "**/*.cert", "**/*.crt", "**/secrets.yml"]
```

### 6. Verify the implementation

Run these checks from the project root and confirm all pass with zero errors:

1. Confirm `tools/secrets.ts` resolves to `<homedir>/.esrar/<package.json name>`:

   ```bash
   node -e 'import("./tools/secrets.ts").then((m) => console.log(m.resolveSecretsEnvDir()))'
   ```

2. Confirm linting, formatting, tests, typechecking, and production build pass (Vite loads `vite.config.ts` and `tools/secrets.ts` during build):

   ```bash
   pnpm run lint
   pnpm run fmt:check
   pnpm run test
   pnpm run build
   ```

   _(If an older project does not have `fmt:check` or `lint` scripts, run `pnpm exec tsc -b` and `pnpm run build` at minimum.)_

---

## Setup for a Newly Cloned Project

Follow these steps whenever you clone Gib to start a new project:

### 1. Rename the project

Update `"name"` in `package.json` (and `worker.name` in `cloudflare.config.ts`) to your new project name, e.g. `my-app`:

```json
{
  "name": "my-app"
}
```

`tools/secrets.ts` (imported by `vite.config.ts`) automatically resolves the secrets folder from `package.json`'s `"name"`:

- `"my-app"` → `~/.esrar/my-app`
- `"@scope/my-app"` → `~/.esrar/@scope/my-app`

### 2. Create the external secrets folder and `.dev.vars`

Run this in your terminal (replace `my-app` with your `package.json` `"name"`):

```bash
PROJECT_NAME="my-app"
SECRETS_DIR="$HOME/.esrar/$PROJECT_NAME"

mkdir -p "$SECRETS_DIR"
chmod 700 "$HOME/.esrar" "$SECRETS_DIR"
touch "$SECRETS_DIR/.dev.vars"
chmod 600 "$SECRETS_DIR/.dev.vars"
```

> Permissions `700` (directory) and `600` (file) ensure only your Linux user can read or traverse the secrets directory.

### 3. Declare secrets in `cloudflare.config.ts`

Declare every Worker secret explicitly with `bindings.secret()` under `worker.env` in `cloudflare.config.ts`:

```ts
import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    // ...
    env: {
      ASSETS: bindings.assets(),
      OPENAI_API_KEY: bindings.secret(),
      STRIPE_SECRET_KEY: bindings.secret(),
    },
  },
});
```

Then regenerate TypeScript types:

```bash
pnpm run cf-typegen
```

Why declare `bindings.secret()` explicitly?

- Generates strongly typed properties on `CloudflareBindings` in `.cloudflare/types/index.d.ts` without relying on `.dev.vars` type inference.
- Enables local dev validation so `cf dev` warns immediately if a required secret is missing from `.dev.vars`.

> Older clones that still use `wrangler.jsonc` / `wrangler.toml` instead of `cloudflare.config.ts` also load `.dev.vars` automatically from Vite's `envDir` via `@cloudflare/vite-plugin`.

### 4. Add secret values to `.dev.vars`

Open `~/.esrar/<project-name>/.dev.vars` in a terminal editor (outside the project workspace) and add your key/value pairs:

```dotenv
OPENAI_API_KEY=sk-...
STRIPE_SECRET_KEY=sk_test_...
```

- Mode-specific files (for example `.dev.vars.staging` when running with `--mode staging`) are also supported in the same folder and take precedence over `.dev.vars`.
- Changes to `.dev.vars` automatically trigger a Vite dev server restart.

### 5. Access secrets in the Worker

In `worker/` (Hono handlers typed with `{ Bindings: CloudflareBindings }`), read secrets from `c.env`:

```ts
app.post("/api/example", async (c) => {
  const apiKey = c.env.OPENAI_API_KEY;
  // ...
});
```

Start the dev server to verify everything loads without missing-secret warnings:

```bash
pnpm dev
```

---

## Important Rules & Edge Cases

### Never put secrets in `VITE_*` variables

- Variables prefixed with `VITE_` are statically embedded into the client-side browser bundle and are publicly visible.
- Keep all API keys as Worker secrets (`bindings.secret()` in `cloudflare.config.ts` + `.dev.vars`) and call third-party APIs from `worker/`.
- Because `envDir` is set globally in `vite.config.ts`, any local `.env` / `.env.local` files for non-secret `VITE_*` variables are also resolved from `~/.esrar/<project-name>/`.

### Production secrets (Cloudflare)

`~/.esrar/<project-name>/.dev.vars` is **for local development only** (`pnpm dev` / `pnpm preview`). Before or after deploying with `pnpm run deploy`, set production secrets on Cloudflare directly (via the Cloudflare dashboard or CLI):

```bash
pnpm exec cf workers secrets update OPENAI_API_KEY --type secret_text --text "..."
```

_(Or inspect `pnpm exec cf workers secrets bulk-edit --help` when updating multiple secrets at once. Older projects using Wrangler use `pnpm exec wrangler secret put OPENAI_API_KEY`.)_

### Optional process-env fallback

If `.dev.vars` does not exist in `envDir`, `@cloudflare/vite-plugin` falls back to `process.env` for declared `bindings.secret()` entries. This allows you to inject secrets ephemerally via tools like `sops exec-env` or `op run` if needed.

---

## Recommended One-Time Global Zed Guardrails

In addition to this repo's `.zed/settings.json` (`private_files`) and manually reviewing shell commands, you can add global deny rules in `~/.config/zed/settings.json` so Zed's built-in agent can never touch your secrets directory even by mistake:

```json
{
  "private_files": ["**/.env*", "**/.dev.vars*", "**/*.pem", "**/*.key", "**/*.cert", "**/*.crt", "**/secrets.yml"],
  "agent": {
    "tool_permissions": {
      "tools": {
        "read_file": {
          "always_deny": [{ "pattern": "\\.esrar" }, { "pattern": "\\.dev\\.vars" }]
        },
        "edit_file": {
          "always_deny": [{ "pattern": "\\.esrar" }, { "pattern": "\\.dev\\.vars" }]
        },
        "terminal": {
          "always_deny": [{ "pattern": "\\.esrar" }, { "pattern": "\\.dev\\.vars" }]
        }
      }
    }
  }
}
```

### Operational habit to maintain

Because `pnpm dev` loads your real keys into the local Worker runtime, review agent edits in `worker/`, `tools/secrets.ts`, and `vite.config.ts` before starting or refreshing the dev server to ensure no code logs or returns `c.env.<SECRET>` in terminal output or HTTP responses.
