import { expect, test } from "@playwright/test";
import type Phaser from "phaser";
import type { BattleScene } from "../../apps/web/src/game/BattleScene";
import type * as SessionModule from "../../apps/web/src/game/session";

test("Bulldozer can be produced, toggles Clear obstacle mode, and removes a rock sprite", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Start skirmish" }).click();

  // Select headquarters and queue a Bulldozer.
  await page.locator("#home").click();
  await page.locator("#produce-bulldozer").click();
  await page.evaluate(() => window.__BAC__!.advance(110));

  const countRockSprites = () =>
    page.evaluate(async () => {
      const scenePath = "/src/game/create-renderer.ts";
      const { battle }: { battle: BattleScene } = await import(
        /* @vite-ignore */ scenePath
      );
      return battle.children.list
        .filter(
          (child): child is Phaser.GameObjects.Image => child.type === "Image",
        )
        .filter((image) => image.texture.key === "moss-rocks").length;
    });

  const rockCountBefore = await countRockSprites();

  // Select the newly produced Bulldozer and verify the Clear obstacle button & shortcut.
  const dozerId = await page.evaluate(async () => {
    const sessionPath = "/src/game/session.ts";
    const { view }: typeof SessionModule = await import(
      /* @vite-ignore */ sessionPath
    );
    const dozer = view.state.entities.find(
      (e) => e.owner === 0 && e.kind === "bulldozer",
    );
    if (!dozer) return null;
    view.selected = [dozer.id];
    return dozer.id;
  });
  expect(dozerId).not.toBeNull();

  const clearButton = page.locator("#clear-obstacle");
  await expect(clearButton).toBeVisible();
  await clearButton.click();
  await expect(clearButton).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(clearButton).toHaveAttribute("aria-pressed", "false");

  // Place Bulldozer right beside rock [7, 4] and issue clear-obstacle.
  await page.evaluate(async (id) => {
    const sessionPath = "/src/game/session.ts";
    const { issue, view }: typeof SessionModule = await import(
      /* @vite-ignore */ sessionPath
    );
    const dozer = view.state.entities.find((e) => e.id === id)!;
    dozer.x = 6500;
    dozer.y = 4500;
    issue({ type: "clear-obstacle", entityIds: [id], tileX: 7, tileY: 4 });
  }, dozerId!);

  // Advance halfway through clearing and verify live progress description.
  await page.evaluate(() => window.__BAC__!.advance(30));
  await expect(page.locator("#selection-description")).toContainText(
    "Clearing obstacle",
  );

  // Finish clearing and verify terrain tile + Phaser rock sprite are removed.
  await page.evaluate(() => window.__BAC__!.advance(40));
  const tile = await page.evaluate(async () => {
    const sessionPath = "/src/game/session.ts";
    const { view }: typeof SessionModule = await import(
      /* @vite-ignore */ sessionPath
    );
    return view.state.map.terrain[4 * view.state.map.width + 7];
  });
  expect(tile).toBe(0);
  await expect.poll(countRockSprites).toBe(rockCountBefore - 1);
  expect(errors).toEqual([]);
});
