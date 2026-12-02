import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { defineConfig } from "vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";

const { name: projectName } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as {
  name: string;
};
const configHome = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
const envDir = path.join(configHome, "gib-secrets", projectName);

// https://vite.dev/config/
export default defineConfig({
  envDir,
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
