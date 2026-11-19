import { expect, it } from "vitest";
import { DEFINITIONS, tileCenter } from "@bac/content";
import { TILE } from "@bac/shared";
import { createGame, spawnEntity, step, submitCommand } from "@bac/simulation";
import { move } from "../../simulation/src/systems/movement";

it("distinguishes traffic from an unreachable point and finishes the move when traffic clears", () => {
  const state = createGame();
  state.entities = [];
  state.map.terrain.fill(1);
  const y = 6;
  for (let x = 5; x <= 9; x++) state.map.terrain[y * state.map.width + x] = 0;
  const unit = spawnEntity(state, "soldier", 0, tileCenter(5, y));
  const blocker = spawnEntity(state, "soldier", 0, tileCenter(6, y));
  const destination = tileCenter(9, y);
  const results = Array.from({ length: 30 }, () =>
    move(state, unit, destination),
  );
  expect(results).toContain("blocked");
  expect(results).not.toContain("unreachable");
  state.entities = [unit];
  let result;
  for (let tick = 0; tick < 100 && result !== "arrived"; tick++)
    result = move(state, unit, destination);
  expect(result).toBe("arrived");
  state.map.terrain[y * state.map.width + 7] = 1;
  expect(move(state, unit, blocker)).toBe("unreachable");
});

it("reaches firing range across an impassable wall and pursues a target that retreats", () => {
  const state = createGame();
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  state.map.terrain.fill(0);
  for (let y = 0; y < state.map.height; y++)
    state.map.terrain[y * state.map.width + 20] = 1;
  const attacker = spawnEntity(state, "soldier", 0, tileCenter(15, 8));
  const target = spawnEntity(state, "tank", 1, tileCenter(21, 8));
  target.nextAttack = 10_000;
  state.explored[0].fill(1);
  expect(
    submitCommand(state, {
      type: "attack",
      playerId: 0,
      tick: 0,
      targetId: target.id,
      entityIds: [attacker.id],
    }).ok,
  ).toBe(true);
  for (let i = 0; i < 120 && target.health === target.maxHealth; i++)
    step(state);
  expect(target.health).toBeLessThan(target.maxHealth);
  expect(attacker.x).toBeLessThan(20 * TILE);

  const before = target.health;
  target.y += 5 * TILE;
  for (let i = 0; i < 140 && target.health === before; i++) step(state);
  expect(target.health).toBeLessThan(before);
  expect(attacker.x).toBeLessThan(20 * TILE);
  expect(
    Math.hypot(attacker.x - target.x, attacker.y - target.y),
  ).toBeLessThanOrEqual(DEFINITIONS.soldier.range + DEFINITIONS.tank.radius);
});

it("banks partial cargo when the old fixed approach is cut off", () => {
  const state = createGame();
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  state.map.terrain.fill(0);
  // The default route to the blue HQ used its northwest corner (3, 11).
  // Leave that tile walkable, but seal all four ways into it.
  for (const [x, y] of [
    [2, 11],
    [4, 11],
    [3, 10],
    [3, 12],
  ] as const)
    state.map.terrain[y * state.map.width + x] = 1;
  const worker = spawnEntity(state, "harvester", 0, tileCenter(8, 16));
  worker.cargo = 37;
  const credits = state.players[0].credits;
  expect(
    submitCommand(state, {
      type: "return-cargo",
      playerId: 0,
      tick: 0,
      harvesterId: worker.id,
    }).ok,
  ).toBe(true);
  for (let i = 0; i < 160 && worker.cargo > 0; i++) step(state);
  expect(worker.cargo).toBe(0);
  expect(state.players[0].credits).toBe(credits + 37);
});
