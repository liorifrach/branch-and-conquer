import { describe, expect, it } from "vitest";
import { DEFINITIONS, tileCenter } from "@bac/content";
import {
  createGame,
  hashState,
  restore,
  revealVision,
  serialize,
  shotDamage,
  siegeStatus,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import type { Entity, GameState, PlayerId } from "@bac/shared";
import { advance } from "./index";
import { exploreAll } from "./explore";

const gun = DEFINITIONS.artillery;
/** One Artillery shell's damage to the target, after its armor (#146). */
const shell = (state: GameState, from: Entity, to: Entity) =>
  shotDamage(state, from, to);

/**
 * A Blue (or mirrored Red) Artillery 17 tiles from an enemy Tank, on a map
 * both sides have explored. Only the first tick has full sight (see
 * `exploreAll`); from then on nobody sees the Tank until a spotter does.
 *
 * Under live sight (#358) an enemy nobody sees is not observed at all, so
 * an attack order on it is dropped rather than held: the Artillery fires
 * only while one of its owner's units or buildings sees the target, and
 * an idle gun only picks a target someone sees.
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
  const spot = () => {
    const spotter = spawnEntity(state, "soldier", owner, at(21, 13));
    // Its sight, as the tick that brought it would give it.
    revealVision(state);
    return spotter;
  };
  /** Moves a unit in place, as a test fixture, with its sight. */
  const place = (unit: Entity, x: number, y: number) => {
    Object.assign(unit, at(x, y));
    revealVision(state);
  };
  return { state, at, artillery, tank, attack, spot, place };
}

describe("Artillery under fog of war: no spotter, no fire", () => {
  it.each([0, 1] as const)(
    "never fires on an explored target nobody sees, and drops the order (owner %i)",
    (owner) => {
      const { state, artillery, tank, attack } = siege(owner);
      expect(attack().ok).toBe(true);
      advance(state, gun.cooldown * 2);
      expect(tank.health).toBe(tank.maxHealth);
      expect(artillery.order).toEqual({ type: "idle" });
      expect(siegeStatus(state, artillery)).toBeUndefined();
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
      expect(tank.health).toBe(tank.maxHealth - shell(state, artillery, tank));
    },
  );

  it("an idle gun picks a spotted enemy over a nearer unspotted one", () => {
    const { state, at, artillery, tank, spot } = siege(0);
    const nearer = spawnEntity(state, "tank", 1, at(16, 20));
    spot();
    step(state);
    expect(nearer.health).toBe(nearer.maxHealth);
    expect(tank.health).toBe(tank.maxHealth - shell(state, artillery, tank));
  });

  it("stops firing as soon as the spotter stops seeing the target", () => {
    const { state, artillery, tank, attack, spot, place } = siege(0);
    attack();
    const spotter = spot();
    step(state);
    expect(tank.health).toBe(tank.maxHealth - shell(state, artillery, tank));
    expect(siegeStatus(state, artillery)).toBe("firing");
    place(spotter, 9, 20);
    advance(state, gun.cooldown * 2);
    expect(tank.health).toBe(tank.maxHealth - shell(state, artillery, tank));
    // Nobody sees the Tank: the order is dropped, not held (#358).
    expect(artillery.order).toEqual({ type: "idle" });
    expect(siegeStatus(state, artillery)).toBeUndefined();
    // A spotter returns, and the idle gun picks the spotted Tank again.
    place(spotter, 21, 13);
    step(state);
    expect(tank.health).toBe(
      tank.maxHealth - 2 * shell(state, artillery, tank),
    );
  });

  it("counts a building's sight as spotting", () => {
    const { state, at, artillery, tank, attack } = siege(0);
    attack();
    // A Turret five tiles away: its sight reaches the Tank, its weapon not.
    spawnEntity(state, "turret", 0, at(20, 13));
    step(state);
    expect(tank.health).toBe(tank.maxHealth - shell(state, artillery, tank));
  });

  it("is spotted for only by sight: another Artillery's range does not count", () => {
    const { state, at, tank, attack, place } = siege(0);
    attack();
    // A second gun 10 tiles from the Tank: in range, but beyond its sight.
    const second = spawnEntity(state, "artillery", 0, at(15, 13));
    advance(state, gun.cooldown);
    expect(tank.health).toBe(tank.maxHealth);
    // Four tiles away, its own short sight spots the Tank for both guns.
    place(second, 21, 13);
    step(state);
    expect(tank.health).toBeLessThan(tank.maxHealth);
  });

  it("continues identically from a snapshot taken while nobody sees the target", () => {
    const { state, at, attack } = siege(0);
    attack();
    advance(state, 30);
    const copy = restore(serialize(state));
    for (const s of [state, copy]) {
      spawnEntity(s, "soldier", 0, at(21, 13));
      advance(s, gun.cooldown * 2);
    }
    expect(hashState(copy)).toBe(hashState(state));
  });
});
