import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const soak = process.argv.includes("--soak");
const result = spawnSync(
  process.execPath,
  [
    require.resolve("@playwright/test/cli"),
    "test",
    "--config",
    "playwright.match.config.ts",
    soak
      ? "tests/browser/full-match.spec.ts"
      : "tests/browser/complete-match.spec.ts",
    "--project=desktop",
    ...process.argv.slice(2).filter((arg) => arg !== "--soak"),
  ],
  { stdio: "inherit", env: { ...process.env, RUN_FULL_MATCH: "1" } },
);

if (result.error) console.error(result.error);
process.exitCode = result.status ?? 1;
