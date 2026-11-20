import { describe, expect, it } from "vitest";
import {
  createGame,
  findPath,
  findRoute,
  hashState,
  headquarters,
  restore,
  serialize,
  spawnEntity,
  step,
  submitCommand,
  walkable,
} from "@bac/simulation";
import { DEFINITIONS, HARVEST_TICKS, tileCenter } from "@bac/content";
import {
  TILE,
  type Entity,
  type GameState,
  type PlayerId,
  type Point,
} from "@bac/shared";
import { advance } from "./index";

const tile = (p: Point): [number, number] => [
  Math.floor(p.x / TILE),
  Math.floor(p.y / TILE),
];

/** Deposit 1: Blue's home field, at tile (10, 34). */
function homeField(state: GameState) {
  return state.map.deposits.find((d) => d.id === 1)!;
}

/** A game with only the headquarters (and so no starting Harvesters). */
function emptyGame(): GameState {
  const state = createGame();
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  return state;
}

function harvest(state: GameState, unit: Entity, depositId: number) {
  submitCommand(state, {
    type: "harvest",
    playerId: unit.owner as PlayerId,
    tick: state.tick,
    entityIds: [unit.id],
    depositId,
  });
}

/** Distance from a point to the nearest edge of a tile (0 inside it). */
function gapToTile(p: Point, [x, y]: [number, number]): number {
  const nx = Math.max(x * TILE, Math.min(p.x, (x + 1) * TILE));
  const ny = Math.max(y * TILE, Math.min(p.y, (y + 1) * TILE));
  return Math.hypot(p.x - nx, p.y - ny);
}

describe("solid crystal deposits (#288)", () => {
  it("blocks a deposit's tile while it has crystals, and frees it once exhausted", () => {
    const state = emptyGame();
    const deposit = homeField(state);
    const [x, y] = tile(deposit);
    expect(walkable(state, x, y)).toBe(false);
    // Its neighbours stay open (the map keeps an apron around each deposit).
    for (const [dx, dy] of [
      [-1, -1],
      [0, -1],
      [1, -1],
      [-1, 0],
      [1, 0],
      [-1, 1],
      [0, 1],
      [1, 1],
    ])
      expect(walkable(state, x + dx!, y + dy!)).toBe(true);
    deposit.amount = 0;
    expect(walkable(state, x, y)).toBe(true);
  });

  it("routes units around a deposit, keeping their distance, for both owners", () => {
    for (const owner of [0, 1] as const)
      for (const kind of [
        "soldier",
        "tank",
        "artillery",
        "harvester",
      ] as const) {
        const state = emptyGame();
        const deposit = homeField(state);
        const [x, y] = tile(deposit);
        const from = tileCenter(x - 3, y),
          to = tileCenter(x + 3, y);
        // Straight through the deposit is the shortest way; neither the tile
        // path nor the walked route may use it.
        for (const p of findPath(state, from, to))
          expect(tile(p)).not.toEqual([x, y]);
        const unit = spawnEntity(state, kind, owner, from);
        unit.order = { type: "move", destination: to };
        let closest = Infinity;
        for (let t = 0; t < 600 && unit.order.type === "move"; t++) {
          step(state);
          closest = Math.min(closest, gapToTile(unit, [x, y]));
        }
        expect(tile(unit), `${kind} ${owner}`).toEqual([x + 3, y]);
        expect(closest, `${kind} ${owner}`).toBeGreaterThanOrEqual(
          DEFINITIONS[kind].radius,
        );
      }
  });

  it("ends a move order onto crystals on an open tile beside them", () => {
    const state = emptyGame();
    const deposit = homeField(state);
    const unit = spawnEntity(state, "soldier", 0, tileCenter(16, 30));
    submitCommand(state, {
      type: "move",
      playerId: 0,
      tick: 0,
      entityIds: [unit.id],
      destination: { x: deposit.x, y: deposit.y },
    });
    step(state);
    expect(unit.order.type).toBe("move");
    for (let t = 0; t < 600 && unit.order.type !== "idle"; t++) step(state);
    const [ux, uy] = tile(unit);
    const [dx, dy] = tile(deposit);
    expect(unit.order.type).toBe("idle");
    expect([ux, uy]).not.toEqual([dx, dy]);
    expect(Math.max(Math.abs(ux - dx), Math.abs(uy - dy))).toBe(1);
  });

  it("lets a Harvester mine from every side, diagonals included", () => {
    for (const [dx, dy] of [
      [0, -1],
      [1, -1],
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
    ] as const) {
      const state = emptyGame();
      const deposit = homeField(state);
      const [x, y] = tile(deposit);
      const harvester = spawnEntity(
        state,
        "harvester",
        0,
        tileCenter(x + dx, y + dy),
      );
      harvest(state, harvester, deposit.id);
      const before = { x: harvester.x, y: harvester.y };
      for (let t = 0; t <= HARVEST_TICKS; t++) step(state);
      expect(harvester.cargo, `${dx},${dy}`).toBeGreaterThan(0);
      // It mined where it stood, without walking round to another side.
      expect(harvester.x).toBe(before.x);
      expect(harvester.y).toBe(before.y);
    }
  });

  it("keeps several Harvesters of both sides mining one field and unloading", () => {
    const state = emptyGame();
    const deposit = state.map.deposits.find((d) => d.id === 3)!; // mid island
    const [x, y] = tile(deposit);
    const harvesters = [0, 1].flatMap((owner) =>
      [0, 1, 2].map((i) =>
        spawnEntity(
          state,
          "harvester",
          owner as PlayerId,
          tileCenter(x - 4 + 8 * owner, y - 1 + i),
        ),
      ),
    );
    for (const h of harvesters) harvest(state, h, deposit.id);
    const mined = new Set<number>();
    for (let t = 0; t < 3000; t++) {
      step(state);
      for (const h of harvesters) {
        if (h.cargo > 0) mined.add(h.id);
        expect(tile(h)).not.toEqual([x, y]);
      }
    }
    expect(mined.size).toBe(harvesters.length);
    expect(state.players[0].gathered).toBeGreaterThan(0);
    expect(state.players[1].gathered).toBeGreaterThan(0);
  });

  it("finds the one open way in to a walled-off deposit", () => {
    const state = emptyGame();
    const deposit = homeField(state);
    const [x, y] = tile(deposit);
    // Rock on every side but the north-east corner tile.
    const { width } = state.map;
    for (const [dx, dy] of [
      [0, -1],
      [-1, -1],
      [-1, 0],
      [1, 0],
      [-1, 1],
      [0, 1],
      [1, 1],
    ])
      state.map.terrain[(y + dy!) * width + (x + dx!)] = 1;
    // Start south-west of it, on open ground, so it must walk round the rock.
    expect(walkable(state, x - 3, y + 1)).toBe(true);
    const harvester = spawnEntity(
      state,
      "harvester",
      0,
      tileCenter(x - 3, y + 1),
    );
    harvest(state, harvester, deposit.id);
    let mined = false;
    for (let t = 0; t < 2000 && !mined; t++) {
      step(state);
      mined = harvester.cargo > 0;
    }
    expect(mined).toBe(true);
    expect(tile(harvester)).toEqual([x + 1, y - 1]);
  });

  it("gets a Harvester standing on a deposit off it and back to work", () => {
    // As in a snapshot from before deposits were solid.
    const state = emptyGame();
    const deposit = homeField(state);
    const harvester = spawnEntity(state, "harvester", 0, {
      x: deposit.x,
      y: deposit.y,
    });
    harvest(state, harvester, deposit.id);
    advance(state, 1500);
    expect(tile(harvester)).not.toEqual(tile(deposit));
    expect(state.players[0].gathered).toBeGreaterThan(0);
  });

  it("starts every match with both sides gathering, and replays identically", () => {
    const run = () => {
      const state = createGame();
      advance(state, 1200);
      return state;
    };
    const a = run();
    expect(a.players[0].gathered).toBeGreaterThan(0);
    expect(a.players[1].gathered).toBeGreaterThan(0);
    for (const e of a.entities)
      if (e.kind === "harvester")
        for (const d of a.map.deposits)
          if (d.amount > 0) expect(tile(e)).not.toEqual(tile(d));
    expect(hashState(run())).toBe(hashState(a));
  });

  it("continues identically from a snapshot taken while mining", () => {
    const state = createGame();
    const hq = headquarters(state, 0)!;
    let mining = false;
    for (let t = 0; t < 2000 && !mining; t++) {
      step(state);
      mining = state.entities.some(
        (e) => e.kind === "harvester" && e.owner === 0 && e.harvestProgress > 0,
      );
    }
    expect(mining).toBe(true);
    expect(hq.health).toBeGreaterThan(0);
    const copy = restore(serialize(state));
    advance(state, 600);
    advance(copy, 600);
    expect(hashState(copy)).toBe(hashState(state));
  });

  it("plans walked routes that never cross a deposit", () => {
    const state = emptyGame();
    const deposit = homeField(state);
    const [x, y] = tile(deposit);
    const route = findRoute(
      state,
      tileCenter(x - 3, y - 2),
      tileCenter(x + 3, y + 2),
      DEFINITIONS.soldier.radius,
    );
    let at = tileCenter(x - 3, y - 2);
    for (const p of route) {
      // Sample the straight line: never within a Sentinel's radius of it.
      for (let i = 0; i <= 50; i++) {
        const q = {
          x: at.x + ((p.x - at.x) * i) / 50,
          y: at.y + ((p.y - at.y) * i) / 50,
        };
        expect(gapToTile(q, [x, y])).toBeGreaterThanOrEqual(
          DEFINITIONS.soldier.radius,
        );
      }
      at = p;
    }
  });
});
