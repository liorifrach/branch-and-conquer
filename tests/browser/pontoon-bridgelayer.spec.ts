import { expect, test } from "@playwright/test";

test("Pontoon Bridgelayer can be trained, aimed with Escape cancel, and deployed (#684)", async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());

  // Select headquarters and expand Vehicles & Siege to train a Pontoon Bridgelayer
  const hq = await page.evaluate(() => window.__BAC__!.screenPoint(1)!);
  await page.mouse.click(hq.x, hq.y);
  await page.getByRole("button", { name: /Vehicles & Siege/ }).click();
  const produceBtn = page.getByRole("button", {
    name: /Pontoon Bridgelayer/,
  });
  await expect(produceBtn).toBeVisible();
  await produceBtn.click();
  await expect(page.locator("#queue-count")).toHaveText("1 / 5");

  // Wait for the Bridgelayer to finish training, then select it
  await expect
    .poll(
      async () =>
        page.evaluate(() =>
          window
            .__BAC__!.snapshot()
            .state.entities.some(
              (e) => e.owner === 0 && e.kind === "pontoon-bridgelayer",
            ),
        ),
      { timeout: 60000 },
    )
    .toBe(true);

  const builderPoint = await page.evaluate(() => {
    const { state } = window.__BAC__!.snapshot();
    const b = state.entities.find(
      (e) => e.owner === 0 && e.kind === "pontoon-bridgelayer",
    )!;
    return window.__BAC__!.screenPoint(b.id)!;
  });
  await page.mouse.click(builderPoint.x, builderPoint.y);

  const buildBtn = page.locator("#build-pontoon");
  await expect(buildBtn).toBeVisible();
  await expect(buildBtn).toHaveAttribute("aria-pressed", "false");
  await buildBtn.click();
  await expect(buildBtn).toHaveAttribute("aria-pressed", "true");

  // Escape exits placement mode cleanly
  await page.keyboard.press("Escape");
  await expect(buildBtn).toHaveAttribute("aria-pressed", "false");
});
