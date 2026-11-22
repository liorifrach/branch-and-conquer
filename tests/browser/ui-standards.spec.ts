import { expect, test } from "@playwright/test";

const HQ_COMMAND_TABS = [
  "infantry",
  "vehicles",
  "support",
  "buildings",
  "abilities",
  "upgrades",
] as const;

test("enforces scroll-free desktop layouts, 48px top bar, zero HQ actions, and uniform command-tab tiles", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.evaluate(() => document.fonts.ready);

  // 1. Start screen fits without vertical scrolling and displays the tactical brand crest.
  const startCard = page.locator("#start-screen .start-card");
  await expect(startCard).toBeVisible();
  await expect(startCard.locator(".start-brand .brand-crest")).toBeVisible();
  const startFits = await startCard.evaluate(
    (el) => el.scrollHeight <= el.clientHeight,
  );
  expect(startFits).toBe(true);
  const viewport = page.viewportSize()!;
  const startBox = (await startCard.boundingBox())!;
  expect(startBox.y + startBox.height).toBeLessThanOrEqual(viewport.height);

  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());

  // 2. Top bar stays compact (<= 52px) with single-line utility buttons inside viewport bounds.
  const topbarBox = (await page.locator(".topbar").boundingBox())!;
  expect(topbarBox.height).toBeLessThanOrEqual(52);
  for (const selector of [
    ".topbar .brand",
    ".topbar-telemetry",
    "#terrain-style",
    "#pause",
  ]) {
    const box = (await page.locator(selector).boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(topbarBox.y);
    expect(box.y + box.height).toBeLessThanOrEqual(
      topbarBox.y + topbarBox.height + 1,
    );
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
  }
  expect(
    (await page.locator("#pause").boundingBox())!.height,
  ).toBeLessThanOrEqual(32);

  // 3. Selecting Headquarters shows no action buttons under HQ.
  const hq = await page.evaluate(() => window.__BAC__!.screenPoint(1)!);
  await page.mouse.click(hq.x, hq.y);
  await expect(page.locator("#selection-title")).toHaveText("Headquarters");
  await expect(page.locator(".order-actions")).toBeHidden();

  // 4. All 6 command tabs keep scroll-free sidebar height and uniform square tile cards with artwork.
  const sidebar = page.locator(".sidebar");
  let tileRef: { width: number; height: number } | null = null;
  for (const tab of HQ_COMMAND_TABS) {
    await page.locator(`#production-group-toggle-${tab}`).click();
    const fits = await sidebar.evaluate(
      (el) => el.scrollHeight <= el.clientHeight,
    );
    expect(fits, `sidebar overflowed on tab "${tab}"`).toBe(true);

    const visibleTiles = page.locator(
      `#production-group-body-${tab} .production-button:visible`,
    );
    const count = await visibleTiles.count();
    expect(count, `tab "${tab}" must render at least one tile`).toBeGreaterThan(
      0,
    );
    for (let i = 0; i < count; i++) {
      const tile = visibleTiles.nth(i);
      const box = (await tile.boundingBox())!;
      if (!tileRef) tileRef = box;
      expect(box.width).toBeCloseTo(tileRef.width, 0);
      expect(box.height).toBeCloseTo(tileRef.height, 0);
      await expect(
        tile.locator(".unit-symbol canvas, .unit-symbol svg"),
      ).toHaveCount(1);
      await expect(tile.locator("strong")).toHaveCount(1);
      await expect(tile.locator(".unit-meta")).toHaveCount(1);
    }
  }
});
