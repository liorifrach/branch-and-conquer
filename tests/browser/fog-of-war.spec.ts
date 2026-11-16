import { expect, test, type Page } from "@playwright/test";

const ENEMY_HQ = 6;
/** World units per tile. */
const TILE = 1000;

type Point = { x: number; y: number };

const snapshot = (page: Page) =>
  page.evaluate(() => window.__BAC__!.snapshot());

async function start(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__!.snapshot().state.tick > 2);
  await page.waitForFunction(() => window.__BAC__!.viewDrawn());
}

/** Centres the camera on a world point with a native minimap click. */
async function focus(page: Page, world: Point) {
  const { map } = (await snapshot(page)).state;
  const minimap = page.locator("#minimap"),
    box = (await minimap.boundingBox())!;
  await minimap.click({
    position: {
      x: (world.x / (map.width * TILE)) * box.width,
      y: (world.y / (map.height * TILE)) * box.height,
    },
  });
  await page.waitForFunction(() => window.__BAC__!.viewDrawn());
}

/** The screen point of a world point, from the drawn camera. */
async function screenOf(page: Page, world: Point): Promise<Point> {
  return page.evaluate(
    ([x, y]) => {
      const bac = window.__BAC__!,
        state = bac.snapshot().state;
      // Two entities give the current world-to-screen transform.
      const [a, b] = state.entities;
      const pa = bac.screenPoint(a!.id)!,
        pb = bac.screenPoint(b!.id)!;
      const scale = (pb.x - pa.x) / (b!.x - a!.x);
      return { x: pa.x + (x! - a!.x) * scale, y: pa.y + (y! - a!.y) * scale };
    },
    [world.x, world.y] as const,
  );
}

/** Whether the shroud's near-black is drawn at a screen point. */
async function shroudAt(page: Page, point: Point): Promise<boolean> {
  const png = await page.screenshot({
    clip: {
      x: Math.round(point.x),
      y: Math.round(point.y),
      width: 1,
      height: 1,
    },
  });
  return page.evaluate(
    async (data) => {
      const image = await createImageBitmap(
        new Blob([new Uint8Array(data)], { type: "image/png" }),
      );
      const context = new OffscreenCanvas(1, 1).getContext("2d")!;
      context.drawImage(image, 0, 0);
      const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
      return r! < 16 && g! < 20 && b! < 16;
    },
    [...png],
  );
}

/** Whether the minimap draws a tile as unexplored. */
async function minimapShroud(page: Page, tileX: number, tileY: number) {
  return page.evaluate(
    ([x, y]) => {
      const canvas = document.querySelector<HTMLCanvasElement>("#minimap")!;
      const perTile = canvas.width / window.__BAC__!.snapshot().state.map.width;
      const [r, g, b] = canvas
        .getContext("2d")!
        .getImageData((x! + 0.5) * perTile, (y! + 0.5) * perTile, 1, 1).data;
      return r! < 16 && g! < 20 && b! < 16;
    },
    [tileX, tileY] as const,
  );
}

const tileCentre = (x: number, y: number): Point => ({
  x: x * TILE + TILE / 2,
  y: y * TILE + TILE / 2,
});

test("the enemy base starts under the shroud and cannot be targeted", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await start(page);
  const { state } = await snapshot(page);
  const enemyHq = state.entities.find((e) => e.id === ENEMY_HQ)!;
  expect(enemyHq.owner).toBe(1);
  const hqTile = {
    x: Math.floor(enemyHq.x / TILE),
    y: Math.floor(enemyHq.y / TILE),
  };
  expect(state.explored[0][hqTile.y * state.map.width + hqTile.x]).toBe(0);

  await page.getByRole("button", { name: "Select combat units" }).click();
  await expect.poll(async () => (await snapshot(page)).selected.length).toBe(3);
  await focus(page, enemyHq);
  const at = (await page.evaluate(
    (id) => window.__BAC__!.screenPoint(id),
    ENEMY_HQ,
  ))!;
  // The battlefield and the minimap both show unexplored ground there.
  expect(await shroudAt(page, at), "the field is shrouded").toBe(true);
  expect(await minimapShroud(page, hqTile.x, hqTile.y)).toBe(true);
  // A right-click on the hidden headquarters is an order to that ground,
  // not an attack on something the player cannot see.
  await page.mouse.click(at.x, at.y, { button: "right" });
  await expect
    .poll(async () =>
      (await snapshot(page)).state.entities
        .filter((e) => e.owner === 0 && e.kind === "soldier")
        .map((e) => e.order.type),
    )
    .toEqual(["move", "move", "move"]);
  expect(errors).toEqual([]);
});

/** Right-clicks a world point with the selected units, then pauses. */
async function orderTo(page: Page, world: Point) {
  await focus(page, world);
  const at = await screenOf(page, world);
  await page.mouse.click(at.x, at.y, { button: "right" });
  await expect
    .poll(async () =>
      (await snapshot(page)).state.entities
        .filter((e) => e.owner === 0 && e.kind === "soldier")
        .every(
          (e) =>
            e.order.type === "move" &&
            Math.abs(e.order.destination.x - world.x) < 1500 &&
            Math.abs(e.order.destination.y - world.y) < 1500,
        ),
    )
    .toBe(true);
  await page.getByRole("button", { name: /^Pause/ }).click();
  await expect(page.getByRole("button", { name: /^Resume/ })).toBeVisible();
}

/** Resumes, so the pause card no longer covers the battlefield. */
async function resume(page: Page) {
  await page.getByRole("button", { name: /^Resume/ }).click();
  await expect(page.getByRole("button", { name: /^Pause/ })).toBeVisible();
  await page.waitForFunction(() => window.__BAC__!.viewDrawn());
}

test("scouting reveals ground on the field and the minimap, and it stays revealed", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await start(page);
  const { state } = await snapshot(page);
  const ahead = tileCentre(20, 14),
    index = 14 * state.map.width + 20;
  expect(state.explored[0][index]).toBe(0);

  await page.getByRole("button", { name: "Select combat units" }).click();
  await expect.poll(async () => (await snapshot(page)).selected.length).toBe(3);
  await focus(page, ahead);
  expect(await shroudAt(page, await screenOf(page, ahead))).toBe(true);
  expect(await minimapShroud(page, 20, 14)).toBe(true);

  // Native orders; synthetic time while paused covers the walk.
  await orderTo(page, ahead);
  await page.evaluate(() => window.__BAC__!.advance(400));
  expect((await snapshot(page)).state.explored[0][index]).toBe(1);
  await resume(page);
  await expect
    .poll(async () => shroudAt(page, await screenOf(page, ahead)))
    .toBe(false);
  await expect.poll(() => minimapShroud(page, 20, 14)).toBe(false);

  // Back home, the ground they saw stays revealed.
  await orderTo(page, tileCentre(8, 13));
  await page.evaluate(() => window.__BAC__!.advance(400));
  await resume(page);
  await focus(page, ahead);
  const home = (await snapshot(page)).state.entities.filter(
    (e) => e.owner === 0 && e.kind === "soldier",
  );
  for (const e of home) expect(Math.abs(e.x - ahead.x)).toBeGreaterThan(8000);
  expect(await shroudAt(page, await screenOf(page, ahead))).toBe(false);
  expect(await minimapShroud(page, 20, 14)).toBe(false);
  expect(errors).toEqual([]);
});
