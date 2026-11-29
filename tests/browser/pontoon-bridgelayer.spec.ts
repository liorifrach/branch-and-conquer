import { expect, test } from "@playwright/test";

test("Pontoon Bridgelayer deploys, carries infantry, and collapses after damage (#684)", async ({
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
  // At 1366 px the event feed covers this tile in fit-map view. Center it
  // through the native minimap before issuing the battlefield order.
  const bankMinimap = await page.locator("#minimap").boundingBox();
  expect(bankMinimap).not.toBeNull();
  await page.mouse.dblclick(
    bankMinimap!.x + (bankMinimap!.width * 7.5) / 72,
    bankMinimap!.y + (bankMinimap!.height * 19.5) / 48,
  );
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());
  const bank = await page.evaluate(() => window.__BAC__!.screenTile(7, 19));
  expect(
    await page.evaluate(
      ([x, y]) => !!document.elementFromPoint(x, y)?.closest("#game"),
      [bank.x, bank.y] as const,
    ),
  ).toBe(true);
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

  // The native minimap centers and zooms the canal without changing the
  // selection. March the starting infantry over the newly active span.
  const minimap = await page.locator("#minimap").boundingBox();
  expect(minimap).not.toBeNull();
  await page.mouse.dblclick(
    minimap!.x + (minimap!.width * 7.5) / 72,
    minimap!.y + (minimap!.height * 16.5) / 48,
  );
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());
  await page.getByRole("button", { name: /^Select combat units/ }).click();
  const soldiers = await page.evaluate(() => {
    const { state, selected } = window.__BAC__!.snapshot();
    return state.entities
      .filter((e) => selected.includes(e.id) && e.kind === "soldier")
      .map((e) => e.id);
  });
  expect(soldiers.length).toBeGreaterThan(0);
  const nearBank = await page.evaluate(() => window.__BAC__!.screenTile(7, 19));
  await page.mouse.click(nearBank.x, nearBank.y, { button: "right" });
  await expect
    .poll(
      () =>
        page.evaluate((ids) => {
          window.__BAC__!.advance(30);
          return window
            .__BAC__!.snapshot()
            .state.entities.some(
              (e) =>
                ids.includes(e.id) &&
                e.health > 0 &&
                Math.abs(e.x - 7500) < 1800 &&
                Math.abs(e.y - 19500) < 1800,
            );
        }, soldiers),
      { timeout: 60000 },
    )
    .toBe(true);

  // The permanent road bridge is also nearby. Order a waypoint on this
  // pontoon first so the journey proves the new crossing rather than a
  // shortest path over the existing bridge.
  const pontoonTile = await page.evaluate(() =>
    window.__BAC__!.screenTile(7, 17),
  );
  await page.mouse.click(pontoonTile.x, pontoonTile.y, { button: "right" });
  await expect
    .poll(
      () =>
        page.evaluate((ids) => {
          window.__BAC__!.advance(10);
          return window
            .__BAC__!.snapshot()
            .state.entities.some(
              (e) =>
                ids.includes(e.id) &&
                e.health > 0 &&
                Math.floor(e.x / 1000) === 7 &&
                [16, 17].includes(Math.floor(e.y / 1000)),
            );
        }, soldiers),
      { timeout: 60000 },
    )
    .toBe(true);
  const farBank = await page.evaluate(() => window.__BAC__!.screenTile(7, 15));
  await page.mouse.click(farBank.x, farBank.y, { button: "right" });
  let usedPontoon = false;
  await expect
    .poll(
      async () => {
        const positions = await page.evaluate((ids) => {
          window.__BAC__!.advance(10);
          return window
            .__BAC__!.snapshot()
            .state.entities.filter((e) => ids.includes(e.id) && e.health > 0)
            .map((e) => ({ x: e.x, y: e.y }));
        }, soldiers);
        usedPontoon ||= positions.some(
          (e) =>
            Math.floor(e.x / 1000) === 7 &&
            [16, 17].includes(Math.floor(e.y / 1000)),
        );
        return usedPontoon && positions.some((e) => e.y < 16000);
      },
      { timeout: 60000 },
    )
    .toBe(true);
  await page.screenshot({
    path: `test-results/pontoon-crossed-${test.info().project.name}.png`,
  });

  // Send the survivors back across, then collapse the bridge while one is
  // physically on its water tiles. A partial hit also checks damage feedback.
  const returnBank = await page.evaluate(() =>
    window.__BAC__!.screenTile(7, 19),
  );
  await page.mouse.click(returnBank.x, returnBank.y, { button: "right" });
  await expect
    .poll(
      () =>
        page.evaluate((ids) => {
          window.__BAC__!.advance(5);
          return window
            .__BAC__!.snapshot()
            .state.entities.some(
              (e) =>
                ids.includes(e.id) &&
                e.health > 0 &&
                Math.floor(e.x / 1000) === 7 &&
                [16, 17].includes(Math.floor(e.y / 1000)),
            );
        }, soldiers),
      { timeout: 60000 },
    )
    .toBe(true);
  const before = await page.evaluate((soldierIds) => {
    const state = window.__BAC__!.snapshot().state;
    return {
      id: state.pontoons![0]!.id,
      health: state.pontoons![0]!.health,
      version: state.pontoonVersion ?? 0,
      occupants: state.entities
        .filter(
          (e) =>
            soldierIds.includes(e.id) &&
            e.health > 0 &&
            Math.floor(e.x / 1000) === 7 &&
            [16, 17].includes(Math.floor(e.y / 1000)),
        )
        .map((e) => e.id),
    };
  }, soldiers);
  expect(before.occupants.length).toBeGreaterThan(0);
  await page.evaluate(
    ({ id }) => window.__BAC__!.damagePontoonForTest(id, 50),
    before,
  );
  expect(
    await page.evaluate(
      () => window.__BAC__!.snapshot().state.pontoons![0]!.health,
    ),
  ).toBe(before.health - 50);
  const collapsed = await page.evaluate(({ id, health }) => {
    window.__BAC__!.damagePontoonForTest(id, health - 50);
    // Read before another simulation tick removes dead occupants.
    return window.__BAC__!.snapshot().state;
  }, before);
  expect(collapsed.pontoons).toHaveLength(0);
  expect(collapsed.pontoonVersion).toBe(before.version + 1);
  expect(collapsed.events.some((e) => e.type === "pontoon-destroyed")).toBe(
    true,
  );
  for (const id of before.occupants)
    expect(
      collapsed.entities.find((e) => e.id === id)?.health,
    ).toBeLessThanOrEqual(0);
  await page.screenshot({
    path: `test-results/pontoon-collapsed-${test.info().project.name}.png`,
  });
});
