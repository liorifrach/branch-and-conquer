import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

/** Screen position of a tile centre, derived from two known entity positions. */
async function tilePoint(page: Page, tileX: number, tileY: number) {
  return page.evaluate(
    ([tx, ty]) => {
      const game = window.__BAC__!;
      const s = game.snapshot().state;
      const a = s.entities.find((e) => e.id === 1)!; // blue headquarters
      const b = s.entities.find((e) => e.id === 3)!; // a blue Sentinel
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
const selected = (page: Page) =>
  page.evaluate(() => window.__BAC__!.snapshot().selected);
const point = (page: Page, id: number) =>
  page.evaluate((id) => window.__BAC__!.screenPoint(id)!, id);

async function pause(page: Page) {
  await page.getByRole("button", { name: /^Pause/ }).click();
  await expect(page.locator("#paused-banner")).toBeVisible();
}

/** Battlefield clicks and issued orders are ignored while paused. */
async function resume(page: Page) {
  await page.getByRole("button", { name: /^Resume/ }).click();
  await expect(page.locator("#paused-banner")).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.getByRole("button", { name: "Start skirmish" }).click();
});

test("A: selling a stopped, loaded Harvester shows the lost cargo and refunds exactly", async ({
  page,
}, testInfo) => {
  // Two pause/resume round trips, a stop, a sale and layout checks: under
  // software WebGL on a loaded machine this exceeded the 30 s default.
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const sell = page.locator("#sell");
  // The control exists in the panel; hidden checks below are not vacuous.
  await expect(sell).toHaveCount(1);
  await expect(sell).toBeHidden();

  // Let the starting Harvester (id 2) pick up part of a load at the
  // crystals inside the base radius, with time frozen.
  await pause(page);
  // Each 20-tick step adds at most 25 crystals, so it cannot skip the
  // 30–79 window; few snapshots keep this cheap under software WebGL.
  await page.evaluate(() => {
    const game = window.__BAC__!;
    for (let i = 0; i < 40; i++) {
      const h = game.snapshot().state.entities.find((e) => e.id === 2)!;
      if (h.cargo >= 30 && h.cargo < 80) return;
      game.advance(20);
    }
  });
  const loading = (await state(page)).entities.find((e) => e.id === 2)!;
  expect(loading.cargo).toBeGreaterThanOrEqual(30);

  // Select it with the mouse and stop it, so its cargo is frozen.
  await resume(page);
  const harvester = await point(page, 2);
  await page.mouse.click(harvester.x, harvester.y);
  await expect(page.locator("#selection-title")).toHaveText("Harvester");
  await page.keyboard.press("x");
  await expect
    .poll(
      async () => (await state(page)).entities.find((e) => e.id === 2)!.order,
    )
    .toEqual({ type: "idle" });
  const stopped = await state(page);
  const cargo = stopped.entities.find((e) => e.id === 2)!.cargo;
  expect(cargo).toBeGreaterThan(0);
  expect(cargo).toBeLessThan(100);

  await expect(sell).toBeVisible();
  await expect(sell).toBeEnabled();
  await expect(page.locator("#sell-label")).toHaveText("Sell 1 · +◆ 110");
  await expect(page.locator("#sell-cargo")).toBeVisible();
  await expect(page.locator("#sell-cargo")).toHaveText(
    `${cargo} crystals lost`,
  );

  // D: the label and the cargo line are readable and not clipped.
  for (const id of ["#sell", "#sell-label", "#sell-cargo"]) {
    const clipped = await page
      .locator(id)
      .evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(clipped, id).toBe(false);
  }
  const box = (await sell.boundingBox())!;
  const panel = (await page.locator(".sidebar").boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.width).toBeGreaterThan(0);
  expect(box.x).toBeGreaterThanOrEqual(panel.x);
  expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width + 0.5);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  await mkdir("output/playwright", { recursive: true });
  // The command panel alone: a full-page software-WebGL capture was the
  // slowest step of this scenario.
  await page.locator(".sidebar").screenshot({
    path: `output/playwright/sell-harvester-${testInfo.project.name}.png`,
  });

  // Paused, the button stays visible but cannot be used.
  await pause(page);
  await expect(sell).toBeDisabled();
  await resume(page);
  await expect(sell).toBeEnabled();

  const before = await state(page);
  await sell.click();
  await expect
    .poll(async () => (await state(page)).entities.some((e) => e.id === 2))
    .toBe(false);
  const after = await state(page);
  expect(after.players[0].credits).toBe(before.players[0].credits + 110);
  expect(after.players[0].gathered).toBe(before.players[0].gathered);
  expect(after.players[0].lost).toBe(before.players[0].lost);
  expect(after.events.filter((e) => e.type === "destroyed")).toEqual([]);
  await expect.poll(() => selected(page)).toEqual([]);
  await expect(sell).toBeHidden();
  await expect(page.locator("#message")).toHaveText("Sold 1 for ◆110");
  expect(errors).toEqual([]);
});

test("B: only the Sentinels near the base are sold; a far one alone explains why", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const sell = page.locator("#sell");
  // The control exists in the panel; hidden checks below are not vacuous.
  await expect(sell).toHaveCount(1);

  // Walk Sentinel #3 out of the 8-tile radius with a native right click.
  const sentinel = await point(page, 3);
  await page.mouse.click(sentinel.x, sentinel.y);
  await expect(page.locator("#selection-title")).toHaveText("Sentinel");
  await expect(sell).toBeVisible();
  await expect(page.locator("#sell-label")).toHaveText("Sell 1 · +◆ 45");
  await expect(page.locator("#sell-cargo")).toBeHidden();
  const far = await tilePoint(page, 16, 13);
  await page.mouse.click(far.x, far.y, { button: "right" });
  await expect
    .poll(
      async () =>
        (await state(page)).entities.find((e) => e.id === 3)!.order.type,
    )
    .toBe("move");
  await pause(page);
  await page.evaluate(() => window.__BAC__!.advance(300));
  const walked = (await state(page)).entities.find((e) => e.id === 3)!;
  expect(Math.floor(walked.x / 1000) - 5).toBeGreaterThan(8);
  await resume(page);

  // Alone, it stays visible but disabled with the reason.
  const away = await point(page, 3);
  await page.mouse.click(away.x, away.y);
  await expect.poll(() => selected(page)).toEqual([3]);
  await expect(sell).toBeVisible();
  await expect(sell).toBeDisabled();
  await expect(sell).toHaveAttribute(
    "title",
    "Too far from your headquarters.",
  );

  // All three: the label counts only the two at home.
  await page.getByRole("button", { name: /Select combat units/ }).click();
  await expect.poll(() => selected(page)).toEqual([3, 4, 5]);
  await expect(sell).toBeEnabled();
  await expect(page.locator("#sell-label")).toHaveText("Sell 2 · +◆ 90");
  await page.screenshot({
    path: `output/playwright/sell-partial-${testInfo.project.name}.png`,
  });
  const before = await state(page);
  await sell.click();
  await expect
    .poll(async () =>
      (await state(page)).entities
        .filter((e) => [3, 4, 5].includes(e.id))
        .map((e) => e.id),
    )
    .toEqual([3]);
  const after = await state(page);
  // The starting Harvester keeps delivering in real time; exclude its income.
  const net = (s: typeof after) => s.players[0].credits - s.players[0].gathered;
  expect(net(after)).toBe(net(before) + 90);
  expect(after.players[0].lost).toBe(before.players[0].lost);
  await expect(page.locator("#message")).toHaveText("Sold 2 for ◆90");
  expect(errors).toEqual([]);
});

test("C: the headquarters alone and an empty selection offer no Sell button", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const sell = page.locator("#sell");
  // The control exists in the panel; hidden checks below are not vacuous.
  await expect(sell).toHaveCount(1);
  await expect(sell).toBeHidden();
  const hq = await point(page, 1);
  await page.mouse.click(hq.x, hq.y);
  await expect(page.locator("#selection-title")).toHaveText("Headquarters");
  await expect(
    page.getByRole("button", { name: /Build Turret/ }),
  ).toBeVisible();
  await expect(sell).toBeHidden();
  // Control: a unit next to it does offer selling.
  const sentinel = await point(page, 4);
  await page.mouse.click(sentinel.x, sentinel.y);
  await expect(sell).toBeVisible();
  await page.keyboard.press("Escape");
  await expect.poll(() => selected(page)).toEqual([]);
  await expect(sell).toBeHidden();
  const s = await state(page);
  expect(s.entities.filter((e) => e.owner === 0)).toHaveLength(5);
  expect(errors).toEqual([]);
});
