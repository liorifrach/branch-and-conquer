import { expect, test, type Page } from "@playwright/test";

const PLAYER_HQ = 1;

type Entity = {
  id: number;
  x: number;
  y: number;
  owner: number;
  kind: string;
  order: { type: string; targetId?: number; destination?: object };
};

const state = (page: Page) =>
  page.evaluate(() => window.__BAC__!.snapshot().state);
const entities = async (page: Page) =>
  (await state(page)).entities as unknown as Entity[];
const selected = (page: Page) =>
  page.evaluate(() => window.__BAC__!.snapshot().selected);
const screen = async (page: Page, id: number) =>
  (await page.evaluate((id) => window.__BAC__!.screenPoint(id), id))!;
const advance = (page: Page, ticks: number) =>
  page.evaluate((ticks) => window.__BAC__!.advance(ticks), ticks);

/** Current camera zoom, from how far apart two entities are drawn. */
async function zoom(page: Page, id: number): Promise<number> {
  const all = await entities(page),
    hq = all.find((e) => e.id === PLAYER_HQ)!,
    other = all.find((e) => e.id === id)!;
  const a = await screen(page, hq.id),
    b = await screen(page, other.id);
  return (
    Math.hypot(a.x - b.x, a.y - b.y) /
    (Math.hypot(hq.x - other.x, hq.y - other.y) * 0.04)
  );
}

async function inView(page: Page, point: { x: number; y: number }) {
  const game = (await page.locator("#game").boundingBox())!;
  return (
    point.x > game.x + 20 &&
    point.x < game.x + game.width - 20 &&
    point.y > game.y + 20 &&
    point.y < game.y + game.height - 20
  );
}

test("produces a Tank from the command panel, selects it at three zoom levels, and orders an attack", async ({
  page,
}) => {
  // Many real clicks, each followed by a polled check.
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__!.snapshot().state.tick > 2);

  // The button shows the tank's cost and build time, and is affordable at the
  // start (360 credits).
  const button = page.locator("#produce-tank");
  await expect(button).toContainText("Tank");
  await expect(button).toContainText("15 sec");
  await expect(button).toContainText("◆ 300");
  await expect(button).toBeEnabled();
  await button.click();
  await expect(page.locator("#credits")).toHaveText("60");
  await expect(button).toBeDisabled();
  await expect(page.locator("#unavailable-tank")).toHaveText(
    "Not enough credits.",
  );
  await expect(page.locator("#queue")).toContainText("Tank");

  // Pause, then step through the build time in exact ticks.
  await page.getByRole("button", { name: /^Pause/ }).click();
  const before = new Set((await entities(page)).map((e) => e.id));
  await advance(page, 320);
  const tank = (await entities(page)).find(
    (e) => !before.has(e.id) && e.owner === 0,
  )!;
  expect(tank.kind).toBe("tank");
  expect(tank.order.type).toBe("attack-move");

  // Resume (the battlefield ignores clicks while paused), then select it by
  // clicking where it is drawn, at the starting zoom, zoomed out, and zoomed
  // in. It is driving to the rally, so its position is read right before
  // each click.
  await page.getByRole("button", { name: /^Resume/ }).click();
  for (const wheel of [0, 200, -400]) {
    if (wheel) {
      const was = await zoom(page, tank.id),
        at = await screen(page, PLAYER_HQ);
      await page.mouse.move(at.x, at.y);
      for (let i = 0; i < 3; i++) await page.mouse.wheel(0, wheel / 2);
      await expect.poll(() => zoom(page, tank.id)).not.toBeCloseTo(was, 2);
    }
    await page.keyboard.press("Escape");
    await expect.poll(() => selected(page)).toEqual([]);
    await expect
      .poll(async () => {
        const at = await screen(page, tank.id);
        await page.mouse.click(at.x, at.y);
        return selected(page);
      })
      .toEqual([tank.id]);
    await expect(page.locator("#selection-title")).toHaveText("Tank");
  }

  // Selected alone, it shows its baked portrait and no mine action: mines
  // stay a Sentinel-only order.
  await expect(page.locator("#place-mine")).toBeHidden();
  await expect
    .poll(() =>
      page
        .locator("#portrait")
        .evaluate((canvas: HTMLCanvasElement) => canvas.width),
    )
    .toBe(96);

  // A control group recalls it like any other unit.
  await page.keyboard.press("Shift+1");
  await page.keyboard.press("Escape");
  await expect.poll(() => selected(page)).toEqual([]);
  await page.keyboard.press("1");
  await expect.poll(() => selected(page)).toEqual([tank.id]);

  // Bring the enemy base into view with the minimap and attack it.
  const all = await entities(page),
    enemyHq = all.find((e) => e.owner === 1 && e.kind === "headquarters")!,
    map = (await state(page)).map,
    minimap = page.locator("#minimap"),
    box = (await minimap.boundingBox())!;
  await minimap.click({
    position: {
      x: (enemyHq.x / (map.width * 1000)) * box.width,
      y: (enemyHq.y / (map.height * 1000)) * box.height,
    },
  });
  await expect
    .poll(async () => inView(page, await screen(page, enemyHq.id)))
    .toBe(true);
  const at = await screen(page, enemyHq.id);
  await page.mouse.click(at.x, at.y, { button: "right" });
  await advance(page, 1);
  expect((await entities(page)).find((e) => e.id === tank.id)!.order).toEqual({
    type: "attack",
    targetId: enemyHq.id,
  });
  expect(errors).toEqual([]);
});
