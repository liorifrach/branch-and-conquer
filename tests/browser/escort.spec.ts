import { expect, test } from "@playwright/test";

test("right-clicking a friendly Harvester with a mixed selection assigns an escort", async ({
  page,
}) => {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.getByRole("button", { name: "Start skirmish" }).click();
  const point = (id: number) =>
    page.evaluate((id) => window.__BAC__!.screenPoint(id)!, id);
  const soldier = await point(3);
  await page.mouse.click(soldier.x, soldier.y);
  await expect(page.locator("#selection-title")).toHaveText("Sentinel");
  await page.keyboard.down("Shift");
  const harvester = await point(2);
  await page.mouse.click(harvester.x, harvester.y);
  await page.keyboard.up("Shift");
  await expect(page.locator("#selection-title")).toHaveText("2 units selected");
  const target = await point(2);
  await page.mouse.click(target.x, target.y, { button: "right" });
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.__BAC__!.snapshot().state.entities.find((e) => e.id === 3)!
            .order,
      ),
    )
    .toEqual({ type: "escort", targetId: 2 });
  const guard = await point(3);
  await page.mouse.click(guard.x, guard.y);
  await expect(
    page.getByText("Escorting Harvester #2", { exact: true }),
  ).toBeVisible();
  await page.evaluate(() => window.__BAC__!.advance(500));
  const state = await page.evaluate(() => window.__BAC__!.snapshot().state);
  expect(state.entities.find((e) => e.id === 2)!.order.type).toBe("harvest");
  expect(state.players[0].gathered).toBeGreaterThan(0);
  await page.keyboard.press("x");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.__BAC__!.snapshot().state.entities.find((e) => e.id === 3)!
            .order.type,
      ),
    )
    .toBe("idle");
});
