import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { mkdir } from "node:fs/promises";

type ScreenPoint = { x: number; y: number };

/**
 * Screen position of a world point. The blue headquarters (id 1) and a second
 * entity give the camera's offset and its uniform zoom.
 */
async function worldPoint(
  page: Page,
  x: number,
  y: number,
  otherId: number,
): Promise<ScreenPoint> {
  return page.evaluate(
    ([wx, wy, id]) => {
      const game = window.__BAC__!;
      const s = game.snapshot().state;
      const a = s.entities.find((e) => e.id === 1)!;
      const b = s.entities.find((e) => e.id === id)!;
      const pa = game.screenPoint(1)!,
        pb = game.screenPoint(id!)!;
      const scale = (pb.x - pa.x) / (b.x - a.x);
      return { x: pa.x + (wx! - a.x) * scale, y: pa.y + (wy! - a.y) * scale };
    },
    [x, y, otherId],
  );
}

/** Screen position of a tile centre; entity 3 is a blue starting Sentinel. */
const tilePoint = (page: Page, tileX: number, tileY: number) =>
  worldPoint(page, (tileX + 0.5) * 1000, (tileY + 0.5) * 1000, 3);

const state = (page: Page) =>
  page.evaluate(() => window.__BAC__!.snapshot().state);

const tower = async (page: Page) =>
  (await state(page)).entities.find((e) => e.kind === "sniper-tower");

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.getByRole("button", { name: /^Pause/ }).click();
  await page.getByRole("button", { name: /^Resume/ }).click();
});

/**
 * Builds a Sniper Tower at (10, 13) with native clicks on the headquarters,
 * its build button and the site. `whilePreviewing` runs while the placement
 * preview is shown.
 */
async function buildTower(
  page: Page,
  whilePreviewing?: (site: ScreenPoint) => Promise<unknown>,
) {
  const build = page.getByRole("button", { name: /Build Sniper Tower/ });
  const hq = await page.evaluate(() => window.__BAC__!.screenPoint(1)!);
  await page.mouse.click(hq.x, hq.y);
  await expect(build).toBeEnabled();
  await build.click();
  await expect(build).toHaveAttribute("aria-pressed", "true");
  const site = await tilePoint(page, 10, 13);
  await page.mouse.move(site.x, site.y);
  await expect(page.locator("#message")).toHaveText(
    "Left click to build the Sniper Tower.",
  );
  await whilePreviewing?.(site);
  await page.mouse.click(site.x, site.y);
  await expect(build).toHaveAttribute("aria-pressed", "false");
  await expect
    .poll(async () => (await tower(page))?.construction)
    .toBeGreaterThan(0);
}

test("builds a Sniper Tower from the headquarters and it engages the opponent's attack", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await expect(
    page.getByRole("button", { name: /Build Sniper Tower/ }),
  ).toBeHidden();
  const credits = (await state(page)).players[0].credits;
  await buildTower(page, async () => {
    await expect(page.locator("#build-sniper-tower-cost")).toHaveText("◆ 300");
    // Both defenses are offered side by side.
    await expect(
      page.getByRole("button", { name: /Build Turret/ }),
    ).toBeVisible();
  });
  expect((await state(page)).players[0].credits).toBeLessThanOrEqual(
    credits - 300 + 40,
  );

  // Finished, it reports its role like any defense.
  await page.getByRole("button", { name: /^Pause/ }).click();
  await page.evaluate(() => window.__BAC__!.advance(310));
  const built = (await tower(page))!;
  expect(built.construction).toBe(0);
  await page.getByRole("button", { name: /^Resume/ }).click();
  await expect(page.locator("#paused-banner")).toBeHidden();
  const point = await page.evaluate(
    (id) => window.__BAC__!.screenPoint(id)!,
    built.id,
  );
  await page.mouse.click(point.x, point.y);
  await expect(page.locator("#selection-title")).toHaveText("Sniper Tower");
  await expect(page.locator("#selection-description")).toHaveText(
    "Guarding · fires at enemies in range",
  );

  // Let the computer opponent's own attack arrive: the tower fires, then
  // reloads for its full cooldown.
  await page.getByRole("button", { name: /^Pause/ }).click();
  const reloading = await page.evaluate(() => {
    const game = window.__BAC__!;
    for (let i = 0; i < 6000; i++) {
      game.advance(1);
      const s = game.snapshot().state;
      const t = s.entities.find((e) => e.kind === "sniper-tower");
      if (!t) return null;
      if (t.nextAttack > s.tick) return t.nextAttack - s.tick;
    }
    return null;
  });
  expect(reloading).toBe(79);
  expect(errors).toEqual([]);
});

/**
 * Saves a crop of the battlefield that contains every point, which must all
 * be on screen. Crops keep the captures small and fast.
 */
async function crop(
  page: Page,
  testInfo: TestInfo,
  name: string,
  points: ScreenPoint[],
  margin = 70,
) {
  const viewport = page.viewportSize()!;
  for (const p of points) {
    expect(p.x).toBeGreaterThan(0);
    expect(p.x).toBeLessThan(viewport.width);
    expect(p.y).toBeGreaterThan(0);
    expect(p.y).toBeLessThan(viewport.height);
  }
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  // Extra room above for the tower's height.
  const x = Math.max(0, Math.min(...xs) - margin),
    y = Math.max(0, Math.min(...ys) - margin * 1.5);
  await page.screenshot({
    path: `output/playwright/sniper-tower-staged-${name}-${testInfo.project.name}.png`,
    clip: {
      x,
      y,
      width: Math.min(viewport.width, Math.max(...xs) + margin) - x,
      height: Math.min(viewport.height, Math.max(...ys) + margin) - y,
    },
  });
}

/**
 * Staged evidence setup: builds the tower with native clicks, pauses, and
 * hides the pause card so it cannot cover the tower. Each evidence test then
 * steps the paused match to an exact state and saves a labelled crop. These
 * are diagnostics; behavior is asserted in the test above. Each capture is
 * costly with software WebGL, so each test saves one.
 */
async function stageTower(page: Page) {
  await mkdir("output/playwright", { recursive: true });
  await buildTower(page);
  await page.getByRole("button", { name: /^Pause/ }).click();
  await page.addStyleTag({
    content: "#paused-banner { visibility: hidden !important; }",
  });
  const id = (await tower(page))!.id;
  const towerPoint = await page.evaluate(
    (towerId) => window.__BAC__!.screenPoint(towerId)!,
    id,
  );
  // Finished and loaded, with the first attacker about to come into range.
  const approach = await page.evaluate((towerId) => {
    const game = window.__BAC__!;
    game.advance(310);
    for (let i = 0; i < 6000; i++) {
      game.advance(1);
      const s = game.snapshot().state;
      const t = s.entities.find((e) => e.id === towerId)!;
      const near = s.entities.find(
        (e) =>
          e.owner === 1 &&
          e.kind === "soldier" &&
          Math.hypot(e.x - t.x, e.y - t.y) < 8500,
      );
      if (near)
        return { loaded: t.nextAttack <= s.tick, at: { x: near.x, y: near.y } };
    }
    return null;
  }, id);
  expect(approach?.loaded).toBe(true);
  return {
    id,
    towerPoint,
    approach: approach!.at,
    target: (p: { x: number; y: number }) => worldPoint(page, p.x, p.y, id),
  };
}

/** Steps to the tick the tower fires; returns where the shot landed. */
async function stepToShot(page: Page, towerId: number) {
  const shot = await page.evaluate((id) => {
    const game = window.__BAC__!;
    for (let i = 0; i < 600; i++) {
      game.advance(1);
      const s = game.snapshot().state;
      const event = s.events.find(
        (e) => e.type === "shot" && e.entityId === id,
      );
      if (event) return { age: s.tick - event.tick, at: event.to };
    }
    return null;
  }, towerId);
  expect(shot!.age).toBeLessThanOrEqual(1);
  return shot!.at;
}

test("staged evidence: the tower ready", async ({ page }, testInfo) => {
  const staged = await stageTower(page);
  // The ring is full and pale green.
  await crop(page, testInfo, "ready", [
    staged.towerPoint,
    await staged.target(staged.approach),
  ]);
});

test("staged evidence: the tower firing", async ({ page }, testInfo) => {
  const staged = await stageTower(page);
  // The heavy trail from the rifle, and the ring emptied.
  const hit = await stepToShot(page, staged.id);
  await crop(page, testInfo, "shot", [
    staged.towerPoint,
    await staged.target(hit),
  ]);
});

test("staged evidence: the tower reloading", async ({ page }, testInfo) => {
  const staged = await stageTower(page);
  await stepToShot(page, staged.id);
  // Half way through the cooldown: the ring is half full and amber.
  const reloading = await page.evaluate((towerId) => {
    const game = window.__BAC__!;
    game.advance(40);
    const s = game.snapshot().state;
    const t = s.entities.find((e) => e.id === towerId)!;
    const [nearest] = s.entities
      .filter((e) => e.owner === 1 && e.kind === "soldier")
      .sort(
        (p, q) =>
          Math.hypot(p.x - t.x, p.y - t.y) - Math.hypot(q.x - t.x, q.y - t.y),
      );
    return {
      left: t.nextAttack - s.tick,
      at: { x: nearest!.x, y: nearest!.y },
    };
  }, staged.id);
  expect(reloading.left).toBeGreaterThan(30);
  expect(reloading.left).toBeLessThan(50);
  await crop(page, testInfo, "reloading", [
    staged.towerPoint,
    await staged.target(reloading.at),
  ]);
});
