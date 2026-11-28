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
        page.evaluate(() => {
          window.__BAC__!.advance(100);
          return window
            .__BAC__!.snapshot()
            .state.entities.some(
              (e) => e.owner === 0 && e.kind === "pontoon-bridgelayer",
            );
        }),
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

  // The NW canal on Verdant Divide is two tiles wide. Move the engineer to
  // its near bank so the entire crossing is explored before placing it.
  await page.getByRole("button", { name: "Fit map" }).click();
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());
  const bank = await page.evaluate(() => window.__BAC__!.screenTile(7, 19));
  await page.mouse.click(bank.x, bank.y, { button: "right" });
  await expect
    .poll(
      async () => {
        return page.evaluate(() => {
          window.__BAC__!.advance(100);
          const state = window.__BAC__!.snapshot().state;
          return state.explored[0][16 * state.map.width + 7] === 1;
        });
      },
      { timeout: 60000 },
    )
    .toBe(true);

  await buildBtn.click();
  const invalid = await page.evaluate(() => window.__BAC__!.screenTile(7, 19));
  await page.mouse.move(invalid.x, invalid.y);
  await expect
    .poll(() => page.evaluate(() => window.__BAC__!.pontoonAim()?.plan.ok))
    .toBe(false);
  await page.mouse.click(invalid.x, invalid.y);
  expect(
    await page.evaluate(() => window.__BAC__!.snapshot().state.pontoons ?? []),
  ).toHaveLength(0);
  // A refused command may leave targeting; re-enter for a valid placement.
  if ((await buildBtn.getAttribute("aria-pressed")) === "false")
    await buildBtn.click();
  await expect(buildBtn).toHaveAttribute("aria-pressed", "true");

  // The top canal row falls beneath the event-history overlay at 1366px;
  // the lower water row is directly clickable at both supported sizes.
  const site = await page.evaluate(() => window.__BAC__!.screenTile(7, 17));
  await page.mouse.move(site.x, site.y);
  await expect
    .poll(() => page.evaluate(() => window.__BAC__!.pontoonAim()?.plan.ok))
    .toBe(true);
  await page.screenshot({
    path: `test-results/pontoon-preview-${test.info().project.name}.png`,
  });
  await page.mouse.click(site.x, site.y);
  await expect(buildBtn).toHaveAttribute("aria-pressed", "false");
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          window.__BAC__!.advance(10);
          return window.__BAC__!.snapshot().state.pontoons?.[0]?.status;
        }),
      { timeout: 60000 },
    )
    .toBe("building");
  const started = await page.evaluate(
    () => window.__BAC__!.snapshot().state.pontoons![0]!.progress,
  );
  expect(started).toBeLessThan(100);
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          window.__BAC__!.advance(100);
          return window.__BAC__!.snapshot().state.pontoons?.[0]?.status;
        }),
      { timeout: 60000 },
    )
    .toBe("active");
  await page.screenshot({
    path: `test-results/pontoon-active-${test.info().project.name}.png`,
  });
});
