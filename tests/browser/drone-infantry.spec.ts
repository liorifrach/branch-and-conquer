import { expect, test } from "@playwright/test";
import { resolve } from "node:path";
import type * as Session from "../../apps/web/src/game/session";
import type { spawnEntity as spawn } from "../../packages/simulation/src/entities";

test("native drone orders hit nearby infantry and preserve the single-target tank strike", async ({
  page,
}) => {
  test.setTimeout(75_000);
  await page.goto("/");
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.getByRole("button", { name: /^Pause/ }).click();
  // Stage a small squad on camera. Delay ordinary rifle shots and Medic healing
  // so every health or shield change below belongs to this one drone.
  const simulation = `/@fs/${resolve("packages/simulation/src/index.ts").replaceAll("\\", "/")}`;
  const ids = await page.evaluate(async (path) => {
    const session = "/src/game/session.ts";
    const { view }: typeof Session = await import(/* @vite-ignore */ session);
    const { spawnEntity }: { spawnEntity: typeof spawn } = await import(
      /* @vite-ignore */ path
    );
    const add = (
      kind: Parameters<typeof spawn>[1],
      owner: 0 | 1,
      x: number,
      y: number,
    ) => spawnEntity(view.state, kind, owner, { x, y }).id;
    const units = {
      drone: add("anti-tank-drone", 0, 7500, 9500),
      secondDrone: add("anti-tank-drone", 0, 8500, 8500),
      target: add("soldier", 1, 10500, 9500),
      sameTile: add("soldier", 1, 10850, 9700),
      nextTile: add("shielded-sentinel", 1, 10080, 10080),
      diagonal: add("medic", 1, 11060, 10060),
      fourth: add("soldier", 1, 11550, 10470),
      outside: add("soldier", 1, 12500, 9500),
      friendly: add("soldier", 0, 10150, 9300),
      tank: add("tank", 1, 11200, 9100),
    };
    for (const e of view.state.entities) {
      e.nextAttack = view.state.tick + 5000;
      e.nextHealTick = view.state.tick + 5000;
    }
    return units;
  }, simulation);
  await page.getByRole("button", { name: /^Resume/ }).click();
  await expect(page.locator("#paused-banner")).toBeHidden();
  await page.waitForFunction(() => window.__BAC__!.viewDrawn());
  const point = (id: number) =>
    page.evaluate((id) => window.__BAC__!.screenPoint(id)!, id);
  const strike = async (droneId: number, targetId: number) => {
    const from = await point(droneId),
      to = await point(targetId);
    await page.mouse.click(from.x, from.y);
    await expect
      .poll(() => page.evaluate(() => window.__BAC__!.snapshot().selected))
      .toEqual([droneId]);
    await page.mouse.click(to.x, to.y, { button: "right" });
    // Use normal simulation steps after the native input. A heavily loaded
    // software renderer can take several wall-clock seconds to draw a short flight.
    await expect
      .poll(() =>
        page.evaluate((id) => {
          window.__BAC__!.advance(40);
          return window
            .__BAC__!.snapshot()
            .state.entities.some((e) => e.id === id);
        }, droneId),
      )
      .toBe(false);
  };
  await strike(ids.drone, ids.target);
  const units = await page.evaluate(
    () => window.__BAC__!.snapshot().state.entities,
  );
  const unit = (id: number) => units.find((e) => e.id === id)!;
  const primary = unit(ids.target);
  expect(primary.health).toBe(
    primary.maxHealth - Math.ceil(primary.maxHealth * 0.75),
  );
  for (const id of [ids.sameTile, ids.diagonal]) {
    const e = unit(id);
    expect(e.health).toBe(e.maxHealth - Math.ceil(e.maxHealth * 0.5));
  }
  const shielded = unit(ids.nextTile);
  expect(shielded.health).toBe(shielded.maxHealth);
  expect(shielded.shield).toBe(
    shielded.maxShield - Math.ceil(shielded.maxHealth * 0.5),
  );
  for (const id of [ids.fourth, ids.outside, ids.friendly, ids.tank]) {
    const e = unit(id);
    expect(e.health).toBe(e.maxHealth);
  }

  // A second, native order on the Tank must leave the already-wounded
  // infantry alone, even with foot soldiers immediately beside the Tank.
  await strike(ids.secondDrone, ids.tank);
  const afterTank = await page.evaluate(
    () => window.__BAC__!.snapshot().state.entities,
  );
  const damagedTank = afterTank.find((e) => e.id === ids.tank)!;
  expect(damagedTank.health).toBe(
    damagedTank.maxHealth - Math.ceil(damagedTank.maxHealth * 0.5),
  );
  for (const id of [ids.target, ids.sameTile, ids.nextTile, ids.diagonal]) {
    const e = afterTank.find((e) => e.id === id)!;
    expect([e.health, e.shield]).toEqual([unit(id).health, unit(id).shield]);
  }
});
