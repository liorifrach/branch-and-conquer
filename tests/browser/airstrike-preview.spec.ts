import { expect, test, type Page } from "@playwright/test";

const PLAYER_HQ = 1;
const ENEMY_HQ = 6;
const TILE = 1000;
/** Simulation units to screen pixels at zoom 1 (40 px per 1000-unit tile). */
const WORLD_TO_SCREEN = 0.04;

type Point = { x: number; y: number };
type Tile = { tileX: number; tileY: number };

/**
 * The camera transform, derived independently of the preview from where both
 * headquarters are drawn (as in camera.spec.ts).
 */
async function cameraTransform(page: Page) {
  return page.evaluate(
    ([a, b]: [number, number]) => {
      const bac = window.__BAC__!;
      const entities = bac.snapshot().state.entities;
      const wa = entities.find((e) => e.id === a)!,
        wb = entities.find((e) => e.id === b)!;
      const sa = bac.screenPoint(a)!,
        sb = bac.screenPoint(b)!;
      const zoom =
        Math.hypot(sb.x - sa.x, sb.y - sa.y) /
        (Math.hypot(wb.x - wa.x, wb.y - wa.y) * 0.04);
      return { zoom, origin: sa, originWorld: { x: wa.x, y: wa.y } };
    },
    [PLAYER_HQ, ENEMY_HQ] as [number, number],
  );
}

async function tileUnder(page: Page, screen: Point): Promise<Tile> {
  const t = await cameraTransform(page);
  const scale = WORLD_TO_SCREEN * t.zoom;
  return {
    tileX: Math.floor(
      (t.originWorld.x + (screen.x - t.origin.x) / scale) / TILE,
    ),
    tileY: Math.floor(
      (t.originWorld.y + (screen.y - t.origin.y) / scale) / TILE,
    ),
  };
}

async function screenOfTile(page: Page, tile: Tile): Promise<Point> {
  const t = await cameraTransform(page);
  const scale = WORLD_TO_SCREEN * t.zoom;
  return {
    x: t.origin.x + ((tile.tileX + 0.5) * TILE - t.originWorld.x) * scale,
    y: t.origin.y + ((tile.tileY + 0.5) * TILE - t.originWorld.y) * scale,
  };
}

const aim = (page: Page) => page.evaluate(() => window.__BAC__!.airstrikeAim());

/** Credits the player has spent: income cannot change this, purchases can. */
const spent = (page: Page) =>
  page.evaluate(() => {
    const p = window.__BAC__!.snapshot().state.players[0];
    return p.gathered - p.credits;
  });

const row = (center: Tile, columns: number[]) =>
  columns.map((tileX) => ({ tileX, tileY: center.tileY }));

async function drawnSettled(page: Page) {
  await page.waitForFunction(() => window.__BAC__!.viewDrawn());
}

async function startAiming(page: Page, errors: string[]) {
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.getByRole("button", { name: "Start skirmish" }).click();
  const hq = await page.evaluate(() => window.__BAC__!.screenPoint(1)!);
  await page.mouse.click(hq.x, hq.y);
  const airstrike = page.getByRole("button", { name: /Airstrike/ });
  await expect(airstrike).toBeEnabled();
  // Nothing is outlined before aiming starts.
  await page.mouse.move(hq.x + 120, hq.y - 80);
  await drawnSettled(page);
  expect(await aim(page)).toEqual([]);
  await airstrike.click();
  await expect(airstrike).toHaveAttribute("aria-pressed", "true");
  return airstrike;
}

test("outlines the run under the pointer through pan and zoom, and the strike hits exactly the outline", async ({
  page,
}) => {
  const errors: string[] = [];
  await startAiming(page, errors);
  const before = await spent(page);
  const hq = await page.evaluate(() => window.__BAC__!.screenPoint(1)!);
  const pointer = { x: hq.x + 160, y: hq.y - 80 };
  await page.mouse.move(pointer.x, pointer.y);
  await drawnSettled(page);
  const first = await tileUnder(page, pointer);
  await expect
    .poll(() => aim(page))
    .toEqual(row(first, [first.tileX - 1, first.tileX, first.tileX + 1]));

  // Keyboard pan without moving the mouse: the outline follows the tile now under the cursor.
  await page.keyboard.down("d");
  await page.waitForTimeout(400);
  await page.keyboard.up("d");
  await drawnSettled(page);
  const panned = await tileUnder(page, pointer);
  expect(panned.tileX).toBeGreaterThan(first.tileX);
  await expect
    .poll(() => aim(page))
    .toEqual(row(panned, [panned.tileX - 1, panned.tileX, panned.tileX + 1]));

  // Wheel zoom without moving the mouse.
  await page.mouse.wheel(0, 200);
  await drawnSettled(page);
  const zoomed = await tileUnder(page, pointer);
  await expect
    .poll(() => aim(page))
    .toEqual(row(zoomed, [zoomed.tileX - 1, zoomed.tileX, zoomed.tileX + 1]));
  expect(await spent(page)).toBe(before);

  // Zoom out to the whole map and aim at the far (east) edge column.
  for (let i = 0; i < 18; i++) await page.mouse.wheel(0, 200);
  await drawnSettled(page);
  const width = await page.evaluate(
    () => window.__BAC__!.snapshot().state.map.width,
  );
  const edge = { tileX: width - 1, tileY: first.tileY };
  const edgeScreen = await screenOfTile(page, edge);
  await page.mouse.move(edgeScreen.x, edgeScreen.y);
  await drawnSettled(page);
  expect(await tileUnder(page, edgeScreen)).toEqual(edge);
  await expect.poll(() => aim(page)).toEqual(row(edge, [width - 2, width - 1]));
  const outlined = await aim(page);

  // Confirm: one purchase, and the missiles land on exactly the outlined tiles.
  await page.mouse.click(edgeScreen.x, edgeScreen.y);
  await expect(page.getByRole("button", { name: /Airstrike/ })).toBeDisabled();
  await expect.poll(() => aim(page)).toEqual([]);
  await page.getByRole("button", { name: /^Pause/ }).click();
  const hits = await page.evaluate(() => {
    const game = window.__BAC__!;
    game.advance(1);
    const start = game.snapshot().state;
    const tiles: { tileX: number; tileY: number }[] = [];
    while (game.snapshot().state.airstrikes.length) {
      game.advance(1);
      const s = game.snapshot().state;
      for (const e of s.events.filter(
        (e) => e.type === "airstrike-impact" && e.tick === s.tick - 1,
      ))
        tiles.push({
          tileX: Math.floor(e.to.x / 1000),
          tileY: Math.floor(e.to.y / 1000),
        });
    }
    const p = start.players[0];
    return {
      flights: start.airstrikes.length,
      spent: p.gathered - p.credits,
      tiles,
    };
  });
  expect(hits.flights).toBe(1);
  expect(hits.spent).toBe(before + 150);
  expect([...hits.tiles].sort((a, b) => a.tileX - b.tileX)).toEqual(outlined);
  expect(errors).toEqual([]);
});

test("aiming and cancelling are free, and the outline clears on Escape, right click and leaving the battlefield", async ({
  page,
}) => {
  const errors: string[] = [];
  const airstrike = await startAiming(page, errors);
  const before = await page.evaluate(() => window.__BAC__!.snapshot().state);
  const hq = await page.evaluate(() => window.__BAC__!.screenPoint(1)!);
  const pointer = { x: hq.x + 160, y: hq.y - 80 };

  await page.mouse.move(pointer.x, pointer.y);
  await expect.poll(async () => (await aim(page)).length).toBe(3);
  await page.keyboard.press("Escape");
  await expect(airstrike).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => aim(page)).toEqual([]);

  await airstrike.click();
  await page.mouse.move(pointer.x, pointer.y);
  await expect.poll(async () => (await aim(page)).length).toBe(3);
  await page.mouse.click(pointer.x, pointer.y, { button: "right" });
  await expect(airstrike).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => aim(page)).toEqual([]);

  // Leaving the battlefield for the command panel hides the outline but keeps aiming.
  await airstrike.click();
  await page.mouse.move(pointer.x, pointer.y);
  await expect.poll(async () => (await aim(page)).length).toBe(3);
  const box = (await airstrike.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(() => aim(page)).toEqual([]);
  await expect(airstrike).toHaveAttribute("aria-pressed", "true");
  await page.mouse.move(pointer.x, pointer.y);
  await expect.poll(async () => (await aim(page)).length).toBe(3);
  await page.keyboard.press("Escape");

  const after = await page.evaluate(() => window.__BAC__!.snapshot().state);
  expect(after.airstrikes).toEqual([]);
  expect(after.commands.filter((c) => c.type === "airstrike")).toEqual([]);
  expect(after.players[0].gathered - after.players[0].credits).toBe(
    before.players[0].gathered - before.players[0].credits,
  );
  expect(errors).toEqual([]);
});
