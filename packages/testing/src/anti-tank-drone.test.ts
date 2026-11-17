import { describe, expect, it } from "vitest";
import { DEFINITIONS, tileCenter } from "@bac/content";
import type { Entity, GameState, PlayerId } from "@bac/shared";
import {
  createGame,
  headquarters,
  restore,
  serialize,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import { advance } from "./index";

const profile = DEFINITIONS["anti-tank-drone"];

function setup(owner: PlayerId = 0) {
  const state = createGame();
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  const drone = spawnEntity(
    state,
    "anti-tank-drone",
    owner,
    tileCenter(15, 11),
  );
  const tank = spawnEntity(
    state,
    "tank",
    owner === 0 ? 1 : 0,
    tileCenter(20, 11),
  );
  tank.nextAttack = 1000;
  return { state, drone, tank };
}

function attack(state: GameState, drone: Entity, target: Entity) {
  return submitCommand(state, {
    type: "attack",
    playerId: drone.owner,
    tick: state.tick,
    entityIds: [drone.id],
    targetId: target.id,
  });
}

describe("Anti-Tank Drone", () => {
  it("costs 500 and completes exactly halfway through a Tank's training time", () => {
    const state = createGame();
    const request = {
      type: "produce",
      kind: "anti-tank-drone",
      headquartersId: headquarters(state, 0)!.id,
      playerId: 0,
      tick: state.tick,
    };
    state.players[0].credits = 499;
    expect(submitCommand(state, request).ok).toBe(false);
    state.players[0].credits++;
    expect(submitCommand(state, request).ok).toBe(true);
    const count = () =>
      state.entities.filter((e) => e.kind === "anti-tank-drone").length;
    expect(profile.buildTicks * 2).toBe(DEFINITIONS.tank.buildTicks);
    advance(state, profile.buildTicks - 1);
    expect(state.players[0].credits).toBe(0);
    expect(count()).toBe(0);
    step(state);
    expect(count()).toBe(1);
  });

  it.each([0, 1] as const)(
    "tracks a moving Tank across rock and spends itself only on impact for player %i",
    (owner) => {
      const { state, drone, tank } = setup(owner);
      expect(attack(state, drone, tank).ok).toBe(true);
      advance(state, 10);
      expect(drone.x).toBeGreaterThan(17000);
      expect(tank.health).toBe(tank.maxHealth);
      expect(
        submitCommand(state, {
          type: "move",
          playerId: tank.owner,
          tick: state.tick,
          entityIds: [tank.id],
          destination: tileCenter(22, 10),
        }).ok,
      ).toBe(true);
      const saved = restore(serialize(state));
      advance(state, 45);
      advance(saved, 45);
      expect(serialize(saved)).toBe(serialize(state));
      expect(tank.health).toBe(tank.maxHealth / 2);
      expect(state.entities.some((e) => e.id === drone.id)).toBe(false);
      expect(state.players[owner].lost).toBe(1);
    },
  );

  it("rejects friendly Tanks and enemy non-Tanks", () => {
    const { state, drone, tank } = setup();
    const friendly = spawnEntity(state, "tank", 0, tileCenter(16, 10));
    const enemy = spawnEntity(state, "soldier", tank.owner, tileCenter(18, 10));
    for (const target of [friendly, enemy])
      expect(attack(state, drone, target).ok).toBe(false);
    advance(state, 20);
    expect(drone.order.type).toBe("idle");
  });

  it("cancels on Stop and survives a target disappearing", () => {
    const { state, drone, tank } = setup();
    expect(attack(state, drone, tank).ok).toBe(true);
    step(state);
    expect(
      submitCommand(state, {
        type: "stop",
        playerId: 0,
        tick: state.tick,
        entityIds: [drone.id],
      }).ok,
    ).toBe(true);
    const x = drone.x;
    advance(state, 30);
    expect(drone.x).toBe(x);
    expect(tank.health).toBe(tank.maxHealth);
    expect(attack(state, drone, tank).ok).toBe(true);
    tank.health = 0;
    step(state);
    expect(drone.order.type).toBe("idle");
    expect(drone.health).toBe(profile.health);
  });

  it("can be shot down without damaging its target", () => {
    const { state, drone, tank } = setup();
    const guard = spawnEntity(state, "tank", 1, tileCenter(19, 11));
    state.entities = state.entities.filter((e) => e.id !== drone.id);
    state.entities.push(drone); // Defenders act before the drone this tick.
    tank.nextAttack = 0;
    expect(attack(state, drone, tank).ok).toBe(true);
    advance(state, 40);
    expect(tank.health).toBe(tank.maxHealth);
    expect(guard.health).toBe(guard.maxHealth);
    expect(state.entities.some((e) => e.id === drone.id)).toBe(false);
  });
});
