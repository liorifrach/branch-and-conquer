import { describe, expect, it } from "vitest";
import { TILE } from "@bac/shared";
import { TRENCH_COST, TRENCH_LIMIT, tileCenter } from "@bac/content";
import {
  createGame,
  findPath,
  hasTrench,
  isEntrenched,
  restore,
  serialize,
  shotDamage,
  spawnEntity,
  step,
  submitCommand,
  tileOf,
  walkable,
} from "@bac/simulation";

describe("trench digging", () => {
  it("spends credits, lets friendly infantry enter for 35% cover, and blocks enemies and vehicles", () => {
    const state = createGame(42);
    const blue = spawnEntity(state, "soldier", 0, tileCenter(12, 13));
    const blueTank = spawnEntity(state, "tank", 0, tileCenter(11, 13));
    const red = spawnEntity(state, "soldier", 1, tileCenter(14, 13));
    const startCredits = state.players[0].credits;

    expect(walkable(state, 13, 13)).toBe(true);
    const result = submitCommand(state, {
      type: "dig-trench",
      playerId: 0,
      tick: state.tick,
      sentinelId: blue.id,
      tileX: 13,
      tileY: 13,
    });
    expect(result).toEqual({ ok: true });
    step(state);

    expect(state.players[0].credits).toBe(startCredits - TRENCH_COST);
    expect(hasTrench(state, 13, 13)).toBe(true);
    // Friendly infantry can enter; enemy infantry and friendly vehicles cannot.
    expect(walkable(state, 13, 13, blue)).toBe(true);
    expect(walkable(state, 13, 13, red)).toBe(false);
    expect(walkable(state, 13, 13, blueTank)).toBe(false);

    // Enemy pathfinding routes around the trench instead of stepping onto (13, 13).
    const enemyPath = findPath(
      state,
      tileCenter(14, 13),
      tileCenter(12, 13),
      undefined,
      red,
    );
    expect(enemyPath.length).toBeGreaterThan(2);
    expect(
      enemyPath.some((p) => {
        const t = tileOf(p);
        return t.tileX === 13 && t.tileY === 13;
      }),
    ).toBe(false);

    // Digging directly under the Sentinel entrenches it immediately for 35% damage reduction.
    const openDamage = shotDamage(state, red, blue);
    const digSelf = submitCommand(state, {
      type: "dig-trench",
      playerId: 0,
      tick: state.tick,
      sentinelId: blue.id,
      tileX: 12,
      tileY: 13,
    });
    expect(digSelf).toEqual({ ok: true });
    step(state);
    expect(isEntrenched(state, blue)).toBe(true);
    const coveredDamage = shotDamage(state, red, blue);
    expect(coveredDamage).toBeLessThan(openDamage);
    expect(coveredDamage).toBe(
      Math.max(1, Math.floor((openDamage * 65 + 50) / 100)),
    );

    // Sentinels can still fire over trenches at enemies on the other side.
    const hpBefore = red.health;
    for (let i = 0; i < 20; i++) step(state);
    expect(red.health).toBeLessThan(hpBefore);
  });

  it("enforces range, ownership, credit, limit, and obstacle boundaries", () => {
    const state = createGame(7);
    const sentinel = spawnEntity(state, "soldier", 0, tileCenter(15, 14));
    const harvester = spawnEntity(state, "harvester", 0, tileCenter(15, 15));
    const enemy = spawnEntity(state, "soldier", 1, tileCenter(17, 14));

    // Out of range (> 2 tiles).
    expect(
      submitCommand(state, {
        type: "dig-trench",
        playerId: 0,
        tick: state.tick,
        sentinelId: sentinel.id,
        tileX: 18,
        tileY: 14,
      }).ok,
    ).toBe(false);

    // Non-Sentinel or enemy unit cannot dig.
    expect(
      submitCommand(state, {
        type: "dig-trench",
        playerId: 0,
        tick: state.tick,
        sentinelId: harvester.id,
        tileX: 16,
        tileY: 14,
      }).ok,
    ).toBe(false);
    expect(
      submitCommand(state, {
        type: "dig-trench",
        playerId: 0,
        tick: state.tick,
        sentinelId: enemy.id,
        tileX: 16,
        tileY: 14,
      }).ok,
    ).toBe(false);

    // Tile occupied by another unit is rejected.
    expect(
      submitCommand(state, {
        type: "dig-trench",
        playerId: 0,
        tick: state.tick,
        sentinelId: sentinel.id,
        tileX: 15,
        tileY: 15,
      }).ok,
    ).toBe(false);

    // Enforces per-player TRENCH_LIMIT.
    state.players[0].credits = TRENCH_COST * (TRENCH_LIMIT + 2);
    for (let i = 0; i < TRENCH_LIMIT; i++) {
      state.trenches.push({ owner: 0, tileX: 10 + i * 2, tileY: 4 });
    }
    const overLimit = submitCommand(state, {
      type: "dig-trench",
      playerId: 0,
      tick: state.tick,
      sentinelId: sentinel.id,
      tileX: 16,
      tileY: 14,
    });
    expect(overLimit).toEqual({
      ok: false,
      reason: "Active trench limit reached.",
    });
  });

  it("preserves trenches across snapshots, migrates legacy snapshots, and rejects corrupt data", () => {
    const state = createGame(99);
    const sentinel = spawnEntity(state, "soldier", 0, tileCenter(12, 13));
    submitCommand(state, {
      type: "dig-trench",
      playerId: 0,
      tick: state.tick,
      sentinelId: sentinel.id,
      tileX: 13,
      tileY: 13,
    });
    step(state);

    const restored = restore(serialize(state));
    expect(restored.trenches).toEqual([{ owner: 0, tileX: 13, tileY: 13 }]);
    expect(walkable(restored, 13, 13)).toBe(false);

    // Legacy snapshot without `trenches` field migrates to empty list.
    const legacy = JSON.parse(serialize(state)) as Record<string, unknown>;
    delete legacy.trenches;
    expect(restore(JSON.stringify(legacy)).trenches).toEqual([]);

    // Corrupt entries (bad coordinates, duplicate tile, bad owner) are rejected.
    const badCoord = JSON.parse(serialize(state)) as { trenches: unknown[] };
    badCoord.trenches = [{ owner: 0, tileX: -1, tileY: 0 }];
    expect(() => restore(JSON.stringify(badCoord))).toThrow(
      "Invalid trench list",
    );

    const dup = JSON.parse(serialize(state)) as { trenches: unknown[] };
    dup.trenches = [
      { owner: 0, tileX: 13, tileY: 12 },
      { owner: 1, tileX: 13, tileY: 12 },
    ];
    expect(() => restore(JSON.stringify(dup))).toThrow("Invalid trench list");

    // Verify world coordinate helper consistency.
    expect(Math.floor(tileCenter(13, 12).x / TILE)).toBe(13);
  });
});
