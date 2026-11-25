import { expect, test } from "@playwright/test";

test("visual game setup: map modal, Escape focus return, mode-map compatibility, random seed, and scroll-free layout", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.evaluate(() => document.fonts.ready);

  // 1. Main Menu renders single selected map preview + Change map button, scroll-free.
  const startCard = page.locator("#start-screen .start-card");
  await expect(startCard).toBeVisible();
  await expect(page.locator("#selected-map-name")).toHaveText("Verdant Divide");
  await expect(page.locator("#change-map")).toBeVisible();
  await expect(page.locator("#fixed-map-notice")).toBeHidden();
  await expect(page.locator("#map-select-dialog")).not.toHaveAttribute("open");
  const fits = await startCard.evaluate(
    (el) => el.scrollHeight <= el.clientHeight,
  );
  expect(fits).toBe(true);

  // 2. Open Map Selection modal, verify 4 compatible maps, and press Escape -> focus returns to #change-map.
  await page.locator("#change-map").click();
  const dialog = page.locator("#map-select-dialog");
  await expect(dialog).toHaveAttribute("open", "");
  await expect(dialog.locator(".map-choice-card")).toHaveCount(4);
  await page.keyboard.press("Escape");
  await expect(dialog).not.toHaveAttribute("open");
  await expect(page.locator("#selected-map-name")).toHaveText("Verdant Divide");
  await expect(page.locator("#change-map")).toBeFocused();

  // 3. Pick Alpine Spring inside modal -> updates preview immediately and closes modal.
  await page.locator("#change-map").click();
  await dialog.locator('button[data-battlefield="alpine-spring"]').click();
  await expect(dialog).not.toHaveAttribute("open");
  await expect(page.locator("#selected-map-name")).toHaveText("Alpine Spring");
  await expect(page.locator("#setup-summary")).toHaveText(
    "Skirmish · Alpine Spring · Normal",
  );

  // 4. Switch to Naval Warfare -> fixed Tidal Reach notice, no Change map button; return restores Alpine Spring.
  await page.locator("#mode-naval").click();
  await expect(page.locator("#selected-map-name")).toHaveText("Tidal Reach");
  await expect(page.locator("#change-map")).toBeHidden();
  await expect(page.locator("#fixed-map-notice")).toBeVisible();
  await expect(page.locator("#start")).toContainText("Start naval warfare");

  await page.locator("#mode-skirmish").click();
  await expect(page.locator("#selected-map-name")).toHaveText("Alpine Spring");
  await expect(page.locator("#change-map")).toBeVisible();

  // 5. Switch to Survival -> difficulty locked with clear explanation.
  await page.locator("#mode-survival").click();
  await expect(page.locator("#difficulty-normal")).toBeDisabled();
  await expect(page.locator("#difficulty-hard")).toBeDisabled();
  await expect(page.locator("#difficulty-hint")).toContainText(
    "Fixed 3-wave schedule",
  );
  await expect(page.locator("#start")).toContainText("Start survival");

  // 6. Pick Random Map -> live procedural canvas + seed controls appear on Main Menu.
  await page.locator("#mode-skirmish").click();
  await page.locator("#change-map").click();
  await dialog.locator('button[data-battlefield="random"]').click();
  await expect(page.locator("#selected-map-canvas")).toBeVisible();
  await expect(page.locator("#battlefield-seed-row")).toBeVisible();
  await page.locator("#battlefield-seed").fill("424242");
  await expect(page.locator("#setup-summary")).toHaveText(
    "Skirmish · Random #424242 · Normal",
  );

  // 7. Start match launches cleanly with zero page errors.
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await expect(page.locator("#start-screen")).toBeHidden();
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());
  expect(errors).toEqual([]);
});
