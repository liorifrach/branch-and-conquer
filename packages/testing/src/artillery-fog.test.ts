import { describe, expect, it } from "vitest";
import { DEFINITIONS, tileCenter } from "@bac/content";
import {
  createGame,
  hashState,
  restore,
  SHELLING_TICKS,
  serialize,
  siegeStatus,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import type { Entity, GameState, PlayerId } from "@bac/shared";
import { advance } from "./index";
import { exploreAll } from "./explore";

const gun = DEFINITIONS.artillery;

/**
 * A Blue (or mirrored Red) Artillery 17 tiles from an enemy Tank, on a map
 * both sides have explored: the Tank is observable but nobody sees it now.
 */
function siege(owner: PlayerId) {
  const at = (x: number, y: number) =>
    owner === 0 ? tileCenter(x, y) : tileCenter(39 - x, 27 - y);
  const state = exploreAll(createGame());
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  const enemy: PlayerId = owner === 0 ? 1 : 0;
  const artillery = spawnEntity(state, "artillery", owner, at(8, 13));
  const tank = spawnEntity(state, "tank", enemy, at(25, 13));
  const attack = () =>
    submitCommand(state, {
      type: "attack",
      targetId: tank.id,
      entityIds: [artillery.id],
      playerId: owner,
      tick: state.tick,
    });
  // A Sentinel four tiles from the Tank: outside the Tank's reach, so it is
  // not shot, but inside its own five-tile sight.
  const spot = () => spawnEntity(state, "soldier", owner, at(21, 13));
  return { state, at, artillery, tank, attack, spot };
}

const fired = (state: GameState, shooter: Entity) =>
  state.events.filter((e) => e.type === "shot" && e.entityId === shooter.id)
    .length;

describe("Artillery under fog of war", () => {
  it.each([0, 1] as const)(
    "holds fire on an explored target nobody sees now, and does not chase it (owner %i)",
    (owner) => {
      const { state, artillery, tank, attack } = siege(owner);
      const position = { x: artillery.x, y: artillery.y };
      expect(attack().ok).toBe(true);
      advance(state, gun.cooldown * 2);
      expect(tank.health).toBe(tank.maxHealth);
      expect(artillery).toMatchObject(position);
      expect(siegeStatus(state, artillery)).toBe("needs-spotter");
    },
  );

  it.each([0, 1] as const)(
    "fires once one of its owner's units sees the target, and an idle gun only picks spotted targets (owner %i)",
    (owner) => {
      const { state, artillery, tank, spot } = siege(owner);
      expect(artillery.order.type).toBe("idle");
      advance(state, 40);
      expect(tank.health).toBe(tank.maxHealth);
      spot();
      step(state);
      expect(tank.health).toBe(tank.maxHealth - gun.damage);
    },
  );

  it("keeps shelling the last spotted tile for a few seconds, without following the target", () => {
    for (const stays of [true, false]) {
      const { state, at, artillery, tank, attack, spot } = siege(0);
      attack();
      const spotter = spot();
      step(state);
      expect(tank.health).toBe(tank.maxHealth - gun.damage);
      expect(siegeStatus(state, artillery)).toBe("firing");
      // The spotter leaves shortly before the gun has reloaded.
      advance(state, gun.cooldown - 20);
      Object.assign(spotter, at(9, 20));
      step(state);
      expect(siegeStatus(state, artillery)).toBe("shelling");
      // The Tank either holds its tile or moves two tiles away unseen.
      if (!stays) Object.assign(tank, at(25, 15));
      advance(state, 20);
      expect(fired(state, artillery)).toBe(1);
      expect(tank.health).toBe(tank.maxHealth - (stays ? 2 : 1) * gun.damage);
      // Then it stops: no shell lands after the shelling window.
      advance(state, SHELLING_TICKS + gun.cooldown);
      expect(tank.health).toBe(tank.maxHealth - (stays ? 2 : 1) * gun.damage);
      expect(siegeStatus(state, artillery)).toBe("needs-spotter");
    }
  });

  it("is spotted for only by sight: another Artillery's range does not count", () => {
    const { state, at, tank, attack } = siege(0);
    attack();
    // A second gun 10 tiles from the Tank: in range, but beyond its sight.
    const second = spawnEntity(state, "artillery", 0, at(15, 13));
    advance(state, gun.cooldown);
    expect(tank.health).toBe(tank.maxHealth);
    // Four tiles away, its own short sight spots the Tank for both guns.
    Object.assign(second, at(21, 13));
    step(state);
    expect(tank.health).toBeLessThan(tank.maxHealth);
  });

  it("cannot hit anything inside its minimum range, even what it sees itself", () => {
    const { state, at, artillery, tank, attack } = siege(0);
    Object.assign(tank, at(13, 13));
    attack();
    advance(state, gun.cooldown);
    expect(tank.health).toBe(tank.maxHealth);
    expect(siegeStatus(state, artillery)).toBe("too-close");
    // Seven tiles away, with an unarmed Harvester watching, it fires.
    Object.assign(tank, at(15, 13));
    spawnEntity(state, "harvester", 0, at(14, 15));
    step(state);
    expect(tank.health).toBe(tank.maxHealth - gun.damage);
  });

  it("does not move toward a spotted target beyond its range", () => {
    const { state, at, artillery, tank, attack } = siege(0);
    Object.assign(artillery, at(1, 1));
    Object.assign(tank, at(38, 26));
    spawnEntity(state, "soldier", 0, at(34, 26));
    const position = { x: artillery.x, y: artillery.y };
    attack();
    advance(state, gun.cooldown);
    expect(artillery).toMatchObject(position);
    expect(tank.health).toBe(tank.maxHealth);
    expect(siegeStatus(state, artillery)).toBe("out-of-range");
  });

  it("ends its fire mission when its own shell destroys the target", () => {
    const { state, artillery, tank, attack, spot } = siege(0);
    tank.health = gun.damage;
    attack();
    spot();
    step(state);
    expect(tank.health).toBeLessThanOrEqual(0);
    expect(artillery.fireMission).toBeNull();
  });

  it("continues a fire mission identically from a snapshot, and loads older snapshots without one", () => {
    const { state, at, artillery, attack, spot } = siege(0);
    attack();
    const spotter = spot();
    advance(state, gun.cooldown - 20);
    Object.assign(spotter, at(9, 20));
    step(state);
    expect(artillery.fireMission).not.toBeNull();
    const copy = restore(serialize(state));
    advance(state, SHELLING_TICKS);
    advance(copy, SHELLING_TICKS);
    expect(hashState(copy)).toBe(hashState(state));

    const legacy = JSON.parse(serialize(state)) as GameState;
    for (const e of legacy.entities) delete (e as Partial<Entity>).fireMission;
    expect(
      restore(JSON.stringify(legacy)).entities.every(
        (e) => e.fireMission === null,
      ),
    ).toBe(true);
    const corrupt = JSON.parse(serialize(state)) as GameState;
    corrupt.entities.find((e) => e.id === artillery.id)!.fireMission = {
      x: 1,
      y: 1,
      targetId: 1,
      until: 0.5,
    };
    expect(() => restore(JSON.stringify(corrupt))).toThrow();
  });
});
