import { expect, test, type Page } from "@playwright/test";

async function tilePoint(page: Page, tileX: number, tileY: number) {
  return page.evaluate(
    ([tx, ty]) => {
      const game = window.__BAC__!;
      const s = game.snapshot().state;
      const a = s.entities.find((e) => e.id === 1)!;
      const b = s.entities.find((e) => e.id === 3)!;
      const pa = game.screenPoint(1)!,
        pb = game.screenPoint(3)!;
      const sx = (pb.x - pa.x) / (b.x - a.x),
        sy = (pb.y - pa.y) / (b.y - a.y);
      return {
        x: pa.x + ((tx! + 0.5) * 1000 - a.x) * sx,
        y: pa.y + ((ty! + 0.5) * 1000 - a.y) * sy,
      };
    },
    [tileX, tileY],
  );
}

const state = (page: Page) =>
  page.evaluate(() => window.__BAC__!.snapshot().state);

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.getByRole("button", { name: /^Pause/ }).click();
  await page.getByRole("button", { name: /^Resume/ }).click();
});

test("minimap right-click orders units without moving the camera", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.getByRole("button", { name: /Select combat units/ }).click();
  const hqBefore = await page.evaluate(() => window.__BAC__!.screenPoint(1)!);

  const minimap = page.locator("#minimap");
  const box = (await minimap.boundingBox())!;
  await minimap.click({
    button: "right",
    position: { x: box.width * 0.72, y: box.height * 0.45 },
  });

  await expect
    .poll(async () => {
      const s = await state(page);
      const u = s.entities.find((e) => e.id === 3)!;
      return u.order.type === "move" ? u.order.destination.x : 0;
    })
    .toBeGreaterThan(22_000);

  // Camera stayed anchored over the base while units marched east.
  const hqAfter = await page.evaluate(() => window.__BAC__!.screenPoint(1)!);
  expect(
    Math.hypot(hqAfter.x - hqBefore.x, hqAfter.y - hqBefore.y),
  ).toBeLessThan(4);
  expect(errors).toEqual([]);
});

test("Shift+right-click queues waypoints, double-click selects visible units of the same type, and manual documents controls", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // Double-click friendly Sentinel selects all 3 visible Sentinels, excluding Harvester/HQ
  const sentinelPt = await page.evaluate(() => window.__BAC__!.screenPoint(3)!);
  await page.mouse.dblclick(sentinelPt.x, sentinelPt.y);
  await expect
    .poll(() => page.evaluate(() => window.__BAC__!.snapshot().selected))
    .toEqual([3, 4, 5]);

  // Select Sentinel #3 individually and queue a 2-leg path with Shift + right-click
  await page.keyboard.press("Escape");
  const s3 = await page.evaluate(() => window.__BAC__!.screenPoint(3)!);
  await page.mouse.click(s3.x, s3.y);

  const leg1 = await tilePoint(page, 11, 13);
  const leg2 = await tilePoint(page, 11, 16);
  await page.mouse.click(leg1.x, leg1.y, { button: "right" });
  await page.keyboard.down("Shift");
  await page.mouse.click(leg2.x, leg2.y, { button: "right" });
  await page.keyboard.up("Shift");

  await expect
    .poll(async () => {
      const u = (await state(page)).entities.find((e) => e.id === 3)!;
      return (u.waypoints ?? []).length;
    })
    .toBe(1);

  // Advance simulation and verify it clears leg 1 and reaches leg 2
  await page.getByRole("button", { name: /^Pause/ }).click();
  await page.evaluate(() => window.__BAC__!.advance(450));
  const arrived = (await state(page)).entities.find((e) => e.id === 3)!;
  expect(arrived.order.type).toBe("idle");
  expect(arrived.waypoints ?? []).toEqual([]);
  expect(Math.hypot(arrived.x - 11_500, arrived.y - 16_500)).toBeLessThan(350);

  // Field manual documents all 3 new controls
  await page.getByRole("button", { name: /^Resume/ }).click();
  await page.getByRole("button", { name: "How to play" }).click();
  const help = page.locator("#help-dialog");
  await expect(help).toContainText("Double-click unit");
  await expect(help).toContainText("Shift + right click ground");
  await expect(help).toContainText("Right click minimap");
  expect(errors).toEqual([]);
});
