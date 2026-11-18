import { expect, test, type Page } from "@playwright/test";
import { KEYBOARD_TEST_BUDGET, focusBody, openGame } from "./keyboard-match";

const tick = (page: Page) =>
  page.evaluate(() => window.__BAC__!.snapshot().state.tick);

/** Simulation ticks that pass during `ms` of real time. */
async function ticksDuring(page: Page, ms: number): Promise<number> {
  const before = await tick(page);
  await page.waitForTimeout(ms);
  return (await tick(page)) - before;
}

const chooseSpeed = async (page: Page, label: RegExp) => {
  await page.getByRole("radio", { name: label }).check();
};

test("Game speed is chosen in Settings, shown by the clock, remembered, and only changes the pace", async ({
  page,
}) => {
  test.setTimeout(KEYBOARD_TEST_BUDGET);
  const errors = await openGame(page);
  const badge = page.locator("#game-speed-badge");
  await expect(badge).toBeHidden();

  // Choose Fast from the main menu's Settings.
  const menu = page.getByRole("navigation", { name: "Main menu" });
  await menu.getByRole("button", { name: "Settings" }).click();
  await chooseSpeed(page, /^Fast ×1\.5$/);
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("bac-settings")!),
    ),
  ).toMatchObject({ gameSpeed: "fast", panSpeed: "normal" });
  await page.keyboard.press("Escape");
  await expect(badge).toBeVisible();
  await expect(badge).toHaveText("×1.5");
  await expect(badge).toHaveAttribute("title", "Game speed: Fast");

  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__!.snapshot().state.tick > 2);
  await focusBody(page);
  const fast = await ticksDuring(page, 2000);

  // Switch to Slow mid-match from the pause panel; the match continues from
  // the same tick.
  await page.keyboard.press("Space");
  await expect(page.locator("#paused-banner")).toBeVisible();
  const pausedAt = await tick(page);
  await page.locator("#pause-settings").click();
  await chooseSpeed(page, /^Slow ×0\.5$/);
  await page.keyboard.press("Escape");
  await expect(badge).toHaveText("×0.5");
  // Still paused: no time passes at any speed.
  expect(await ticksDuring(page, 500)).toBe(0);
  expect(await tick(page)).toBe(pausedAt);
  await focusBody(page);
  await page.keyboard.press("Space");
  await expect(page.locator("#paused-banner")).toBeHidden();
  const slow = await ticksDuring(page, 2000);
  // Fast (1.5×) is three times Slow (0.5×). Software-rendered frames are
  // uneven, so only require a clear difference.
  expect(fast).toBeGreaterThan(slow * 1.8);
  expect(slow).toBeGreaterThan(0);

  // The choice survives a reload; Normal hides the badge again.
  await page.reload();
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await expect(badge).toHaveText("×0.5");
  await menu.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("radio", { name: /^Slow ×0\.5$/ })).toBeChecked();
  await chooseSpeed(page, /^Normal ×1$/);
  await page.keyboard.press("Escape");
  await expect(badge).toBeHidden();
  expect(errors).toEqual([]);
});
