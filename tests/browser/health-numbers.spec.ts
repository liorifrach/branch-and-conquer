import { expect, test } from "@playwright/test";
import type { BattleScene } from "../../apps/web/src/game/BattleScene";
import type { GameView } from "../../apps/web/src/game/session";
import type Phaser from "phaser";

test("world health numbers follow damage, healing and removal even for unselected pieces", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.getByRole("button", { name: /^Pause/ }).click();
  const result = await page.evaluate(async () => {
    const scenePath = "/src/game/create-renderer.ts",
      viewPath = "/src/game/session.ts";
    const { battle }: { battle: BattleScene } = await import(
      /* @vite-ignore */ scenePath
    );
    const { view }: { view: GameView } = await import(
      /* @vite-ignore */ viewPath
    );
    const drawn = () =>
      new Promise<void>((r) => battle.sys.game.events.once("postrender", r));
    const player = view.state.entities.find(
      (e) => e.kind === "soldier" && e.owner === 0,
    )!;
    const foe = view.state.entities.find(
      (e) => e.kind === "soldier" && e.owner === 1,
    )!;
    foe.x = player.x + 100;
    foe.y = player.y;
    view.selected = [];
    // Snap both lookup positions to the displayed state without advancing combat.
    await drawn();
    const label = (id: number) =>
      battle.children.getByName(
        `health-${id}`,
      ) as Phaser.GameObjects.BitmapText | null;
    const a = label(player.id)!,
      b = label(foe.id)!;
    const full = [a.text, b.text, a.visible, b.visible];
    const bounds = a.getBounds(),
      other = b.getBounds();
    const overlap =
      bounds.x < other.right &&
      bounds.right > other.x &&
      bounds.y < other.bottom &&
      bounds.bottom > other.y;
    player.health = 37;
    foe.health = 1;
    await drawn();
    const hurt = [a.text, b.text];
    player.health = 65;
    view.state.entities = view.state.entities.filter((e) => e.id !== foe.id);
    await drawn();
    return {
      full,
      max: player.maxHealth,
      hurt,
      healed: a.text,
      removed: !label(foe.id),
      overlap,
    };
  });
  expect(result.full).toEqual([
    `${result.max}/${result.max}`,
    `${result.max}/${result.max}`,
    true,
    true,
  ]);
  expect(result.hurt).toEqual([`37/${result.max}`, `1/${result.max}`]);
  expect(result.healed).toBe(`65/${result.max}`);
  expect(result.removed).toBe(true);
  expect(result.overlap).toBe(false);
});
