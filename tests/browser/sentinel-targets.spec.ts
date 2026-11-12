import { expect, test, type Page } from "@playwright/test";

const PLAYER_HQ = 1;
/**
 * Screen pixels at zoom 1 from a Sentinel's feet up to a point on its chest.
 * It is farther from the feet than the 20-pixel hit radius, so only the body
 * target can accept a click there.
 */
const BODY_OFFSET = 22;

type Entity = { id: number; x: number; y: number; owner: number; kind: string };

const entities = (page: Page) =>
  page.evaluate(
    () => window.__BAC__!.snapshot().state.entities as unknown as Entity[],
  );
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

async function feet(page: Page, id: number) {
  return screen(page, id);
}

async function body(page: Page, id: number) {
  const point = await screen(page, id);
  return { x: point.x, y: point.y - BODY_OFFSET * (await zoom(page)) };
}

async function start(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__!.snapshot().state.tick > 2);
}

async function expectSelectableByFeetAndBody(page: Page, ids: number[]) {
  for (const id of ids)
    for (const point of [feet, body]) {
      await page.keyboard.press("Escape");
      await expect.poll(() => selected(page)).toEqual([]);
      const at = await point(page, id);
      await page.mouse.click(at.x, at.y);
      // Neighbours stand close together: the click must pick this one.
      await expect.poll(() => selected(page)).toEqual([id]);
    }
}

test("selects a standing Sentinel by its feet or its body at three zoom levels", async ({
  page,
}) => {
  // Many real clicks, each followed by a polled check.
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await start(page);
  const sentinels = (await entities(page))
    .filter((e) => e.owner === 0 && e.kind === "soldier")
    .map((e) => e.id);
  expect(sentinels.length).toBeGreaterThanOrEqual(3);

  const startZoom = await zoom(page);
  await expectSelectableByFeetAndBody(page, sentinels);

  // Zoom out by four wheel steps and repeat at the new scale.
  const at = await feet(page, sentinels[0]!);
  await page.mouse.move(at.x, at.y);
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, 200);
  await expect.poll(() => zoom(page)).toBeLessThan(startZoom * 0.75);
  await expectSelectableByFeetAndBody(page, sentinels);

  // Zoom in past the starting zoom and repeat once more.
  for (let i = 0; i < 7; i++) await page.mouse.wheel(0, -200);
  await expect.poll(() => zoom(page)).toBeGreaterThan(startZoom * 1.2);
  await expectSelectableByFeetAndBody(page, sentinels);

  // A click above the head, outside both targets, selects nothing.
  await page.keyboard.press("Escape");
  const top = await feet(page, sentinels[0]!),
    scale = await zoom(page);
  await page.mouse.click(top.x, top.y - 75 * scale);
  await expect.poll(() => selected(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test("an attack click on an enemy Sentinel's body targets that enemy", async ({
  page,
}) => {
  // Many real clicks, each followed by a polled check.
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await start(page);
  const all = await entities(page),
    mine = all.filter((e) => e.owner === 0 && e.kind === "soldier"),
    enemies = all.filter((e) => e.owner === 1 && e.kind === "soldier");
  expect(enemies.length).toBeGreaterThanOrEqual(2);

  await page.getByRole("button", { name: "Select combat units" }).click();
  await expect
    .poll(async () => (await selected(page)).sort())
    .toEqual(mine.map((e) => e.id).sort());

  // Bring the enemy base into view with the minimap, as a player would.
  const map = await page.evaluate(() => window.__BAC__!.snapshot().state.map);
  const minimap = page.locator("#minimap"),
    box = (await minimap.boundingBox())!;
  await minimap.click({
    position: {
      x: (enemies[0]!.x / (map.width * 1000)) * box.width,
      y: (enemies[0]!.y / (map.height * 1000)) * box.height,
    },
  });

  // Each enemy in turn: a right-click on its body must target it, not a
  // neighbour standing next to it.
  for (const enemy of enemies) {
    await expect
      .poll(async () => {
        const at = await body(page, enemy.id),
          game = (await page.locator("#game").boundingBox())!;
        return (
          at.x > game.x &&
          at.x < game.x + game.width &&
          at.y > game.y &&
          at.y < game.y + game.height
        );
      })
      .toBe(true);
    const at = await body(page, enemy.id);
    await page.mouse.click(at.x, at.y, { button: "right" });
    await expect
      .poll(() =>
        page.evaluate(
          (ids) =>
            window
              .__BAC__!.snapshot()
              .state.entities.filter((e) => ids.includes(e.id))
              .map((e) => e.order),
          mine.map((e) => e.id),
        ),
      )
      .toEqual(mine.map(() => ({ type: "attack", targetId: enemy.id })));
  }
  expect(errors).toEqual([]);
});
