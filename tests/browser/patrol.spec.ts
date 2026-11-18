import { expect, test } from "@playwright/test";

test("issues and stops a patrol through the command panel", async ({
  page,
}) => {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(3));
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__!.viewDrawn());

  const button = page.getByRole("button", { name: "Patrol", exact: true });
  const stop = page.getByRole("button", { name: /^Stop/ });
  const description = page.locator("#selection-description");
  await expect(button).toBeDisabled();

  const soldier = await page.evaluate(() => window.__BAC__!.screenPoint(3)!);
  await page.mouse.click(soldier.x, soldier.y);
  await expect(button).toBeEnabled();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect(button).toBeEnabled();

  await button.click();
  await page.mouse.click(soldier.x, soldier.y);
  await expect(page.locator("#message")).toHaveText(
    "Choose a different tile to patrol.",
  );

  await button.click();
  await page.mouse.click(soldier.x + 3 * 40, soldier.y);
  await expect(description).toHaveText(/Patrolling/);
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect(description).toHaveText("Patrolling · returning", {
    timeout: 12_000,
  });
  await stop.click();
  await expect(description).toHaveText(/Holding position/);
});
