import { expect, test } from "@playwright/test";

test("completes a skirmish through the real interface", async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.RUN_FULL_MATCH !== "1",
    "Opt-in real-time match validation",
  );
  test.setTimeout(12 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.locator("#produce-harvester").click();
  for (let turn = 0; turn < 32; turn++) {
    if (await page.locator("#result-screen").isVisible()) break;
    for (let i = 0; i < 5; i++) {
      if (!(await page.locator("#produce-soldier").isEnabled())) break;
      await page.locator("#produce-soldier").click();
      await page.waitForTimeout(100);
    }
    await page.locator("#select-army").click();
    // Bring the enemy headquarters into view with the minimap, as a player would.
    const enemy = await page.evaluate(() => {
      const state = window.__BAC__!.snapshot().state;
      const hq = state.entities.find((e) => e.id === 6);
      return hq
        ? {
            x: hq.x / (state.map.width * 1000),
            y: hq.y / (state.map.height * 1000),
          }
        : null;
    });
    if (enemy) {
      const box = (await page.locator("#minimap").boundingBox())!;
      await page.locator("#minimap").click({
        position: { x: enemy.x * box.width, y: enemy.y * box.height },
      });
      await page.waitForTimeout(100);
    }
    const target = await page.evaluate(() => window.__BAC__!.screenPoint(6));
    if (target) await page.mouse.click(target.x, target.y, { button: "right" });
    await page.waitForTimeout(20000);
  }
  await expect(page.locator("#result-screen")).toBeVisible();
  console.log(
    "Full match result:",
    await page.evaluate(() => {
      const s = window.__BAC__!.snapshot().state;
      return { outcome: s.outcome, seconds: s.tick / 20, players: s.players };
    }),
  );
  await page.screenshot({
    path: `output/playwright/full-match-${testInfo.project.name}.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "Play again" }).click();
  await expect(page.locator("#result-screen")).toBeHidden();
  expect(
    await page.evaluate(
      () => window.__BAC__!.snapshot().state.players[0].produced,
    ),
  ).toBe(0);
  expect(errors).toEqual([]);
});
