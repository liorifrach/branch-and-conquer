import { expect, type Page } from "@playwright/test";

/** Selects a battlefield via the dedicated Map Selection modal on the Start Screen. */
export async function selectBattlefield(page: Page, id: string): Promise<void> {
  await page.locator("#change-map").click();
  await page
    .locator(`#map-select-dialog button[data-battlefield="${id}"]`)
    .click();
}

/** Opens the Advanced setup dialog from the Start Screen. */
export async function openAdvancedSetup(page: Page): Promise<void> {
  const dialog = page.locator("#advanced-setup-dialog");
  if (await dialog.isVisible()) return;
  await page.locator("#open-advanced-setup").click();
  await expect(dialog).toBeVisible();
}

/** Opens a Main Menu header popover and clicks one of its items. */
export async function clickMenuUtility(
  page: Page,
  kind: "help" | "tools",
  itemId: string,
): Promise<void> {
  const toggleId = kind === "help" ? "menu-help-toggle" : "menu-tools-toggle";
  const panelId = kind === "help" ? "menu-help-menu" : "menu-tools-menu";
  const panel = page.locator(`#${panelId}`);
  if (!(await panel.isVisible())) {
    await page.locator(`#${toggleId}`).click();
    await expect(panel).toBeVisible();
  }
  await page.locator(`#${itemId}`).click();
}

/** Selects a Game Mode card on the Start Screen and clicks the unified Start CTA. */
export async function startMode(
  page: Page,
  mode: "skirmish" | "survival" | "naval",
): Promise<void> {
  await page.locator(`#mode-${mode}`).click();
  await page.locator("#start").click();
}
