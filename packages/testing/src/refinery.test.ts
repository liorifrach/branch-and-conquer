import { describe, expect, it } from "vitest";
import {
  DEFINITIONS,
  HARVEST_CAPACITY,
  REPAIR_TICKS,
  tileCenter,
} from "@bac/content";
import {
  createGame,
  hashState,
  headquarters,
  restore,
  serialize,
  siteCheck,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import type { PlayerId, Point } from "@bac/shared";
import { applyDamage } from "../../simulation/src/entities";

function setup(owner: PlayerId = 0) {
  const state = createGame();
  state.entities = state.entities.filter(
    (entity) => entity.kind === "headquarters",
  );
  const hq = headquarters(state, owner)!;
  const deposit = state.map.deposits[owner === 0 ? 2 : 3]!;
  const harvester = spawnEntity(
    state,
    "harvester",
    owner,
    deliveredAt(deposit),
  );
  harvester.order = { type: "harvest", depositId: deposit.id };
  return { state, hq, deposit, harvester };
}

function runToDelivery(
  state: ReturnType<typeof createGame>,
  harvesterId: number,
) {
  for (let i = 0; i < 1200; i++) {
    step(state);
    const delivered = state.events.find(
      (event) => event.type === "delivered" && event.entityId === harvesterId,
    );
    if (delivered) return { to: delivered.to, tick: state.tick };
  }
  throw new Error("Harvester never delivered");
}

function deliveredAt(point: Point) {
  return { x: point.x, y: point.y };
}

describe("Refinery expansion", () => {
  it.each([
    { owner: 0, x: 31, y: 24 },
    { owner: 1, x: 40, y: 23 },
  ] as const)(
    "builds by mid-map crystals and shortens the delivery trip for player $owner",
    ({ owner, x, y }) => {
      const { state, hq, harvester } = setup(owner);
      const credits = state.players[owner].credits;
      const command = {
        type: "build",
        buildingKind: "refinery",
        playerId: owner,
        tick: state.tick,
        tileX: x,
        tileY: y,
      } as const;
      expect(siteCheck(state, owner, "turret", x, y).ok).toBe(false);
      expect(submitCommand(state, command)).toEqual({ ok: true });
      step(state);
      const refinery = state.entities.find(
        (entity) => entity.kind === "refinery",
      )!;
      expect(refinery.construction).toBeGreaterThan(0);
      expect(state.players[owner].credits).toBe(
        credits - DEFINITIONS.refinery.cost,
      );
      const harvestOrder = harvester.order;
      harvester.order = { type: "idle" };
      for (let i = 0; i < DEFINITIONS.refinery.buildTicks; i++) step(state);
      expect(refinery.construction).toBe(0);
      harvester.order = harvestOrder;
      harvester.cargo = HARVEST_CAPACITY;
      const baseline = restore(serialize(state));
      baseline.entities = baseline.entities.filter(
        (entity) => entity.id !== refinery.id,
      );
      const delivery = runToDelivery(state, harvester.id);
      const toHQ = runToDelivery(baseline, harvester.id);
      expect(delivery.to).toEqual(deliveredAt(refinery));
      expect(toHQ.to).toEqual(deliveredAt(hq));
      expect(delivery.tick).toBeLessThan(toHQ.tick);
    },
  );

  it("uses only living friendly depots with completed construction and reachable approaches", () => {
    const { state, hq, harvester } = setup();
    spawnEntity(state, "refinery", 0, tileCenter(35, 24));
    spawnEntity(state, "refinery", 1, tileCenter(32, 23));
    const unfinished = spawnEntity(state, "refinery", 0, tileCenter(31, 24));
    unfinished.construction = 1000;
    for (let y = 22; y <= 26; y++)
      for (let x = 33; x <= 37; x++)
        if (x === 33 || x === 37 || y === 22 || y === 26)
          state.map.terrain[y * state.map.width + x] = 1;
    harvester.cargo = HARVEST_CAPACITY;
    expect(runToDelivery(state, harvester.id).to).toEqual(deliveredAt(hq));
  });

  it("reroutes after destruction with exact cargo accounting and snapshot continuation", () => {
    const { state, hq, harvester } = setup();
    const refinery = spawnEntity(state, "refinery", 0, tileCenter(35, 24));
    const credits = state.players[0].credits;
    harvester.cargo = HARVEST_CAPACITY;
    step(state);
    expect(harvester.order).toMatchObject({
      delivery: { buildingId: refinery.id },
    });
    applyDamage(refinery, refinery.health);
    step(state);
    expect(harvester.order).toMatchObject({ delivery: { buildingId: hq.id } });
    expect(harvester.cargo).toBe(HARVEST_CAPACITY);
    const resumed = restore(serialize(state));
    const delivery = runToDelivery(state, harvester.id);
    expect(delivery.to).toEqual(deliveredAt(hq));
    expect(runToDelivery(resumed, harvester.id)).toEqual(delivery);
    expect(hashState(resumed)).toBe(hashState(state));
    expect(state.players[0].gathered).toBe(HARVEST_CAPACITY);
    expect(state.players[0].credits).toBe(credits + HARVEST_CAPACITY);
    for (let i = 0; i < 20; i++) step(state);
    expect(state.players[0].credits).toBe(credits + HARVEST_CAPACITY);
  });

  it("keeps an existing outpost active after depletion and supports repair and sale at the outpost", () => {
    const { state, hq, deposit, harvester } = setup();
    expect(siteCheck(state, 0, "refinery", 32, 24)).toEqual({
      ok: false,
      reason: "Crystals are in the way.",
    });
    expect(siteCheck(state, 0, "refinery", 32, 27)).toEqual({ ok: true });
    expect(siteCheck(state, 0, "refinery", 32, 28).ok).toBe(false);
    deposit.amount = 0;
    expect(siteCheck(state, 0, "refinery", 32, 27).ok).toBe(false);
    const refinery = spawnEntity(state, "refinery", 0, tileCenter(32, 27));
    applyDamage(refinery, 80);
    expect(
      submitCommand(state, {
        type: "repair",
        playerId: 0,
        buildingId: refinery.id,
        tick: state.tick,
      }),
    ).toEqual({ ok: true });

    // The last partial load can unload while repairs are underway.
    for (const field of state.map.deposits) field.amount = 0;
    harvester.cargo = 40;
    expect(runToDelivery(state, harvester.id).to).toEqual(
      deliveredAt(refinery),
    );
    for (let i = 0; i < REPAIR_TICKS; i++) step(state);
    expect(refinery.health).toBe(DEFINITIONS.refinery.health);

    harvester.x = deposit.x;
    harvester.y = deposit.y;
    harvester.cargo = 40;
    step(state);
    expect(harvester.order).toMatchObject({
      delivery: { buildingId: refinery.id },
    });
    expect(
      submitCommand(state, {
        type: "sell",
        playerId: 0,
        entityIds: [refinery.id],
        tick: state.tick,
      }),
    ).toEqual({ ok: true });
    const credits = state.players[0].credits;
    step(state);
    expect(state.entities.includes(refinery)).toBe(false);
    expect(state.players[0].credits).toBe(
      credits + DEFINITIONS.refinery.cost / 2,
    );
    expect(harvester.cargo).toBe(40);
    expect(runToDelivery(state, harvester.id).to).toEqual(deliveredAt(hq));
  });
});
