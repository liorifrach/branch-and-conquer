import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const result = spawnSync(
  process.execPath,
  [
    require.resolve("@playwright/test/cli"),
    "test",
    "tests/browser/full-match.spec.ts",
    "--project=desktop",
    ...process.argv.slice(2),
  ],
  { stdio: "inherit", env: { ...process.env, RUN_FULL_MATCH: "1" } },
);

if (result.error) console.error(result.error);
process.exitCode = result.status ?? 1;
