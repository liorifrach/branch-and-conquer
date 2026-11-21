import { describe, expect, it } from "vitest";
import { HARVEST_CAPACITY } from "@bac/content";
import type { Entity, GameState, PlayerId } from "@bac/shared";
import { TILE } from "@bac/shared";
import {
  closestDeposit,
  createGame,
  hashState,
  headquarters,
  nearestWalkable,
  observe,
  restore,
  serialize,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import { SkirmishOpponent } from "@bac/computer-ai";

/**
 * Only the two headquarters remain, and both players have explored the whole
 * map unless a test says otherwise, so visibility never hides a pile by
 * accident. `wreck` is open ground six tiles from the owner's headquarters,
 * towards the map's centre.
 */
function field(owner: PlayerId) {
  const state = createGame();
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  state.explored = [
    state.explored[0].map(() => 1),
    state.explored[1].map(() => 1),
  ];
  const hq = headquarters(state, owner)!;
  const toward = Math.sign((state.map.width * TILE) / 2 - hq.x);
  const wreck = nearestWalkable(state, {
    x: hq.x + toward * 6 * TILE,
    y: hq.y,
  })!;
  return { state, hq, wreck };
}

function harvester(
  state: GameState,
  owner: PlayerId,
  at: { x: number; y: number },
  cargo: number,
): Entity {
  const unit = spawnEntity(state, "harvester", owner, { x: at.x, y: at.y });
  unit.cargo = cargo;
  unit.order = { type: "idle" };
  return unit;
}

/** Destroys a unit through the normal end-of-tick rule. */
function destroy(state: GameState, unit: Entity) {
  unit.health = 0;
  step(state);
}

const piles = (state: GameState) => state.map.deposits.filter((d) => d.salvage);

function harvest(state: GameState, unit: Entity, depositId: number) {
  return submitCommand(state, {
    type: "harvest",
    playerId: unit.owner,
    tick: state.tick,
    entityIds: [unit.id],
    depositId,
  });
}

function advance(state: GameState, ticks: number) {
  for (let i = 0; i < ticks; i++) step(state);
}

describe("salvage piles from destroyed Harvesters (#136)", () => {
  for (const owner of [0, 1] as PlayerId[]) {
    const team = owner === 0 ? "blue" : "red";

    it(`a ${team} Harvester leaves exactly its cargo at the wreck, and an empty one leaves nothing`, () => {
      const { state, wreck } = field(owner);
      const deposits = state.map.deposits.length;
      destroy(state, harvester(state, owner, wreck, 0));
      expect(state.map.deposits).toHaveLength(deposits);

      const loaded = harvester(state, owner, wreck, 35);
      const firstFreeId = state.nextId;
      destroy(state, loaded);
      expect(piles(state)).toEqual([
        {
          id: firstFreeId,
          x: Math.round(wreck.x),
          y: Math.round(wreck.y),
          amount: 35,
          salvage: true,
        },
      ]);
      // The pile's id is never reused by a later entity.
      expect(spawnEntity(state, "soldier", owner, wreck).id).toBe(
        firstFreeId + 1,
      );
    });

    it(`a ${team} collector at 90/100 takes 10 of 35 and is paid only on delivery`, () => {
      const { state, wreck } = field(owner);
      destroy(state, harvester(state, owner, wreck, 35));
      const pile = piles(state)[0]!;
      const collector = harvester(state, owner, wreck, 90);
      const credits = state.players[owner].credits;
      expect(harvest(state, collector, pile.id).ok).toBe(true);

      for (let i = 0; i < 600 && collector.cargo < HARVEST_CAPACITY; i++) {
        step(state);
        expect(state.players[owner].credits).toBe(credits);
      }
      expect(collector.cargo).toBe(100);
      expect(pile.amount).toBe(25);

      for (let i = 0; i < 600 && collector.cargo > 0; i++) step(state);
      expect(state.players[owner].credits).toBe(credits + 100);
      expect(piles(state)[0]!.amount).toBe(25);
    });

    it(`a full ${team} collector takes nothing from a pile`, () => {
      const { state, wreck } = field(owner);
      destroy(state, harvester(state, owner, wreck, 35));
      const pile = piles(state)[0]!;
      const full = harvester(state, owner, wreck, HARVEST_CAPACITY);
      expect(harvest(state, full, pile.id).ok).toBe(true);
      advance(state, 60);
      expect(pile.amount).toBe(35);
    });

    it(`an emptied ${team} pile disappears and its collector goes back to a crystal field`, () => {
      const { state, wreck } = field(owner);
      destroy(state, harvester(state, owner, wreck, 20));
      const pile = piles(state)[0]!;
      const collector = harvester(state, owner, wreck, 0);
      expect(harvest(state, collector, pile.id).ok).toBe(true);
      for (let i = 0; i < 300 && piles(state).length; i++) step(state);
      expect(piles(state)).toEqual([]);
      expect(collector.cargo).toBe(20);
      step(state);
      expect(collector.order).toMatchObject({ type: "harvest" });
      if (collector.order.type === "harvest")
        expect(collector.order.depositId).not.toBe(pile.id);
    });

    it(`a ${team} collector destroyed with salvage drops only what it carries`, () => {
      const { state, wreck } = field(owner);
      destroy(state, harvester(state, owner, wreck, 35));
      const first = piles(state)[0]!;
      const collector = harvester(state, owner, wreck, 0);
      expect(harvest(state, collector, first.id).ok).toBe(true);
      for (let i = 0; i < 300 && collector.cargo < 20; i++) step(state);
      expect(collector.cargo).toBe(20);
      destroy(state, collector);
      expect(piles(state).map((p) => p.amount)).toEqual([15, 20]);
    });
  }

  it("a destroyed Heavy Harvester leaves its larger load, which an ordinary Harvester can collect in part", () => {
    const { state, wreck } = field(0);
    const heavy = spawnEntity(state, "heavy-harvester", 0, wreck);
    heavy.cargo = 120;
    heavy.order = { type: "idle" };
    destroy(state, heavy);
    const pile = piles(state)[0]!;
    expect(pile.amount).toBe(120);

    const collector = harvester(state, 0, wreck, 0);
    expect(harvest(state, collector, pile.id).ok).toBe(true);
    for (let i = 0; i < 600 && collector.cargo < HARVEST_CAPACITY; i++)
      step(state);
    expect(collector.cargo).toBe(HARVEST_CAPACITY);
    expect(pile.amount).toBe(20);
  });

  it("two collectors on the same tick split at most the stock, the same way every time", () => {
    const run = () => {
      const { state, wreck } = field(0);
      destroy(state, harvester(state, 0, wreck, 15));
      const pile = piles(state)[0]!;
      const blue = harvester(state, 0, wreck, 0);
      const red = harvester(state, 1, wreck, 0);
      expect(harvest(state, blue, pile.id).ok).toBe(true);
      expect(harvest(state, red, pile.id).ok).toBe(true);
      for (let i = 0; i < 100 && piles(state).length; i++) step(state);
      return { state, taken: [blue.cargo, red.cargo] };
    };
    const first = run(),
      second = run();
    expect(first.taken[0]! + first.taken[1]!).toBe(15);
    expect(piles(first.state)).toEqual([]);
    expect(second.taken).toEqual(first.taken);
    expect(hashState(second.state)).toBe(hashState(first.state));
  });

  it("is never chosen automatically, by a Harvester or by the computer opponent", () => {
    const { state, wreck } = field(1);
    destroy(state, harvester(state, 1, wreck, 50));
    const pile = piles(state)[0]!;
    // Standing on the pile, the nearest deposit is still a crystal field.
    expect(closestDeposit(state, wreck)!.salvage).toBeUndefined();

    // A Harvester whose field has run out looks for another field, not the pile.
    const worker = harvester(state, 1, wreck, 0);
    worker.order = { type: "harvest", depositId: null };
    step(state);
    expect(worker.order).toMatchObject({ type: "harvest" });
    if (worker.order.type === "harvest")
      expect(worker.order.depositId).not.toBe(pile.id);

    // The opponent sends an idle Harvester to a field, not to the pile. It
    // decides every 20 ticks.
    worker.order = { type: "idle" };
    while (state.tick % 20 !== 0) step(state);
    const orders = new SkirmishOpponent()
      .commands(state, 1)
      .filter((c) => c.type === "harvest");
    expect(orders.length).toBeGreaterThan(0);
    for (const c of orders)
      if (c.type === "harvest") expect(c.depositId).not.toBe(pile.id);
  });

  it("stays hidden from a player who has not explored it, and cannot be ordered there", () => {
    const { state, wreck } = field(0);
    state.explored[1] = state.explored[1].map(() => 0);
    destroy(state, harvester(state, 0, wreck, 40));
    const pile = piles(state)[0]!;
    expect(observe(state, 0).map.deposits).toContainEqual(pile);
    expect(observe(state, 1).map.deposits.some((d) => d.id === pile.id)).toBe(
      false,
    );

    const redHq = headquarters(state, 1)!;
    const red = harvester(state, 1, redHq, 0);
    red.x = redHq.x;
    red.y = redHq.y + 3 * TILE;
    expect(harvest(state, red, pile.id).ok).toBe(false);

    const { x, y } = {
      x: Math.floor(pile.x / TILE),
      y: Math.floor(pile.y / TILE),
    };
    state.explored[1][y * state.map.width + x] = 1;
    expect(observe(state, 1).map.deposits).toContainEqual(pile);
    expect(harvest(state, red, pile.id).ok).toBe(true);
  });

  it("continues identically after a snapshot taken mid-collection", () => {
    const { state, wreck } = field(0);
    destroy(state, harvester(state, 0, wreck, 60));
    const pile = piles(state)[0]!;
    const collector = harvester(state, 0, wreck, 0);
    expect(harvest(state, collector, pile.id).ok).toBe(true);
    advance(state, 20);
    expect(pile.amount).toBeGreaterThan(0);
    expect(pile.amount).toBeLessThan(60);

    const restored = restore(serialize(state));
    expect(piles(restored)).toEqual(piles(state));
    advance(state, 400);
    advance(restored, 400);
    expect(hashState(restored)).toBe(hashState(state));
  });
});
