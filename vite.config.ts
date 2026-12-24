import { defineConfig } from "vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { prerenderPlugin } from "./tools/prerender.ts";
import { resolveSecretsEnvDir } from "./tools/secrets.ts";

// https://vite.dev/config/
export default defineConfig({
  envDir: resolveSecretsEnvDir(),
  plugins: [
    tailwindcss(),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    cloudflare({ viteEnvironment: { name: "worker" } }),
    prerenderPlugin(),
  ],
  resolve: {
    tsconfigPaths: true,
  },
  environments: {
    worker: { build: { sourcemap: true } },
  },
});
