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

const tower = async (page: Page) =>
  (await state(page)).entities.find((e) => e.kind === "sniper-tower");

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.getByRole("button", { name: /^Pause/ }).click();
  await page.getByRole("button", { name: /^Resume/ }).click();
});

test("builds a Sniper Tower from the headquarters and it engages the opponent's attack", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const build = page.getByRole("button", { name: /Build Sniper Tower/ });
  await expect(build).toBeHidden();
  const hq = await page.evaluate(() => window.__BAC__!.screenPoint(1)!);
  await page.mouse.click(hq.x, hq.y);
  await expect(build).toBeEnabled();
  await expect(page.locator("#build-sniper-tower-cost")).toHaveText("◆ 300");
  // Both defenses are offered side by side.
  await expect(
    page.getByRole("button", { name: /Build Turret/ }),
  ).toBeVisible();

  await build.click();
  await expect(build).toHaveAttribute("aria-pressed", "true");
  const site = await tilePoint(page, 10, 13);
  await page.mouse.move(site.x, site.y);
  await expect(page.locator("#message")).toHaveText(
    "Left click to build the Sniper Tower.",
  );
  await mkdir("output/playwright", { recursive: true });
  await page.screenshot({
    path: `output/playwright/sniper-tower-preview-${testInfo.project.name}.png`,
  });
  const credits = (await state(page)).players[0].credits;
  await page.mouse.click(site.x, site.y);
  await expect(build).toHaveAttribute("aria-pressed", "false");
  await expect
    .poll(async () => (await tower(page))?.construction)
    .toBeGreaterThan(0);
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
  await page.screenshot({
    path: `output/playwright/sniper-tower-built-${testInfo.project.name}.png`,
  });

  // Let the computer opponent's own attack arrive: the tower fires, then
  // reloads for its full cooldown (the ring on the tower shows this).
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
  await page.screenshot({
    path: `output/playwright/sniper-tower-firing-${testInfo.project.name}.png`,
  });
  expect(errors).toEqual([]);
});
