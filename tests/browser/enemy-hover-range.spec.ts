import { expect, test } from "@playwright/test";
import { DEFINITIONS } from "../../packages/content/src/index";
import type { view as View } from "../../apps/web/src/game/session";
import { KEYBOARD_TEST_BUDGET, openGame } from "./keyboard-match";

type Ring = { range: number; x: number; y: number } | null;
const enemyRing = (page: import("@playwright/test").Page) =>
  page.evaluate(async () => {
    const path = "/src/rendering/range-rings.ts";
    const { drawnEnemyHoverRing } = await import(/* @vite-ignore */ path);
    return drawnEnemyHoverRing() as Ring;
  });

test("hovering an observed enemy shows its attack range and leaving hides it", async ({
  page,
}) => {
  test.setTimeout(KEYBOARD_TEST_BUDGET);
  const errors = await openGame(page);
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__!.viewDrawn());
  await page.getByRole("button", { name: /^Pause/ }).click();

  // Stage an idle enemy Sentinel within friendly HQ vision, away from other
  // units. Pause holds the fixture still without disabling the renderer.
  const enemy = await page.evaluate(async () => {
    const session = "/src/game/session.ts";
    const { view }: { view: typeof View } = await import(
      /* @vite-ignore */ session
    );
    const hq = view.state.entities.find(
      (e) => e.owner === 0 && e.kind === "headquarters",
    )!;
    const unit = view.state.entities.find(
      (e) => e.owner === 1 && e.kind === "soldier",
    )!;
    unit.x = hq.x + 4500;
    unit.y = hq.y + 4000;
    unit.order = { type: "idle" };
    unit.path = [];
    return { id: unit.id, x: unit.x, y: unit.y };
  });
  await page.waitForFunction(() => window.__BAC__!.viewDrawn());
  const where = await page.evaluate(
    (id) => window.__BAC__!.screenPoint(id),
    enemy.id,
  );
  expect(where).not.toBeNull();
  const bounds = await page.locator("#game canvas").boundingBox();
  expect(bounds).not.toBeNull();
  expect(where!.x).toBeGreaterThan(bounds!.x);
  expect(where!.x).toBeLessThan(bounds!.x + bounds!.width);
  expect(where!.y).toBeGreaterThan(bounds!.y);
  expect(where!.y).toBeLessThan(bounds!.y + bounds!.height);

  await page.mouse.move(where!.x, where!.y);
  await expect
    .poll(() => enemyRing(page))
    .toEqual({
      range: DEFINITIONS.soldier.range,
      x: enemy.x,
      y: enemy.y,
    });
  // A pointer outside the battlefield must not leave a stale enemy ring.
  await page.mouse.move(5, 5);
  await expect.poll(() => enemyRing(page)).toBeNull();
  expect(errors).toEqual([]);
});
