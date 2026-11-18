import { expect, test, type Page } from "@playwright/test";
import { tileCenter } from "../../packages/content/src";
import { createGame, spawnEntity } from "../../packages/simulation/src";

async function drawn(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const module = "/src/game/create-renderer.ts";
    const { battle } = await import(/* @vite-ignore */ module);
    await new Promise<void>((resolve) =>
      battle.sys.game.events.once("postrender", resolve),
    );
  });
}

async function changedPixels(page: Page, left: Buffer, right: Buffer) {
  return page.evaluate(
    async ([a, b]) => {
      async function read(png: string) {
        const blob = await (await fetch("data:image/png;base64," + png)).blob();
        const image = await createImageBitmap(blob);
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, image.width, image.height).data;
      }
      const p = await read(a!),
        q = await read(b!);
      let changed = 0;
      for (let i = 0; i < p.length; i += 4)
        if (
          Math.abs(p[i]! - q[i]!) +
            Math.abs(p[i + 1]! - q[i + 1]!) +
            Math.abs(p[i + 2]! - q[i + 2]!) >
          30
        )
          changed++;
      return changed;
    },
    [left.toString("base64"), right.toString("base64")],
  );
}

for (const motion of ["no-preference", "reduce"] as const) {
  test(
    "the first damaged frame visibly marks all three targets with " +
      motion +
      " motion",
    async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: motion });
      await page.goto("/");
      await page.getByRole("button", { name: "Start skirmish" }).click();
      await page.waitForFunction(() => window.__BAC__?.viewDrawn());
      // Freeze the clock for comparison but keep the active battlefield visible.
      await page.addStyleTag({
        content: "#paused-banner { visibility: hidden }",
      });

      const state = createGame();
      state.entities = state.entities.filter((e) => e.kind === "headquarters");
      const targets = (["soldier", "tank", "shielded-sentinel"] as const).map(
        (kind, i) => {
          const shooter = spawnEntity(
            state,
            "soldier",
            0,
            tileCenter(11, 11 + i * 2),
          );
          const target = spawnEntity(
            state,
            kind,
            1,
            tileCenter(13, 11 + i * 2),
          );
          shooter.order = { type: "attack", targetId: target.id };
          target.nextAttack = 1000;
          return target;
        },
      );
      await page.evaluate(async (state) => {
        const session = "/src/game/session.ts",
          renderer = "/src/game/create-renderer.ts";
        const { view } = await import(/* @vite-ignore */ session);
        const { battle } = await import(/* @vite-ignore */ renderer);
        view.state = state;
        view.paused = true;
        view.selected = [];
        battle.cameras.main.setZoom(1.6).centerOn(13.5 * 40, 13.5 * 40);
      }, state);
      await drawn(page);
      await page.evaluate(() => window.__BAC__!.advance(1));
      await drawn(page);
      const snapshot = await page.evaluate(
        () => window.__BAC__!.snapshot().state,
      );
      expect(snapshot.events.filter((e) => e.type === "shot")).toHaveLength(3);
      expect(
        targets.map(
          (t) => snapshot.entities.find((e) => e.id === t.id)?.health,
        ),
      ).toEqual([97, 437, 110]);
      expect(
        snapshot.entities.find((e) => e.id === targets[2]!.id)?.shield,
      ).toBe(87);
      const offset = await page.evaluate(async (id) => {
        const renderer = "/src/game/create-renderer.ts";
        const { battle } = await import(/* @vite-ignore */ renderer);
        const target = window
          .__BAC__!.snapshot()
          .state.entities.find((e) => e.id === id)!;
        const soldier = battle.children.list.find(
          (child: { texture?: { key: string } }) =>
            child.texture?.key === "soldier-3d-1",
        );
        return soldier.x - target.x * 0.04;
      }, targets[0]!.id);
      if (motion === "reduce") expect(offset).toBe(0);
      else expect(offset).toBeGreaterThan(1);
      const clips = await Promise.all(
        targets.map(async (t) => {
          const pos = await page.evaluate(
            (id) => window.__BAC__!.screenPoint(id)!,
            t.id,
          );
          return {
            x: Math.round(pos.x - 47),
            y: Math.round(pos.y - 46),
            width: 94,
            height: 84,
          };
        }),
      );
      const before: Buffer[] = [];
      for (const clip of clips) before.push(await page.screenshot({ clip }));
      await info.attach("first-damage-frame", {
        body: await page.screenshot(),
        contentType: "image/png",
      });
      await page.evaluate(async () => {
        const session = "/src/game/session.ts";
        const { view } = await import(/* @vite-ignore */ session);
        view.state.events = [];
      });
      await drawn(page);
      for (const [i, clip] of clips.entries()) {
        const pixels = await changedPixels(
          page,
          before[i]!,
          await page.screenshot({ clip }),
        );
        expect(pixels, targets[i]!.kind).toBeGreaterThan(10);
      }
    },
  );
}
