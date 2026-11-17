import { expect, test } from "@playwright/test";

test("cancel production names the last unit and previews its current refund", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.locator("#home").click();
  const cancel = page.locator("#cancel-production");
  await expect(cancel).toBeHidden();
  await page.locator("#produce-harvester").click();
  await page.locator("#produce-soldier").click();
  await expect(cancel).toHaveText("Cancel Sentinel · Refund 90 credits");
  await cancel.click();

  await page.locator("#pause").click();
  // Run any pending cancel command, then inspect the stable paused queue.
  await page.evaluate(() => window.__BAC__!.advance(5));
  const item = await page.evaluate(
    () =>
      window
        .__BAC__!.snapshot()
        .state.entities.find((e) => e.kind === "headquarters" && e.owner === 0)!
        .queue[0]!,
  );
  expect(item.kind).toBe("harvester");
  expect(item.remaining).toBeLessThan(item.total);
  await expect(cancel).toHaveText(
    `Cancel Harvester · Refund ${Math.floor((220 * item.remaining) / item.total)} credits`,
  );
  await expect(cancel).toBeDisabled();
  await page.locator("#pause").click();
  await cancel.click();
  await expect(cancel).toBeHidden();
});
