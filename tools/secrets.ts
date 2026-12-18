import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export function resolveSecretsEnvDir(): string {
  const { name: projectName } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
    name: string;
  };

  return path.join(os.homedir(), ".esrar", projectName);
}
