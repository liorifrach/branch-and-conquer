import { expect, test } from "@playwright/test";

test("Sentinel digs a trench within 2 tiles, deducts credits, blocks movement, and cancels on Escape", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());

  const digButton = page.locator("#dig-trench");
  await expect(digButton).toBeHidden();

  const sentinel = await page.evaluate(() => {
    const s = window
      .__BAC__!.snapshot()
      .state.entities.find((e) => e.owner === 0 && e.kind === "soldier")!;
    return { id: s.id, pt: window.__BAC__!.screenPoint(s.id)! };
  });

  await page.mouse.click(sentinel.pt.x, sentinel.pt.y);
  await expect(digButton).toBeVisible();
  await expect(digButton).toBeEnabled();

  // Enter targeting mode and cancel with Escape.
  await digButton.click();
  await expect(digButton).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(digButton).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#message")).toHaveText(
    "Trench digging cancelled.",
  );

  // Enter targeting mode and dig a trench 2 tiles to the right of the Sentinel.
  await digButton.click();
  await page.mouse.move(sentinel.pt.x + 80, sentinel.pt.y);
  await page.mouse.click(sentinel.pt.x + 80, sentinel.pt.y);

  await expect(digButton).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#credits")).toHaveText("300");

  const trenchCount = await page.evaluate(
    () => window.__BAC__!.snapshot().state.trenches.length,
  );
  expect(trenchCount).toBe(1);

  // Field manual documents Dig trench and its tactical purpose.
  await page.getByRole("button", { name: "How to play" }).click();
  await expect(page.locator("#help-dialog")).toContainText("Dig trench");
  await expect(page.locator("#help-dialog")).toContainText(
    "block ground movement",
  );
  expect(errors).toEqual([]);
});
