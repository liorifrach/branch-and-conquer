import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CONSTRUCTIBLE_KINDS,
  UNIT_KINDS,
} from "../../packages/content/src/index";
import {
  groupProductionUnits,
  productionGroupOf,
} from "../../apps/web/src/ui/production-groups";

const ROOT = resolve(__dirname, "../..");
const readRepo = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

describe("UI design system standards", () => {
  it("assigns every trainable unit to a valid command tab group without duplicates", () => {
    const groups = groupProductionUnits();
    const listed = groups.flatMap((group) => group.kinds);
    expect(new Set(listed).size).toBe(listed.length);
    for (const kind of UNIT_KINDS) {
      expect(["infantry", "vehicles", "support", "ships"]).toContain(
        productionGroupOf(kind),
      );
      expect(listed).toContain(kind);
    }
  });

  it("registers portrait or 3D sprite coverage for every unit and constructible building", () => {
    const units3d = readRepo("apps/web/src/art/units3d/index.ts");
    const presentation = readRepo("apps/web/src/art/presentation.ts");
    for (const kind of UNIT_KINDS) {
      expect(
        units3d.includes(`"${kind}"`) || units3d.includes(`${kind}:`),
        `missing 3D portrait/sprite entry for "${kind}" in apps/web/src/art/units3d/index.ts`,
      ).toBe(true);
    }
    for (const kind of CONSTRUCTIBLE_KINDS) {
      const has3d =
        units3d.includes(`"${kind}"`) || units3d.includes(`${kind}:`);
      const has2d =
        presentation.includes(`"${kind}":`) ||
        presentation.includes(`${kind}:`);
      expect(
        has3d || has2d,
        `missing portrait/sprite entry for "${kind}" in units3d/index.ts or presentation.ts`,
      ).toBe(true);
    }
  });

  it("defines all core CSS design tokens in base.css", () => {
    const baseCss = readRepo("apps/web/src/styles/base.css");
    for (const token of [
      "--font-display",
      "--font-body",
      "--surface-base",
      "--surface-panel",
      "--surface-card",
      "--surface-recessed",
      "--border-panel",
      "--border-subtle",
      "--accent",
      "--accent-active",
      "--gold-cost",
      "--danger-border",
      "--danger-accent",
      "--topbar-height",
    ]) {
      expect(baseCss, `missing design token ${token}`).toContain(`${token}:`);
    }
  });

  it("keeps centralized HQ actions out of .order-actions in layout.ts", () => {
    const layout = readRepo("apps/web/src/ui/layout.ts");
    const orderActions = layout.match(
      /<div class="order-actions">[\s\S]*?<\/div>/,
    )?.[0];
    expect(orderActions).toBeTruthy();
    for (const forbidden of [
      'id="airstrike"',
      'id="strike-drone"',
      'id="base-blast"',
      "researchButton()",
      "baseBlastButton()",
      "buildButtons()",
    ]) {
      expect(
        orderActions,
        `HQ action "${forbidden}" must live in command tabs, not .order-actions`,
      ).not.toContain(forbidden);
    }
  });

  it("does not leak full-width grid-column rules onto command-tab tile buttons", () => {
    const css = readRepo("apps/web/src/styles/command-panel.css");
    const fullWidthBlock = css.match(/[\s\S]*?grid-column:\s*1\s*\/\s*-1;/g);
    expect(fullWidthBlock).toBeTruthy();
    for (const block of fullWidthBlock ?? []) {
      const selector = block.split("{").at(-2) ?? "";
      for (const tabButton of [
        ".build-button",
        "#airstrike",
        "#strike-drone",
        "#base-blast",
        "#research-sentinel-weapons",
      ]) {
        expect(selector).not.toContain(tabButton);
      }
    }
  });
});
