import { expect, test } from "@playwright/test";
import { restartFromPause } from "./match-controls";

test("tactical markers can be placed, cancelled, removed and reset", async ({
  page,
}) => {
  test.setTimeout(90000);

  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/");

  const panel = page.locator("#tactical-marker-panel");
  const place = page.locator("#place-tactical-marker");
  const count = page.locator("#tactical-marker-count");

  await expect(panel).toBeHidden();

  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());

  await expect(panel).toBeVisible();
  await expect(count).toHaveText("0 / 5");

  // Select a friendly unit before placing a marker.
  const unit = await page.evaluate(() => window.__BAC__!.screenPoint(3)!);
  await page.mouse.click(unit.x, unit.y);

  const originalSelection = await page.evaluate(
    () => window.__BAC__!.snapshot().selected,
  );

  // Activate marker placement.
  await place.click();
  await expect(place).toHaveAttribute("aria-pressed", "true");

  const field = (await page.locator("#game canvas").boundingBox())!;
  const target = {
    x: field.x + field.width * 0.65,
    y: field.y + field.height * 0.43,
  };

  await page.mouse.click(target.x, target.y);

  await expect(count).toHaveText("1 / 5");
  await expect(place).toHaveAttribute("aria-pressed", "false");

  const remove = page.getByRole("button", {
    name: "Remove tactical marker 1",
  });
  await expect(remove).toBeVisible();

  // Placement must not change the current unit selection.
  expect(
    await page.evaluate(() => window.__BAC__!.snapshot().selected),
  ).toEqual(originalSelection);

  // Verify that the marker is also painted on the minimap.
  await expect
    .poll(async () =>
      page.evaluate(async () => {
        const path = "/src/game/tactical-markers.ts";
        const { tacticalMarkers } = await import(/* @vite-ignore */ path);

        const marker = tacticalMarkers.markers[0];
        if (!marker) return false;

        const canvas = document.querySelector<HTMLCanvasElement>("#minimap")!;
        const context = canvas.getContext("2d")!;
        const x = Math.round((marker.x * 4) / 1000);
        const y = Math.round((marker.y * 4) / 1000);

        // The marker is drawn using a yellow flag.
        for (let dy = -5; dy <= 5; dy++) {
          for (let dx = -5; dx <= 7; dx++) {
            const px = x + dx;
            const py = y + dy;
            if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height)
              continue;

            const data = context.getImageData(px, py, 1, 1).data;
            if (
              data[0]! > 225 &&
              data[1]! > 175 &&
              data[2]! > 65 &&
              data[2]! < 180
            )
              return true;
          }
        }
        return false;
      }),
    )
    .toBe(true);

  // Escape cancels placement but preserves existing markers.
  await place.click();
  await expect(place).toHaveAttribute("aria-pressed", "true");

  await page.keyboard.press("Escape");

  await expect(place).toHaveAttribute("aria-pressed", "false");
  await expect(count).toHaveText("1 / 5");

  // Remove an individual marker.
  await remove.click();
  await expect(count).toHaveText("0 / 5");

  // Place another marker, then restart the match.
  await place.click();
  await page.mouse.click(target.x, target.y);
  await expect(count).toHaveText("1 / 5");

  await page.getByRole("button", { name: /^Pause/ }).click();
  await restartFromPause(page);

  await expect(count).toHaveText("0 / 5");
  await expect(place).toHaveAttribute("aria-pressed", "false");

  expect(errors).toEqual([]);
});
