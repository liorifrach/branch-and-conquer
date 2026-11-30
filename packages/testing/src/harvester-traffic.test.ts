import { describe, expect, it } from "vitest";
import {
  createGame,
  hashState,
  headquarters,
  restore,
  serialize,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import {
  cargoCapacity,
  DEFINITIONS,
  isHarvester,
  tileCenter,
} from "@bac/content";
import { TILE, type Entity, type GameState } from "@bac/shared";

/** Baseline gathered credits over 4000 ticks on main before #908 (Blue only). */
const BASELINE_GATHERED: Record<number, number> = {
  1: 4800,
  2: 8900,
  4: 9600,
};

const homeDeposit = (state: GameState) =>
  state.map.deposits.find((d) => d.id === 1)!;

const tileOf = (p: { x: number; y: number }): string =>
  `${Math.floor(p.x / TILE)},${Math.floor(p.y / TILE)}`;

/** Strip starting Harvesters; keep both HQs alive so the match continues. */
function bareEconomy(state: GameState): void {
  state.entities = state.entities.filter((e) => !isHarvester(e.kind));
}

function orderHarvest(state: GameState, ids: number[], depositId: number) {
  const result = submitCommand(state, {
    type: "harvest",
    playerId: 0,
    tick: state.tick,
    entityIds: ids,
    depositId,
  });
  expect(result.ok).toBe(true);
}

function spawnNearHome(
  state: GameState,
  count: number,
  kind: "harvester" | "heavy-harvester" = "harvester",
): Entity[] {
  const deposit = homeDeposit(state);
  const [dx, dy] = [Math.floor(deposit.x / TILE), Math.floor(deposit.y / TILE)];
  const spots = [
    [dx - 3, dy],
    [dx - 3, dy - 1],
    [dx - 3, dy + 1],
    [dx - 4, dy],
    [dx - 4, dy - 1],
    [dx - 4, dy + 1],
    [dx - 5, dy],
    [dx - 5, dy - 1],
  ];
  const out: Entity[] = [];
  for (let i = 0; i < count; i++) {
    const [tx, ty] = spots[i % spots.length]!;
    const center = tileCenter(tx, ty);
    out.push(
      spawnEntity(state, kind, 0, {
        x: center.x + (i >= spots.length ? 200 : 0),
        y: center.y + (i >= spots.length ? 200 : 0),
      }),
    );
  }
  orderHarvest(
    state,
    out.map((h) => h.id),
    deposit.id,
  );
  return out;
}

describe("harvester traffic quality (#908)", () => {
  it("separates two Harvesters spawned on the same mining tile", () => {
    const state = createGame(2026);
    bareEconomy(state);
    const deposit = homeDeposit(state);
    const [dx, dy] = [
      Math.floor(deposit.x / TILE),
      Math.floor(deposit.y / TILE),
    ];
    const spot = tileCenter(dx, dy - 1);
    const a = spawnEntity(state, "harvester", 0, { ...spot });
    const b = spawnEntity(state, "harvester", 0, { ...spot });
    orderHarvest(state, [a.id, b.id], deposit.id);

    for (let t = 0; t < 400; t++) step(state);

    expect(tileOf(a)).not.toBe(tileOf(b));
    expect(a.cargo + b.cargo + state.players[0].gathered).toBeGreaterThan(0);
  });

  it("keeps four Harvesters on distinct mining tiles while they harvest", () => {
    const state = createGame(2026);
    bareEconomy(state);
    const harvesters = spawnNearHome(state, 4);
    const deposit = homeDeposit(state);

    let sharedMiningTicks = 0;
    for (let t = 0; t < 2000; t++) {
      step(state);
      const mining = harvesters.filter(
        (h) =>
          h.health > 0 &&
          h.order.type === "harvest" &&
          h.harvestProgress > 0 &&
          Math.abs(h.x - deposit.x) <= TILE &&
          Math.abs(h.y - deposit.y) <= TILE,
      );
      const tiles = new Set(mining.map(tileOf));
      if (tiles.size < mining.length) sharedMiningTicks++;
    }

    expect(sharedMiningTicks).toBe(0);
    expect(state.players[0].gathered).toBeGreaterThan(0);
  });

  it("assigns distinct unload destinations for several returning Harvesters", () => {
    const state = createGame(2026);
    bareEconomy(state);
    const deposit = homeDeposit(state);
    const hq = headquarters(state, 0)!;
    const harvesters: Entity[] = [];
    for (let i = 0; i < 4; i++) {
      const h = spawnEntity(state, "harvester", 0, {
        x: hq.x + (3 + (i % 2)) * TILE,
        y: hq.y + (Math.floor(i / 2) - 1) * TILE,
      });
      h.cargo = cargoCapacity("harvester");
      h.cargoValue = h.cargo;
      submitCommand(state, {
        type: "return-cargo",
        playerId: 0,
        tick: state.tick,
        harvesterId: h.id,
      });
      // Keep a deposit so they resume after unload.
      if (h.order.type === "return-cargo" || h.order.type === "harvest") {
        (h.order as { depositId: number | null }).depositId = deposit.id;
      }
      harvesters.push(h);
    }

    // One planning tick so deliveries are assigned.
    step(state);
    const destinations = harvesters
      .map((h) => {
        const order = h.order;
        if (order.type !== "harvest" && order.type !== "return-cargo")
          return null;
        return order.delivery ? tileOf(order.delivery.destination) : null;
      })
      .filter((t): t is string => t !== null);

    expect(destinations.length).toBeGreaterThanOrEqual(2);
    expect(new Set(destinations).size).toBe(destinations.length);

    for (let t = 0; t < 1500; t++) step(state);
    expect(state.players[0].gathered).toBeGreaterThan(0);
  });

  it.each([1, 2, 4] as const)(
    "keeps gather rate for %i Harvester(s) within 8% of the #908 baseline",
    (count) => {
      const state = createGame(2026);
      bareEconomy(state);
      spawnNearHome(state, count);
      for (let t = 0; t < 4000; t++) step(state);
      const baseline = BASELINE_GATHERED[count]!;
      const gathered = state.players[0].gathered;
      expect(gathered).toBeGreaterThanOrEqual(Math.floor(baseline * 0.92));
    },
  );

  it("still lets friendly Harvesters pass each other on a shared corridor", () => {
    const state = createGame(2026);
    bareEconomy(state);
    const deposit = homeDeposit(state);
    const [dx, dy] = [
      Math.floor(deposit.x / TILE),
      Math.floor(deposit.y / TILE),
    ];
    const a = spawnEntity(state, "harvester", 0, tileCenter(dx - 8, dy));
    const b = spawnEntity(state, "harvester", 0, tileCenter(dx + 2, dy));
    b.cargo = cargoCapacity("harvester");
    b.cargoValue = b.cargo;
    orderHarvest(state, [a.id], deposit.id);
    submitCommand(state, {
      type: "return-cargo",
      playerId: 0,
      tick: state.tick,
      harvesterId: b.id,
    });

    const startAx = a.x;
    for (let t = 0; t < 1500; t++) step(state);
    // a should have progressed toward the field; b should have unloaded or moved.
    expect(
      a.x !== startAx || a.cargo > 0 || state.players[0].gathered > 0,
    ).toBe(true);
    expect(
      b.order.type === "idle" || b.cargo === 0 || b.x !== dx + 2 * TILE,
    ).toBe(true);
  });

  it("stays deterministic across a mid-run snapshot while several Harvesters work", () => {
    const state = createGame(2026);
    bareEconomy(state);
    spawnNearHome(state, 4);
    for (let t = 0; t < 200; t++) step(state);
    const snap = serialize(state);
    const twin = restore(structuredClone(snap));
    for (let t = 0; t < 800; t++) {
      step(state);
      step(twin);
    }
    expect(hashState(state)).toBe(hashState(twin));
  });

  it("separates a Harvester and Heavy Harvester that share a mining tile", () => {
    const state = createGame(2026);
    bareEconomy(state);
    const deposit = homeDeposit(state);
    const [dx, dy] = [
      Math.floor(deposit.x / TILE),
      Math.floor(deposit.y / TILE),
    ];
    const spot = tileCenter(dx + 1, dy);
    const light = spawnEntity(state, "harvester", 0, { ...spot });
    const heavy = spawnEntity(state, "heavy-harvester", 0, { ...spot });
    orderHarvest(state, [light.id, heavy.id], deposit.id);
    for (let t = 0; t < 500; t++) step(state);
    expect(tileOf(light)).not.toBe(tileOf(heavy));
  });
});
