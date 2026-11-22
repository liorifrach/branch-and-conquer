import { describe, expect, it } from "vitest";
import type { GameState } from "@bac/shared";
import {
  DEFINITIONS,
  REPAIR_TICKS,
  TERRITORY,
  repairCost,
  tileCenter,
} from "@bac/content";
import {
  hashState,
  headquarters,
  productionRefund,
  restore,
  serialize,
  spawnEntity,
  step,
  territoryOwner,
  tileOf,
  updateTerritory,
} from "@bac/simulation";
import {
  battlefield,
  buildingOn,
  farTile,
  stageFlip,
} from "./building-capture-helpers";

/**
 * Building capture (#365 phase 2): a building whose centre tile flips to the
 * enemy changes owner in the same territory update, keeping its id and
 * health. These tests drive `updateTerritory` directly with staged ground.
 */

describe("building capture", () => {
  it("captures a turret in the update that flips its centre tile", () => {
    const state = battlefield();
    const tile = farTile(state);
    const turret = buildingOn(state, "turret", 0, tile);
    const { id, health, shield } = turret;
    stageFlip(state, tile, 1);
    expect(turret.owner).toBe(0);
    updateTerritory(state);
    expect(territoryOwner(state, tile.x, tile.y)).toBe(1);
    expect(turret.owner).toBe(1);
    expect([turret.id, turret.health, turret.shield]).toEqual([
      id,
      health,
      shield,
    ]);
    expect(turret.facing).toBe(Math.PI);
  });

  it("keeps the building with its owner until the flip", () => {
    const state = battlefield();
    const tile = farTile(state);
    const turret = buildingOn(state, "turret", 0, tile);
    stageFlip(state, tile, 1);
    state.territory!.progress[tile.y * state.map.width + tile.x] = 0;
    updateTerritory(state);
    expect(territoryOwner(state, tile.x, tile.y)).toBe(0);
    expect(turret.owner).toBe(0);
  });

  it("never captures the headquarters", () => {
    const state = battlefield();
    const hq = headquarters(state, 0)!;
    const { tileX, tileY } = tileOf(hq);
    for (let n = 0; n < 6; n++)
      spawnEntity(state, "tank", 1, tileCenter(tileX, tileY));
    state.territory!.progress[tileY * state.map.width + tileX] =
      -(TERRITORY.enemyThreshold - 1);
    updateTerritory(state);
    expect(hq.owner).toBe(0);
    expect(territoryOwner(state, tileX, tileY)).toBe(0);
  });

  it("does not capture a building next to the flipped tile", () => {
    const state = battlefield();
    const tile = farTile(state);
    const neighbour = { x: tile.x + 1, y: tile.y };
    const turret = buildingOn(state, "turret", 0, neighbour);
    state.territory!.owner[tile.y * state.map.width + tile.x] = 0;
    stageFlip(state, tile, 1);
    updateTerritory(state);
    expect(territoryOwner(state, tile.x, tile.y)).toBe(1);
    expect(turret.owner).toBe(0);
  });

  it("leaves a building already on enemy ground alone", () => {
    const state = battlefield();
    const tile = farTile(state);
    const turret = buildingOn(state, "turret", 0, tile);
    state.territory!.owner[tile.y * state.map.width + tile.x] = 1;
    updateTerritory(state);
    expect(turret.owner).toBe(0);
  });
});

describe("a captured port", () => {
  const queued = (id: number, remaining: number) => ({
    id,
    kind: "gunboat" as const,
    total: DEFINITIONS.gunboat.buildTicks,
    remaining,
  });

  it("cancels its queue and refunds the previous owner", () => {
    const state = battlefield();
    const tile = farTile(state);
    const port = buildingOn(state, "port", 0, tile);
    port.queue = [queued(1, 100), queued(2, DEFINITIONS.gunboat.buildTicks)];
    const refund = port.queue.reduce((sum, i) => sum + productionRefund(i), 0);
    expect(refund).toBeGreaterThan(0);
    const [blue, red] = [state.players[0].credits, state.players[1].credits];
    stageFlip(state, tile, 1);
    updateTerritory(state);
    expect(port.owner).toBe(1);
    expect(port.queue).toEqual([]);
    expect(state.players[0].credits).toBe(blue + refund);
    expect(state.players[1].credits).toBe(red);
  });

  it("refunds a finished item still waiting for a free exit", () => {
    const state = battlefield();
    const tile = farTile(state);
    const port = buildingOn(state, "port", 0, tile);
    port.queue = [queued(1, 0)];
    const blue = state.players[0].credits;
    const entities = state.entities.length;
    stageFlip(state, tile, 1);
    const tanks = state.entities.length - entities;
    updateTerritory(state);
    expect(port.queue).toEqual([]);
    expect(state.entities.length).toBe(entities + tanks);
    expect(state.players[0].credits).toBe(blue + productionRefund(queued(1, 0)));
  });

  it("resets its rally for the new owner", () => {
    const state = battlefield();
    const tile = farTile(state);
    const port = buildingOn(state, "port", 0, tile);
    const fresh = spawnEntity(state, "port", 1, tileCenter(1, 1));
    port.rally = { x: 5, y: 5 };
    stageFlip(state, tile, 1);
    updateTerritory(state);
    expect(port.rally).toEqual(fresh.rally);
  });

  it("leaves the ships it built with their owner", () => {
    const state = battlefield();
    const tile = farTile(state);
    buildingOn(state, "port", 0, tile);
    const ship = spawnEntity(state, "gunboat", 0, tileCenter(tile.x, tile.y));
    stageFlip(state, tile, 1);
    updateTerritory(state);
    expect(ship.owner).toBe(0);
  });
});

describe("work in progress on a captured building", () => {
  it("cancels construction and refunds the previous owner", () => {
    const state = battlefield();
    const tile = farTile(state);
    const site = buildingOn(state, "turret", 0, tile);
    const def = DEFINITIONS.turret;
    site.construction = Math.floor(def.buildTicks / 2);
    const refund = Math.floor((def.cost * site.construction) / def.buildTicks);
    expect(refund).toBeGreaterThan(0);
    const [blue, red] = [state.players[0].credits, state.players[1].credits];
    stageFlip(state, tile, 1);
    updateTerritory(state);
    expect(state.entities).not.toContain(site);
    expect(state.players[0].credits).toBe(blue + refund);
    expect(state.players[1].credits).toBe(red);
  });

  it("cancels a repair and refunds the share not yet restored", () => {
    const state = battlefield();
    const tile = farTile(state);
    const turret = buildingOn(state, "turret", 0, tile);
    turret.health = turret.maxHealth - 100;
    turret.repair = { remaining: REPAIR_TICKS / 4, amount: 100 };
    turret.nextRepairTick = state.tick + 500;
    const refund = Math.floor(
      (repairCost("turret", 100) * (REPAIR_TICKS / 4)) / REPAIR_TICKS,
    );
    expect(refund).toBeGreaterThan(0);
    const [blue, red, health] = [
      state.players[0].credits,
      state.players[1].credits,
      turret.health,
    ];
    stageFlip(state, tile, 1);
    updateTerritory(state);
    expect(turret.owner).toBe(1);
    expect(turret.repair).toBeNull();
    expect(turret.nextRepairTick).toBe(0);
    expect(turret.health).toBe(health);
    expect(state.players[0].credits).toBe(blue + refund);
    expect(state.players[1].credits).toBe(red);
  });

  it("refunds nothing when no repair is running", () => {
    const state = battlefield();
    const tile = farTile(state);
    buildingOn(state, "turret", 0, tile);
    const blue = state.players[0].credits;
    stageFlip(state, tile, 1);
    updateTerritory(state);
    expect(state.players[0].credits).toBe(blue);
  });
});

describe("capture is deterministic", () => {
  it("a snapshot taken just before and just after a capture continues identically", () => {
    const state = battlefield();
    const tile = farTile(state);
    const turret = buildingOn(state, "turret", 0, tile);
    stageFlip(state, tile, 1);
    const before = restore(serialize(state));
    step(state);
    expect(turret.owner).toBe(1);
    const after = restore(serialize(state));
    step(before);
    expect(hashState(before)).toBe(hashState(state));
    for (let t = 0; t < 100; t++) {
      step(state);
      step(before);
      step(after);
    }
    expect(hashState(before)).toBe(hashState(state));
    expect(hashState(after)).toBe(hashState(state));
  });

  it("capturing several buildings in one update ignores entity order", () => {
    const build = () => {
      const state = battlefield();
      const [a, b] = [farTile(state, 0), farTile(state, 4)];
      buildingOn(state, "turret", 0, a);
      buildingOn(state, "port", 0, b);
      stageFlip(state, a, 1);
      stageFlip(state, b, 1);
      return state;
    };
    const forward = build(),
      reversed = build();
    reversed.entities.reverse();
    updateTerritory(forward);
    updateTerritory(reversed);
    const owners = (state: GameState) =>
      state.entities.map((e) => [e.id, e.owner]).sort((x, y) => x[0]! - y[0]!);
    expect(owners(reversed)).toEqual(owners(forward));
    const captured = forward.entities.filter((e) =>
      ["turret", "port"].includes(e.kind),
    );
    expect(captured.map((e) => e.owner)).toEqual([1, 1]);
  });
});
