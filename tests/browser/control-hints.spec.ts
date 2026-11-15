import { expect, test } from "@playwright/test";

test("shows the next battlefield action without intercepting orders or hiding feedback", async ({
  page,
}) => {
  const hint = page.locator("#control-hint");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(hint).toBeHidden();
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await expect(hint).toContainText("Click a unit");
  const bounds = await hint.boundingBox();
  expect(bounds).not.toBeNull();
  const point = {
    x: bounds!.x + bounds!.width / 2,
    y: bounds!.y + bounds!.height / 2,
  };
  expect(
    await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.matches("#game canvas"),
      point,
    ),
  ).toBe(true);

  await page.getByRole("button", { name: "Select combat units" }).click();
  await expect(hint).toContainText("an enemy to attack");
  await page.getByRole("button", { name: "Attack move" }).click();
  await expect(hint).toContainText("destination to attack-move");
  await page.mouse.click(point.x, point.y);
  await expect(page.locator("#message")).toHaveText("Order acknowledged.");
  await expect(hint).toContainText("an enemy to attack");

  // Changing selection during attack-move leaves it armed with no mobile units.
  await page.getByRole("button", { name: "Attack move" }).click();
  await page.locator("#home").click();
  await expect(hint).toContainText("Esc to leave attack-move");
  await page.keyboard.press("Escape");
  await expect(hint).toContainText("Click a unit");

  await page.locator("#home").click();
  await expect(hint).toContainText("rally point");
  await page.locator("#airstrike").click();
  await expect(hint).toContainText("center of the airstrike");
  await page.keyboard.press("Escape");
  await expect(hint).toContainText("rally point");
  await page.locator("#build-turret").click();
  await expect(hint).toContainText("open ground");
  await page.keyboard.press("Escape");
  await expect(hint).toContainText("rally point");

  await page.getByRole("button", { name: "How to play" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toContainText("Field manual");
  await expect(hint).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(hint).toContainText("rally point");
  expect(errors).toEqual([]);
});

test("remembers a keyboard user's hint preference through reload and restores it on request", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start skirmish" }).click();
  const toggle = page.locator("#toggle-control-hint");
  const hint = page.locator("#control-hint");
  await expect(toggle).toBeVisible();
  await toggle.focus();
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Space", { delay: 120 });
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(hint).toBeHidden();
  await expect(page.locator("#paused-banner")).toBeHidden();
  await page.reload();
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await expect(toggle).toHaveAccessibleName("Show control hint");
  await expect(hint).toBeHidden();
  await expect(toggle).toBeVisible();
  await toggle.focus();
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(hint).toBeVisible();
});
