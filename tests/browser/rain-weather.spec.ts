import { expect, test } from "@playwright/test";

test("shows the forecast, then rain with its slowdown", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());
  const weather = page.locator("#weather");
  await expect(weather).toContainText("Clear · rain in");
  await page.getByRole("button", { name: /^Pause/ }).click();
  await page.evaluate(async () => {
    const path = "/src/game/session.ts";
    const { view } = await import(/* @vite-ignore */ path);
    view.state.tick = 2995;
  });
  await page.evaluate(() => window.__BAC__!.advance(10));
  await expect(weather).toContainText("Rain · −25% speed");
  await expect(weather).toHaveClass(/raining/);
  await page.screenshot({ path: info.outputPath("rain.png") });
  expect(errors).toEqual([]);
});
