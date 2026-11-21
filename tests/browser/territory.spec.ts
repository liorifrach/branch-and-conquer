import { expect, test } from "@playwright/test";
import { resolve } from "node:path";
import type Phaser from "phaser";
import type { BattleScene } from "../../apps/web/src/game/BattleScene";
import type * as Session from "../../apps/web/src/game/session";
import { WORLD_TO_SCREEN } from "../../apps/web/src/rendering/metrics";

/**
 * The territory border (#365) is drawn below every unit, from the observed
 * state: a tile on unexplored ground shows no owner until it is explored.
 * Staged on a paused match by writing the territory directly.
 */
test("draws the territory border below units and hides it on unexplored ground", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__!.viewDrawn());
  await page.getByRole("button", { name: /^Pause/ }).click();
  const simulation = `/@fs/${resolve("packages/simulation/src/index.ts").replaceAll("\\", "/")}`;

  const result = await page.evaluate(
    async ({ simulation, scale }) => {
      const renderer = "/src/game/create-renderer.ts",
        session = "/src/game/session.ts";
      const { battle }: { battle: BattleScene } = await import(
        /* @vite-ignore */ renderer
      );
      const { view, observed }: typeof Session = await import(
        /* @vite-ignore */ session
      );
      const { headquarters, isExplored } = (await import(
        /* @vite-ignore */ simulation
      )) as typeof import("../../packages/simulation/src");
      const drawn = () =>
        new Promise<void>((r) => battle.sys.game.events.once("postrender", r));
      const state = view.state;
      const blue = headquarters(state, 0)!;
      battle.cameras.main.centerOn(blue.x * scale, blue.y * scale);
      await drawn();

      const image = battle.children.getByName(
        "territory",
      ) as Phaser.GameObjects.Image | null;
      const lowestEntity = Math.min(
        ...(battle.children.list as Phaser.GameObjects.Components.Depth[])
          .filter((o) => o !== (image as unknown) && o.depth > 2)
          .map((o) => o.depth),
      );

      // An unexplored tile next to the red base, given to red.
      const red = headquarters(state, 1)!;
      const tx = Math.floor(red.x / 1000) - 10,
        ty = Math.floor(red.y / 1000);
      const i = ty * state.map.width + tx;
      const exploredBefore = isExplored(state, 0, tx, ty);
      state.territory!.owner[i] = 1;
      await drawn();
      const hiddenOwner = observed().territory!.owner[i];
      state.explored[0][i] = 1;
      await drawn();
      const shownOwner = observed().territory!.owner[i];
      return {
        hasImage: image !== null,
        imageDepth: image?.depth ?? null,
        lowestEntity,
        exploredBefore,
        hiddenOwner,
        shownOwner,
      };
    },
    { simulation, scale: WORLD_TO_SCREEN },
  );

  expect(result.hasImage).toBe(true);
  expect(result.imageDepth).toBeLessThan(result.lowestEntity);
  expect(result.exploredBefore).toBe(false);
  expect(result.hiddenOwner).toBe(-1);
  expect(result.shownOwner).toBe(1);
  await page.screenshot({
    path: `test-results/territory-${info.project.name}.png`,
  });
});
