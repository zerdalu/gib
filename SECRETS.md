# Secrets & Environment Variables

This template keeps local API keys and secrets **outside the repository** so AI agents, editors, and accidental git operations cannot read them from the workspace, while `pnpm dev` (`cf dev` / Vite) still loads them automatically.

## What Is Configured in the Template

1. **No `.dev.vars` in the repository root**
   - `.dev.vars*` remains in `.gitignore` as a fallback safety net.
2. **External `envDir` in `vite.config.ts`**
   - `vite.config.ts` reads `"name"` from `package.json` and points Vite's `envDir` to:
     ```text
     ${XDG_CONFIG_HOME:-~/.config}/gib-secrets/<project-name>
     ```
   - On a standard Debian setup, this resolves to `~/.config/gib-secrets/<project-name>`.
   - Both Vite and `@cloudflare/vite-plugin` load `.dev.vars` (and `.env*`) from `envDir` automatically and watch it for changes during `pnpm dev`.
3. **Zed IDE fallback protection in `.zed/settings.json`**
   - `private_files` includes `**/.dev.vars*` alongside Zed's default sensitive file patterns (`**/.env*`, `**/*.pem`, `**/*.key`, `**/*.cert`, `**/*.crt`, `**/secrets.yml`), blocking Zed's built-in agent from reading a `.dev.vars` file if one is ever recreated inside the workspace.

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

`vite.config.ts` automatically resolves the secrets folder from `package.json`'s `"name"`:

- `"my-app"` → `~/.config/gib-secrets/my-app`
- `"@scope/my-app"` → `~/.config/gib-secrets/@scope/my-app`

### 2. Create the external secrets folder and `.dev.vars`

Run this in your terminal (replace `my-app` with your `package.json` `"name"`):

```bash
PROJECT_NAME="my-app"
SECRETS_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/gib-secrets/$PROJECT_NAME"

mkdir -p "$SECRETS_DIR"
chmod 700 "${XDG_CONFIG_HOME:-$HOME/.config}/gib-secrets" "$SECRETS_DIR"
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

### 4. Add secret values to `.dev.vars`

Open `~/.config/gib-secrets/<project-name>/.dev.vars` in a terminal editor (outside the project workspace) and add your key/value pairs:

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
- Because `envDir` is set globally in `vite.config.ts`, any local `.env` / `.env.local` files for non-secret `VITE_*` variables are also resolved from `~/.config/gib-secrets/<project-name>/`.

### Production secrets (Cloudflare)

`~/.config/gib-secrets/<project-name>/.dev.vars` is **for local development only** (`pnpm dev` / `pnpm preview`). Before or after deploying with `pnpm run deploy`, set production secrets on Cloudflare directly (via the Cloudflare dashboard or CLI):

```bash
pnpm exec cf workers secrets update OPENAI_API_KEY --type secret_text --text "..."
```

_(Or inspect `pnpm exec cf workers secrets bulk-edit --help` when updating multiple secrets at once.)_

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
          "always_deny": [{ "pattern": "gib-secrets" }, { "pattern": "\\.dev\\.vars" }]
        },
        "edit_file": {
          "always_deny": [{ "pattern": "gib-secrets" }, { "pattern": "\\.dev\\.vars" }]
        },
        "terminal": {
          "always_deny": [{ "pattern": "gib-secrets" }, { "pattern": "\\.dev\\.vars" }]
        }
      }
    }
  }
}
```

### Operational habit to maintain

Because `pnpm dev` loads your real keys into the local Worker runtime, review agent edits in `worker/` and `vite.config.ts` before starting or refreshing the dev server to ensure no code logs or returns `c.env.<SECRET>` in terminal output or HTTP responses.
