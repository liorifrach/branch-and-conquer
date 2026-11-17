import { expect, it } from "vitest";
import { TILE } from "@bac/shared";
import { DEFINITIONS, tileCenter } from "@bac/content";
import { createGame, headquarters, distance } from "@bac/simulation";
import { spawnEntity } from "../../simulation/src/entities";
import { rallyPosition } from "../../simulation/src/systems/rally-formation";
import { productionExits } from "../../simulation/src/systems/production-exits";
import { ARRIVAL_DISTANCE } from "../../simulation/src/systems/movement";

function scenario() {
  const state = createGame();
  const hq = headquarters(state, 0)!;
  hq.rally = tileCenter(11, 7);
  const recruit = spawnEntity(state, "soldier", 0, tileCenter(7, 11));
  return { state, hq, recruit };
}

it("skips a standing unit and a building at the flag", () => {
  for (const kind of ["soldier", "turret"] as const) {
    const { state, hq, recruit } = scenario();
    spawnEntity(state, kind, 0, hq.rally);
    const destination = rallyPosition(state, hq, recruit);
    expect(distance(destination, hq.rally)).toBeGreaterThanOrEqual(TILE);
  }
});

it("reserves friendly destinations but does not react to enemy orders", () => {
  for (const owner of [0, 1] as const) {
    const { state, hq, recruit } = scenario();
    const other = spawnEntity(state, "soldier", owner, tileCenter(20, 14));
    other.order = { type: "move", destination: { ...hq.rally } };
    const destination = rallyPosition(state, hq, recruit);
    expect(distance(destination, hq.rally) === 0).toBe(owner === 1);
    // An enemy physically standing in a slot still occupies it.
    Object.assign(other, hq.rally);
    expect(rallyPosition(state, hq, recruit)).not.toEqual(hq.rally);
  }
});

it("falls back to the recruit position if no formation slot is reachable", () => {
  const { state, hq, recruit } = scenario();
  const x = Math.floor(recruit.x / TILE),
    y = Math.floor(recruit.y / TILE);
  for (const [dx, dy] of [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ]) {
    state.map.terrain[(y + dy!) * state.map.width + x + dx!] = 1;
  }
  expect(rallyPosition(state, hq, recruit)).toEqual({
    x: recruit.x,
    y: recruit.y,
  });
});

it.each([0, 1] as const)(
  "keeps 30 reserved slots compact and clear of HQ %s exits",
  (owner) => {
    const state = createGame();
    const hq = headquarters(state, owner)!;
    const points = [];
    for (let i = 0; i < 30; i++) {
      const recruit = spawnEntity(
        state,
        "soldier",
        owner,
        productionExits(hq)[0]!,
      );
      const destination = rallyPosition(state, hq, recruit);
      recruit.order = { type: "attack-move", destination };
      points.push(destination);
      expect(Math.abs(destination.y - hq.rally.y)).toBeLessThanOrEqual(
        5 * TILE,
      );
      for (const exit of productionExits(hq))
        expect(distance(destination, exit)).toBeGreaterThanOrEqual(
          2 * DEFINITIONS.soldier.radius + ARRIVAL_DISTANCE,
        );
      for (const previous of points.slice(0, -1))
        expect(distance(previous, destination)).toBeGreaterThanOrEqual(TILE);
    }
  },
);
