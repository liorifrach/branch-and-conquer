import { expect, test, type Page } from "@playwright/test";
import { PAN_SPEED_FACTORS } from "../../apps/web/src/settings";

const menu = (page: Page) =>
  page.getByRole("navigation", { name: "Main menu" });
const settingsDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Settings" });
const stored = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("bac-settings") ?? "{}"));

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
});

test("changes settings from the menu, applies them, and remembers them", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await expect(menu(page)).toBeVisible();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(settingsDialog(page)).toBeVisible();

  await page.getByLabel("Sound effects").uncheck();
  await expect(page.locator("#audio")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("slider", { name: "Volume" })).toBeDisabled();
  await page.getByLabel("Sound effects").check();
  await page.getByRole("slider", { name: "Volume" }).fill("35");
  await expect(page.locator("#setting-volume-value")).toHaveText("35%");
  await page.getByText("Fast", { exact: true }).click();
  expect(await stored(page)).toEqual({
    sound: true,
    volume: 35,
    panSpeed: "fast",
  });

  await page.getByRole("button", { name: /Done/ }).click();
  await expect(settingsDialog(page)).toBeHidden();
  // The top-bar sound toggle and the dialog share one setting.
  await page.locator("#audio").click();
  expect((await stored(page)).sound).toBe(false);

  await page.reload();
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByLabel("Sound effects")).not.toBeChecked();
  await expect(page.getByRole("slider", { name: "Volume" })).toHaveValue("35");
  await expect(page.getByRole("radio", { name: "Fast" })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(settingsDialog(page)).toBeHidden();
  expect(errors).toEqual([]);
});

test("falls back to defaults for corrupt settings and keeps the old sound choice", async ({
  page,
}) => {
  await page.evaluate(() => {
    localStorage.setItem("bac-settings", "{not json");
    localStorage.setItem("bac-sound", "off");
  });
  await page.reload();
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByLabel("Sound effects")).not.toBeChecked();
  await expect(page.getByRole("slider", { name: "Volume" })).toHaveValue("80");
  await expect(page.getByRole("radio", { name: "Normal" })).toBeChecked();
});

test("opens the field manual from the menu without starting the match", async ({
  page,
}) => {
  await menu(page).getByRole("button", { name: "How to play" }).click();
  await expect(page.getByRole("dialog")).toContainText("Field manual");
  await page.getByRole("button", { name: "Close field manual" }).click();
  await expect(menu(page)).toBeVisible();
  expect(await page.evaluate(() => window.__BAC__!.snapshot().state.tick)).toBe(
    0,
  );
});

test("returns to the menu from the pause panel with a fresh match", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await expect(menu(page)).toBeHidden();
  await page.evaluate(() => window.__BAC__!.advance(40));
  const hq = await page.evaluate(() => window.__BAC__!.screenPoint(1)!);
  await page.mouse.click(hq.x, hq.y);
  await expect(page.locator("#selection-title")).toHaveText("Headquarters");

  await page.getByRole("button", { name: /^Pause/ }).click();
  // Settings during a match keep it paused afterwards.
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: /Done/ }).click();
  await expect(page.locator("#paused-banner")).toBeVisible();

  await page.getByRole("button", { name: "Main menu" }).click();
  await expect(menu(page)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Start skirmish" }),
  ).toBeFocused();
  await expect(page.locator("#paused-banner")).toBeHidden();
  const snapshot = await page.evaluate(() => window.__BAC__!.snapshot());
  expect(snapshot.state.tick).toBe(0);
  expect(snapshot.selected).toEqual([]);
  // The match stays stopped on the menu.
  expect(await page.evaluate(() => window.__BAC__!.advance(5).advanced)).toBe(
    0,
  );

  await page.getByRole("button", { name: "Start skirmish" }).click();
  await expect
    .poll(() => page.evaluate(() => window.__BAC__!.snapshot().state.tick))
    .toBeGreaterThan(0);
});

test("returns to the menu from the result screen", async ({ page }) => {
  test.setTimeout(120000);
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.getByRole("button", { name: /^Pause/ }).click();
  // Without player input the opponent wins.
  const end = await page.evaluate(() => window.__BAC__!.advance(12000));
  expect(end.outcome).toBe("red");
  await expect(page.locator("#result-screen")).toBeVisible();

  await page.getByRole("button", { name: "Main menu" }).click();
  await expect(page.locator("#result-screen")).toBeHidden();
  await expect(menu(page)).toBeVisible();
  const state = await page.evaluate(() => window.__BAC__!.snapshot().state);
  expect(state.outcome).toBe("playing");
  expect(state.tick).toBe(0);
});

test("toggles full screen from the menu and the pause panel", async ({
  page,
}) => {
  const fullscreen = () =>
    page.evaluate(() => document.fullscreenElement !== null);
  const menuButton = menu(page).getByRole("button", { name: /full screen/i });
  await menuButton.click();
  await expect.poll(fullscreen).toBe(true);
  await expect(menuButton).toHaveText("Exit full screen");
  await expect(menuButton).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.getByRole("button", { name: /^Pause/ }).click();
  const pauseButton = page
    .locator("#paused-banner")
    .getByRole("button", { name: /full screen/i });
  await expect(pauseButton).toHaveText("Exit full screen");
  await pauseButton.click();
  await expect.poll(fullscreen).toBe(false);
  await expect(pauseButton).toHaveText("Full screen");
  // Toggling full screen leaves the match paused.
  await expect(page.locator("#paused-banner")).toBeVisible();
});

test("Escape closes a dialog without also clearing the battlefield selection", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.getByRole("button", { name: /Select combat units/ }).click();
  const selected = async () =>
    (await page.evaluate(() => window.__BAC__!.snapshot().selected)).length;
  await expect.poll(selected).toBe(3);
  await page.getByRole("button", { name: /^Pause/ }).click();
  for (const open of ["Settings", "Field manual"] as const) {
    if (open === "Settings")
      await page
        .locator("#paused-banner")
        .getByRole("button", { name: "Settings" })
        .click();
    else await page.getByRole("button", { name: "How to play" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    if (open === "Settings")
      await page.getByRole("slider", { name: "Volume" }).focus();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(await selected()).toBe(3);
  }
  await expect(page.locator("#paused-banner")).toBeVisible();
});

test("camera pan speed: Normal keeps the previous speed and Fast pans farther than Slow", async ({
  page,
}) => {
  // The previous fixed factor was 0.55 world pixels per millisecond.
  expect(PAN_SPEED_FACTORS.normal).toBe(0.55);
  expect(PAN_SPEED_FACTORS.slow).toBeLessThan(PAN_SPEED_FACTORS.normal);
  expect(PAN_SPEED_FACTORS.fast).toBeGreaterThan(PAN_SPEED_FACTORS.normal);

  const panned = async (speed: "Slow" | "Fast") => {
    await page.goto("/");
    await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
    await menu(page).getByRole("button", { name: "Settings" }).click();
    await page.getByText(speed, { exact: true }).click();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Start skirmish" }).click();
    await page
      .locator("canvas")
      .first()
      .click({ position: { x: 5, y: 5 } });
    const before = await page.evaluate(() => window.__BAC__!.screenPoint(1)!.x);
    await page.keyboard.down("d");
    await page.waitForTimeout(600);
    await page.keyboard.up("d");
    const after = await page.evaluate(() => window.__BAC__!.screenPoint(1)!.x);
    return before - after;
  };
  const slow = await panned("Slow");
  const fast = await panned("Fast");
  expect(slow).toBeGreaterThan(0);
  // 0.85 vs 0.35: allow generous room for frame timing.
  expect(fast).toBeGreaterThan(slow * 1.5);
});
