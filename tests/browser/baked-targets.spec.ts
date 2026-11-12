import { expect, test, type Page } from "@playwright/test";

const PLAYER_HQ = 1;

type Entity = {
  id: number;
  x: number;
  y: number;
  owner: number;
  kind: string;
  order: { type: string; depositId?: number; targetId?: number };
};

const state = (page: Page) =>
  page.evaluate(() => window.__BAC__!.snapshot().state);
const entities = async (page: Page) =>
  (await state(page)).entities as unknown as Entity[];
const selected = (page: Page) =>
  page.evaluate(() => window.__BAC__!.snapshot().selected);
const screen = async (page: Page, id: number) =>
  (await page.evaluate((id) => window.__BAC__!.screenPoint(id), id))!;

/** Current camera zoom, from how far apart two entities are drawn. */
async function zoom(page: Page): Promise<number> {
  const all = await entities(page),
    hq = all.find((e) => e.id === PLAYER_HQ)!,
    other = all.find((e) => e.owner === 0 && e.kind === "soldier")!;
  const a = await screen(page, hq.id),
    b = await screen(page, other.id);
  return (a.x - b.x) / ((hq.x - other.x) * 0.04);
}

/** Screen position of any battlefield point, measured from the headquarters. */
async function screenOf(page: Page, point: { x: number; y: number }) {
  const hq = (await entities(page)).find((e) => e.id === PLAYER_HQ)!,
    at = await screen(page, hq.id),
    scale = 0.04 * (await zoom(page));
  return {
    x: at.x + (point.x - hq.x) * scale,
    y: at.y + (point.y - hq.y) * scale,
  };
}

async function start(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__!.snapshot().state.tick > 2);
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

/**
 * One scenario per zoom level, each with its own time budget and an explicit
 * check that the camera really is farther out or closer in than at the start.
 * Each wheel step changes the zoom by a tenth.
 */
for (const [name, wheelSteps] of [
  ["the starting zoom", 0],
  ["a zoomed-out view", 4],
  ["a zoomed-in view", -3],
] as const)
  test(`selects the baked headquarters and harvester at ${name}`, async ({
    page,
  }) => {
    // Several real clicks, each followed by a polled check.
    test.setTimeout(60000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await start(page);
    const all = await entities(page),
      harvester = all.find((e) => e.owner === 0 && e.kind === "harvester")!;

    if (wheelSteps) {
      const before = await zoom(page),
        at = await screen(page, PLAYER_HQ);
      await page.mouse.move(at.x, at.y);
      for (let i = 0; i < Math.abs(wheelSteps); i++)
        await page.mouse.wheel(0, wheelSteps > 0 ? 200 : -200);
      if (wheelSteps > 0)
        await expect.poll(() => zoom(page)).toBeLessThan(before * 0.75);
      else await expect.poll(() => zoom(page)).toBeGreaterThan(before * 1.2);
    }
    const scale = await zoom(page);
    // The headquarters: its position, and a point on its walls above it.
    const hq = await screen(page, PLAYER_HQ);
    for (const dy of [0, -30 * scale]) {
      await page.keyboard.press("Escape");
      await expect.poll(() => selected(page)).toEqual([]);
      await page.mouse.click(hq.x, hq.y + dy);
      await expect.poll(() => selected(page)).toEqual([PLAYER_HQ]);
    }
    await expect(page.locator("#selection-title")).toHaveText("Headquarters");
    // The harvester moves, so read its position right before the click.
    await page.keyboard.press("Escape");
    await expect
      .poll(async () => {
        const at = await screen(page, harvester.id);
        await page.mouse.click(at.x, at.y);
        return selected(page);
      })
      .toEqual([harvester.id]);
    await expect(page.locator("#selection-title")).toHaveText("Harvester");
    expect(errors).toEqual([]);
  });

test("a right-click on another deposit's baked crystals orders a harvest there", async ({
  page,
}) => {
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await start(page);
  const harvester = (await entities(page)).find(
    (e) => e.owner === 0 && e.kind === "harvester",
  )!;
  await expect
    .poll(async () => {
      const at = await screen(page, harvester.id);
      await page.mouse.click(at.x, at.y);
      return selected(page);
    })
    .toEqual([harvester.id]);

  // With the harvester selected, a right-click on another deposit's crystals
  // orders a harvest there.
  const current = (await entities(page)).find((e) => e.id === harvester.id)!
    .order.depositId;
  let target: { id: number; x: number; y: number } | undefined;
  for (const deposit of (await state(page)).map.deposits)
    if (
      deposit.id !== current &&
      deposit.amount > 0 &&
      (await inView(page, await screenOf(page, deposit)))
    )
      target ??= deposit;
  expect(target, "another deposit is visible").toBeTruthy();
  const at = await screenOf(page, target!);
  await page.mouse.click(at.x, at.y, { button: "right" });
  await expect
    .poll(
      async () =>
        (await entities(page)).find((e) => e.id === harvester.id)!.order,
    )
    .toMatchObject({ type: "harvest", depositId: target!.id });
  expect(errors).toEqual([]);
});

test("an attack click on the enemy headquarters' walls targets it", async ({
  page,
}) => {
  // Many real clicks, each followed by a polled check.
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await start(page);
  const all = await entities(page),
    mine = all.filter((e) => e.owner === 0 && e.kind === "soldier"),
    enemyHq = all.find((e) => e.owner === 1 && e.kind === "headquarters")!;
  await page.getByRole("button", { name: "Select combat units" }).click();
  await expect
    .poll(async () => (await selected(page)).sort())
    .toEqual(mine.map((e) => e.id).sort());

  // Bring the enemy base into view with the minimap, as a player would.
  const map = (await state(page)).map;
  const minimap = page.locator("#minimap"),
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
  const at = await screen(page, enemyHq.id),
    scale = await zoom(page);
  await page.mouse.click(at.x + 20 * scale, at.y - 30 * scale, {
    button: "right",
  });
  await expect
    .poll(async () =>
      (await entities(page))
        .filter((e) => mine.some((m) => m.id === e.id))
        .map((e) => e.order),
    )
    .toEqual(mine.map(() => ({ type: "attack", targetId: enemyHq.id })));
  expect(errors).toEqual([]);
});
