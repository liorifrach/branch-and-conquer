import { expect, test } from "@playwright/test";

test("places objective and Select combat units above the fold and renders distinct VICTORY / DEFEAT screens", async ({
  page,
}) => {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.getByRole("button", { name: "Start skirmish" }).click();

  const viewport = page.viewportSize()!;
  const objectiveBox = await page.locator(".objective").boundingBox();
  const armyBox = await page.locator("#select-army").boundingBox();
  const productionBox = await page.locator(".production-panel").boundingBox();
  expect(objectiveBox).not.toBeNull();
  expect(armyBox).not.toBeNull();
  expect(productionBox).not.toBeNull();
  // Objective and Select combat units sit above Base production and within the viewport.
  expect(objectiveBox!.y).toBeLessThan(armyBox!.y);
  expect(armyBox!.y).toBeLessThan(productionBox!.y);
  expect(armyBox!.y + armyBox!.height).toBeLessThanOrEqual(viewport.height);

  // Verify VICTORY presentation and buttons.
  await page.evaluate(async () => {
    const session = "/src/game/session.ts";
    const { view } = (await import(/* @vite-ignore */ session)) as {
      view: {
        state: {
          entities: Array<{ owner: number; kind: string; health: number }>;
        };
      };
    };
    const redHq = view.state.entities.find(
      (e) => e.owner === 1 && e.kind === "headquarters",
    );
    if (redHq) redHq.health = 0;
    window.__BAC__!.advance(1);
  });
  const result = page.locator("#result-screen");
  await expect(result).toBeVisible();
  await expect(result).toHaveAttribute("data-outcome", "victory");
  await expect(page.locator("#result-kicker")).toHaveText(
    "MISSION ACCOMPLISHED",
  );
  await expect(page.locator("#result-title")).toHaveText("Victory.");
  await expect(result.locator(".result-summary")).toBeVisible();
  await expect(page.locator("#restart")).toBeVisible();
  await expect(page.locator("#result-menu")).toBeVisible();

  // Play again via keyboard (Enter on focused button) and verify DEFEAT presentation.
  await page.locator("#restart").focus();
  await page.keyboard.press("Enter");
  await expect(result).toBeHidden();
  await page.evaluate(async () => {
    const session = "/src/game/session.ts";
    const { view } = (await import(/* @vite-ignore */ session)) as {
      view: {
        state: {
          entities: Array<{ owner: number; kind: string; health: number }>;
        };
      };
    };
    const blueHq = view.state.entities.find(
      (e) => e.owner === 0 && e.kind === "headquarters",
    );
    if (blueHq) blueHq.health = 0;
    window.__BAC__!.advance(1);
  });
  await expect(result).toBeVisible();
  await expect(result).toHaveAttribute("data-outcome", "defeat");
  await expect(page.locator("#result-kicker")).toHaveText("COMMAND LOST");
  await expect(page.locator("#result-title")).toHaveText("Command lost.");
  await expect(result.locator(".result-summary")).toBeVisible();
  await expect(page.locator("#restart")).toBeVisible();
  await expect(page.locator("#result-menu")).toBeVisible();
});
