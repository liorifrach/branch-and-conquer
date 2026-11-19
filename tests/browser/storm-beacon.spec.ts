import { expect, test, type Page } from "@playwright/test";

/** Screen position of a tile centre, derived from two known entity positions. */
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

/** Runs `change` against the live session (development builds only). */
async function stage(page: Page, change: string) {
  await page.evaluate(async (change) => {
    const path = "/src/game/session.ts";
    const session = await import(/* @vite-ignore */ path);
    new Function("session", change)(session);
  }, change);
}

const state = (page: Page) =>
  page.evaluate(() => window.__BAC__!.snapshot().state);

test("builds a Storm Beacon, shows both players its clock and calls a storm", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());
  await stage(page, "session.view.state.players[0].credits = 5000;");

  // Build through the headquarters' Build button.
  const hq = await page.evaluate(() => window.__BAC__!.screenPoint(1)!);
  await page.mouse.click(hq.x, hq.y);
  await page.getByRole("button", { name: /Build Storm Beacon/ }).click();
  const site = await tilePoint(page, 10, 9);
  await page.mouse.click(site.x, site.y);
  await expect
    .poll(async () =>
      (await state(page)).entities.some((e) => e.kind === "storm-beacon"),
    )
    .toBe(true);
  const status = page.locator("#storm-status");
  await expect(status).toBeVisible();
  await expect(status).toContainText("Your storm · Building");

  // Skip construction and the charge: both are covered tick by tick headlessly.
  await page.getByRole("button", { name: /^Pause/ }).click();
  await stage(
    page,
    `for (const e of session.view.state.entities)
       if (e.kind === "storm-beacon") { e.construction = 0; e.charge = 0; }`,
  );
  await page.evaluate(() => window.__BAC__!.advance(1));
  await expect(status).toContainText("Your storm · Storm ready");
  await page.getByRole("button", { name: /^Resume/ }).click();

  // Select the beacon, aim, cancel with Escape, then call it on a Sentinel.
  const beaconId = (await state(page)).entities.find(
    (e) => e.kind === "storm-beacon",
  )!.id;
  const beacon = await page.evaluate(
    (id) => window.__BAC__!.screenPoint(id)!,
    beaconId,
  );
  await page.mouse.click(beacon.x, beacon.y);
  const callStorm = page.getByRole("button", { name: /Call storm/ });
  await expect(callStorm).toBeEnabled();
  await callStorm.click();
  await expect(callStorm).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(callStorm).toHaveAttribute("aria-pressed", "false");
  await callStorm.click();
  const target = await page.evaluate(() => window.__BAC__!.screenPoint(3)!);
  await page.mouse.click(target.x, target.y);
  await page.getByRole("button", { name: /^Pause/ }).click();
  await page.evaluate(() => window.__BAC__!.advance(1));
  const called = await state(page);
  expect(called.storms).toHaveLength(1);
  await expect(status).toContainText("Your storm · Charging 3:00");
  await expect(callStorm).toBeDisabled();
  await page.evaluate(() => window.__BAC__!.advance(20));
  await page.screenshot({ path: info.outputPath("storm-warning.png") });

  // The marked Sentinel stands still and is struck when the warning ends.
  await page.evaluate(() => window.__BAC__!.advance(60));
  const struck = await state(page);
  expect(struck.storms).toEqual([]);
  expect(struck.entities.some((e) => e.id === 3)).toBe(false);
  expect(errors).toEqual([]);
});
