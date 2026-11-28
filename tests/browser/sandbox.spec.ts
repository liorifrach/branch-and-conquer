import { expect, test } from "@playwright/test";
import { openingCredits } from "../../packages/content/src/index";
import { SANDBOX_CREDITS } from "../../packages/simulation/src/index";
import { openGame, ui } from "./keyboard-match";

// Sandbox (#725): start a practice match from the main menu, switch the
// opponent, turn unlimited credits off, reveal the map, and confirm nothing
// is saved or recorded.

test("Sandbox starts from the menu and its panel changes the opponent, credits and map", async ({
  page,
}, info) => {
  const errors = await openGame(page);
  await page.locator("#mode-sandbox").click();
  await expect(page.locator("#difficulty-group-label")).toHaveText("Opponent");
  await expect(page.locator("#sandbox-start-passive")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator("#sandbox-start-off").click();
  await expect(page.locator("#setup-summary")).toContainText("Opponent Off");
  await page.locator("#sandbox-start-passive").click();
  const start = page.getByRole("button", { name: "Start sandbox" });
  await ui(start).toBeEnabled();
  await start.click();

  const panel = page.locator("#sandbox-panel");
  await ui(panel).toBeVisible();
  await expect(page.locator("#operation-mode")).toHaveText(
    "SANDBOX · PRACTICE ONLY",
  );
  await expect(page.locator("#credits")).toHaveText(
    SANDBOX_CREDITS.toLocaleString(),
  );
  const begun = await page.evaluate(() => window.__BAC__!.snapshot().state);
  expect(begun.mode).toBe("sandbox");
  expect(begun.sandbox!.opponent).toBe("passive");
  await page.screenshot({
    path: `output/playwright/sandbox-start-${info.project.name}.png`,
  });

  await page.locator("#sandbox-opponent-hard").click();
  await expect(page.locator("#sandbox-opponent-hard")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator("#sandbox-credits").click();
  await expect(page.locator("#credits")).toHaveText(
    openingCredits("standard").toLocaleString(),
  );
  await page.locator("#sandbox-reveal").click();
  await expect(page.locator("#sandbox-reveal")).toHaveText("Map revealed");
  await expect(page.locator("#sandbox-reveal")).toBeDisabled();
  const changed = await page.evaluate(() => window.__BAC__!.snapshot().state);
  expect(changed.sandbox).toEqual({
    opponent: "active",
    unlimitedCredits: false,
    mapRevealed: true,
  });
  expect(changed.difficulty).toBe("hard");
  expect(changed.explored[0].every((tile) => tile === 1)).toBe(true);
  await page.locator("#sandbox-opponent-passive").click();
  await page.screenshot({
    path: `output/playwright/sandbox-changed-${info.project.name}.png`,
  });

  // The practice match is never stored as a save, record or replay.
  await page.keyboard.press("Space");
  await expect(page.locator("#pause-save")).toBeHidden();
  const stored = await page.evaluate(() => Object.keys(localStorage));
  expect(stored.filter((key) => /record|saved|replay/i.test(key))).toEqual([]);
  expect(errors).toEqual([]);
});
