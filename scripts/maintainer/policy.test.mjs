import { test } from "node:test";
import assert from "node:assert/strict";
import { controlChanges, requirementsFor, maintenanceOnly } from "./policy.mjs";

test("ordinary game changes remain open, while maintainer controls need an additional control review", () => {
  assert.deepEqual(
    controlChanges([
      { filename: "apps/web/src/ui/new-panel.ts" },
      { filename: "packages/content/src/maps/new-map.ts" },
      { filename: "tests/browser/feature.spec.ts" },
    ]),
    [],
  );
  assert.deepEqual(
    controlChanges([
      { filename: ".github/workflows/ci.yml" },
      { filename: "package.json" },
      {
        filename: "renamed.mjs",
        previous_filename: "scripts/maintainer/gate.mjs",
      },
    ]),
    [".github/workflows/ci.yml", "package.json", "scripts/maintainer/gate.mjs"],
  );
});

test("gameplay, new modules, shared contracts, and test/build configuration require a complete match", () => {
  for (const filename of [
    "packages/simulation/src/new-system.ts",
    "packages/content/src/maps/new-map.ts",
    "packages/shared/src/state.ts",
    "packages/computer-ai/src/index.ts",
    "apps/web/src/input/BattlefieldInput.ts",
    "tests/browser/full-match.spec.ts",
    "apps/web/vite.config.ts",
    "packages/simulation/package.json",
    "playwright.production.config.ts",
    "pnpm-lock.yaml",
  ])
    assert.ok(
      requirementsFor([{ filename }]).commands.includes("pnpm test:match"),
      filename,
    );
  for (const filename of [
    "README.md",
    "apps/web/src/styles/header.css",
    "docs/student-guide.md",
  ])
    assert.equal(requirementsFor([{ filename }]).fullMatch, false, filename);
  assert.equal(
    requirementsFor([
      {
        filename: "docs/moved.txt",
        previous_filename: "packages/simulation/src/combat.ts",
      },
    ]).fullMatch,
    true,
  );
});
test("workspace manifests and configuration require additional control review without stopping autonomous maintenance", () => {
  for (const filename of [
    "apps/web/package.json",
    "packages/simulation/package.json",
    "apps/web/vite.config.ts",
    "new/package.json",
    "new/tsconfig.build.json",
    "new/wrangler.toml",
  ])
    assert.deepEqual(controlChanges([{ filename }]), [filename]);
  assert.equal(
    maintenanceOnly([
      { filename: "scripts/maintainer/recovery.mjs" },
      { filename: "docs/testing.md" },
    ]),
    true,
  );
  assert.equal(
    maintenanceOnly([{ filename: "apps/web/src/new-feature.ts" }]),
    false,
  );
  assert.equal(maintenanceOnly([]), false);
});
