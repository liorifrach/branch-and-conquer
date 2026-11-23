import { expect, test } from "@playwright/test";
import type Phaser from "phaser";
import type { BattleScene } from "../../apps/web/src/game/BattleScene";
import { restartFromPause } from "./match-controls";

test("unified PBR battlefield ground, fractured granite rocks, and 3D pines load by default and survive restart", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Start skirmish" }).click();

  // No Classic/Realistic style toggle in the top bar.
  await expect(page.locator("#terrain-style")).toHaveCount(0);

  const inspect = () =>
    page.evaluate(async () => {
      const scenePath = "/src/game/create-renderer.ts";
      const { battle }: { battle: BattleScene } = await import(
        /* @vite-ignore */ scenePath
      );
      const images = battle.children.list.filter(
        (child): child is Phaser.GameObjects.Image => child.type === "Image",
      );
      const ground = images.find(
        (image) => image.texture.key === "battlefield",
      )!;
      const rocks = images.filter(
        (image) => image.texture.key === "granite-rocks",
      );
      const pines = images.filter(
        (image) => image.texture.key === "verdant-pines",
      );
      const { map } = window.__BAC__!.snapshot().state;
      const rockTiles = map.terrain.filter((tile) => tile === 1).length;
      const logical = [map.width * 40, map.height * 40];
      const renderer = battle.game.renderer;
      const density =
        "getMaxTextureSize" in renderer &&
        renderer.getMaxTextureSize() >= 2 * Math.max(...logical)
          ? 2
          : 1;
      return {
        logical,
        density,
        ground: [
          ground.width,
          ground.height,
          ground.displayWidth,
          ground.displayHeight,
        ],
        rockCount: rocks.length,
        rockTiles,
        pineCount: pines.length,
        pbrGrassLush: battle.textures.exists("pbr-grass-lush"),
        pbrGrassSparse: battle.textures.exists("pbr-grass-sparse"),
        pbrDirtMud: battle.textures.exists("pbr-dirt-mud"),
        pbrGraniteRock: battle.textures.exists("pbr-granite-rock"),
        pbrConcreteWorn: battle.textures.exists("pbr-concrete-worn"),
        crystals: images.filter((image) => image.texture.key === "terrain-3d")
          .length,
      };
    });

  const checkArt = async () => {
    const art = await inspect();
    test.info().annotations.push({
      type: "ground texture",
      description: art.ground.join(" × ") + " (density " + art.density + ")",
    });
    expect(art.logical).toEqual([72 * 40, 48 * 40]);
    expect(art.ground).toEqual([
      ...art.logical.map((n) => n * art.density),
      ...art.logical,
    ]);
    expect(art.rockCount).toBeGreaterThanOrEqual(art.rockTiles);
    expect(art.pineCount).toBeGreaterThan(0);
    expect(art.pbrGrassLush).toBe(true);
    expect(art.pbrGrassSparse).toBe(true);
    expect(art.pbrDirtMud).toBe(true);
    expect(art.pbrGraniteRock).toBe(true);
    expect(art.pbrConcreteWorn).toBe(true);
    expect(art.crystals).toBeGreaterThan(0);
  };

  await checkArt();
  await page.getByRole("button", { name: /^Pause/ }).click();
  await restartFromPause(page);
  await checkArt();
  expect(errors).toEqual([]);
});
