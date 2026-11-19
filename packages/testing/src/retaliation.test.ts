import { describe, expect, it } from "vitest";
import {
  createGame,
  hashState,
  restore,
  serialize,
  spawnEntity,
  step,
} from "@bac/simulation";
import type { GameState, PlayerId } from "@bac/shared";
import { RETALIATION_TICKS, tileCenter } from "@bac/content";
import { advance } from "./index";

/** Headquarters only, so no other unit interferes with the duel. */
function emptyField(): GameState {
  const state = createGame(1);
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  return state;
}

const other = (owner: PlayerId): PlayerId => (owner === 0 ? 1 : 0);

/**
 * A Sentinel (range 3000) and an enemy Tank (range 3500) 3500 apart: the
 * Tank can shoot the Sentinel, the Sentinel cannot shoot back from there.
 */
function outranged(owner: PlayerId) {
  const state = emptyField();
  const sentinel = spawnEntity(state, "soldier", owner, tileCenter(15, 10));
  const tank = spawnEntity(state, "tank", other(owner), {
    x: sentinel.x + 3500,
    y: sentinel.y,
  });
  return { state, sentinel, tank };
}

const alive = (state: GameState, id: number) =>
  state.entities.find((e) => e.id === id);

describe("retaliation against attackers beyond weapon range", () => {
  it.each([0, 1] as const)(
    "an idle Sentinel of player %i closes in on an outranging Tank and fires back",
    (owner) => {
      const { state, sentinel, tank } = outranged(owner);
      const start = { x: sentinel.x, y: sentinel.y };
      advance(state, 40);
      const after = alive(state, sentinel.id);
      // Before the fix it stood still and died after 46 ticks with the Tank untouched.
      expect(after).toBeDefined();
      expect(after!.x).toBeGreaterThan(start.x);
      expect(after!.order.type).toBe("idle");
      expect(after!.lastAttackerId).toBe(tank.id);
      expect(alive(state, tank.id)!.health).toBeLessThan(tank.maxHealth);
    },
  );

  it("an idle Sentinel advances on long-range Artillery instead of dying in place", () => {
    const state = emptyField();
    const sentinel = spawnEntity(state, "soldier", 0, tileCenter(10, 10));
    const artillery = spawnEntity(state, "artillery", 1, tileCenter(19, 10));
    const gap = () => artillery.x - alive(state, sentinel.id)!.x;
    const before = gap();
    advance(state, 2);
    expect(alive(state, sentinel.id)!.lastAttackerId).toBe(artillery.id);
    advance(state, 60);
    expect(gap()).toBeLessThan(before - 2000);
  });

  it("an attack-moving Sentinel answers Artillery beyond its search range", () => {
    const state = emptyField();
    const sentinel = spawnEntity(state, "soldier", 0, tileCenter(10, 10));
    // Attack-move searches 2000 beyond the 3000 range; Artillery is 8000 away.
    const artillery = spawnEntity(state, "artillery", 1, {
      x: sentinel.x + 8000,
      y: sentinel.y,
    });
    sentinel.order = {
      type: "attack-move",
      destination: { x: sentinel.x, y: sentinel.y - 8000 },
    };
    advance(state, 2);
    advance(state, 40);
    const after = alive(state, sentinel.id)!;
    expect(after.order.type).toBe("attack-move");
    expect(artillery.x - after.x).toBeLessThan(8000 - 1500);
  });

  it("an ordinary move order keeps the player's intent and does not chase", () => {
    const { state, sentinel } = outranged(0);
    const destination = { x: sentinel.x - 6000, y: sentinel.y };
    sentinel.order = { type: "move", destination };
    advance(state, 30);
    const after = alive(state, sentinel.id)!;
    expect(after.order.type).toBe("move");
    expect(after.x).toBeLessThan(tileCenter(15, 10).x);
  });

  it("an escort stays with its Harvester instead of chasing", () => {
    const state = emptyField();
    const harvester = spawnEntity(state, "harvester", 0, tileCenter(15, 12));
    harvester.order = { type: "idle" };
    const sentinel = spawnEntity(state, "soldier", 0, tileCenter(15, 10));
    sentinel.order = { type: "escort", targetId: harvester.id };
    spawnEntity(state, "tank", 1, { x: sentinel.x + 3500, y: sentinel.y });
    const start = sentinel.x;
    advance(state, 30);
    expect(alive(state, sentinel.id)?.x ?? start).toBe(start);
  });

  it("an enemy inside the unit's own range is still chosen before the remembered attacker", () => {
    const { state, sentinel, tank } = outranged(0);
    sentinel.lastAttackerId = tank.id;
    sentinel.lastAttackedTick = state.tick;
    const near = spawnEntity(state, "soldier", 1, {
      x: sentinel.x - 2000,
      y: sentinel.y,
    });
    tank.order = { type: "move", destination: { x: tank.x, y: tank.y } };
    step(state);
    expect(alive(state, near.id)!.health).toBeLessThan(near.maxHealth);
  });

  it("stops chasing once the attacker has not fired for RETALIATION_TICKS", () => {
    const { state, sentinel, tank } = outranged(0);
    // The Tank fired long ago and now stands beyond its own range.
    tank.x = sentinel.x + 4500;
    state.tick = RETALIATION_TICKS + 10;
    sentinel.lastAttackerId = tank.id;
    sentinel.lastAttackedTick = state.tick - RETALIATION_TICKS - 1;
    const start = sentinel.x;
    advance(state, 20);
    expect(alive(state, sentinel.id)!.x).toBe(start);
  });

  it("ignores a remembered attacker that has since been destroyed", () => {
    const { state, sentinel, tank } = outranged(0);
    sentinel.lastAttackerId = tank.id;
    sentinel.lastAttackedTick = state.tick;
    state.entities = state.entities.filter((e) => e.id !== tank.id);
    const start = sentinel.x;
    advance(state, 20);
    expect(alive(state, sentinel.id)!.x).toBe(start);
  });

  it("does not remember mine or airstrike damage as an attacker", () => {
    const state = emptyField();
    const sentinel = spawnEntity(state, "soldier", 0, tileCenter(15, 10));
    state.mines.push({ owner: 1, tileX: 15, tileY: 10 });
    step(state);
    expect(sentinel.health).toBeLessThan(sentinel.maxHealth);
    expect(sentinel.lastAttackerId).toBeNull();
  });
});

describe("retaliation snapshots", () => {
  it("continues a chase identically after serialize and restore", () => {
    const { state } = outranged(0);
    advance(state, 15);
    const copy = restore(serialize(state));
    advance(state, 40);
    advance(copy, 40);
    expect(hashState(copy)).toBe(hashState(state));
  });

  it("restores snapshots made before retaliation with an empty memory", () => {
    const { state } = outranged(0);
    advance(state, 5);
    const old = JSON.parse(serialize(state)) as GameState;
    for (const entity of old.entities) {
      delete (entity as Partial<typeof entity>).lastAttackerId;
      delete (entity as Partial<typeof entity>).lastAttackedTick;
    }
    const restored = restore(JSON.stringify(old));
    expect(
      restored.entities.every(
        (e) => e.lastAttackerId === null && e.lastAttackedTick === -1,
      ),
    ).toBe(true);
  });

  it.each([
    ["a fractional attacker ID", { lastAttackerId: 1.5 }],
    ["a non-positive attacker ID", { lastAttackerId: 0 }],
    ["a string tick", { lastAttackedTick: "3" }],
    ["a tick in the future", { lastAttackedTick: 10_000 }],
    ["a tick below -1", { lastAttackedTick: -2 }],
  ])("rejects a snapshot with %s", (_, patch) => {
    const { state } = outranged(0);
    const snapshot = JSON.parse(serialize(state)) as GameState;
    Object.assign(snapshot.entities[0]!, patch);
    expect(() => restore(JSON.stringify(snapshot))).toThrow(
      "Unsupported or invalid snapshot",
    );
  });
});
