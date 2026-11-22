import { describe, expect, it } from "vitest";
import { TERRITORY, tileCenter } from "@bac/content";
import type { Entity, EntityKind, GameState, PlayerId } from "@bac/shared";
import {
  createGame,
  headquarters,
  spawnEntity,
  territoryOwner,
  tileOf,
  updateTerritory,
} from "@bac/simulation";

/**
 * Building capture (#365 phase 2): a building whose centre tile flips to the
 * enemy changes owner in the same territory update, keeping its id and
 * health. These tests drive `updateTerritory` directly with staged ground.
 */

/** Only both headquarters remain, so nothing else moves the border. */
export function battlefield(): GameState {
  const state = createGame();
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  return state;
}

/** The first open tile at least 20 tiles east of the blue headquarters. */
export function farTile(state: GameState, skip = 0) {
  const hq = tileOf(headquarters(state, 0)!);
  let seen = 0;
  for (let dx = 20; dx < 30; dx++)
    for (const dy of [0, -1, 1, -2, 2]) {
      const x = hq.tileX + dx,
        y = hq.tileY + dy;
      if (state.map.terrain[y * state.map.width + x] === 0 && seen++ === skip)
        return { x, y };
    }
  throw new Error("No open tile found");
}

/** A building of `kind` standing on a tile that `owner` owns. */
export function buildingOn(
  state: GameState,
  kind: EntityKind,
  owner: PlayerId,
  tile: { x: number; y: number },
): Entity {
  state.territory!.owner[tile.y * state.map.width + tile.x] = owner;
  return spawnEntity(state, kind, owner, tileCenter(tile.x, tile.y));
}

/**
 * Stages the tile so the next `updateTerritory` flips it to `challenger`:
 * enough of its tanks stand on it to outweigh any defence, and progress
 * sits one short of the threshold.
 */
export function stageFlip(
  state: GameState,
  tile: { x: number; y: number },
  challenger: PlayerId,
): void {
  for (let n = 0; n < 4; n++)
    spawnEntity(state, "tank", challenger, tileCenter(tile.x, tile.y));
  state.territory!.progress[tile.y * state.map.width + tile.x] =
    (challenger === 1 ? -1 : 1) * (TERRITORY.enemyThreshold - 1);
}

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
