import { describe, expect, it } from "vitest";
import { DEFINITIONS, tileCenter, validateDefinitions } from "@bac/content";
import {
  TICKS_PER_SECOND,
  TILE,
  type Entity,
  type EntityKind,
  type GameState,
} from "@bac/shared";
import {
  createGame,
  hashState,
  observe,
  restore,
  serialize,
  shotDamage,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import { resolveWrecks } from "../../simulation/src/systems/crashes";
import { exploreAll } from "./explore";

/** Rockets with splash, the crash and its falling wreck (#328). */
const HELI = DEFINITIONS.aircraft;
const SPLASH = HELI.splash!;
const CRASH = HELI.crash!;

function emptyGame(): GameState {
  const s = exploreAll(createGame());
  s.entities = s.entities.filter((e) => e.kind === "headquarters");
  return s;
}

function place(
  s: GameState,
  kind: EntityKind,
  owner: 0 | 1,
  x: number,
  y: number,
): Entity {
  const e = spawnEntity(s, kind, owner, tileCenter(x, y));
  e.order = { type: "idle" };
  return e;
}

const attack = (s: GameState, attacker: Entity, target: Entity) =>
  submitCommand(s, {
    type: "attack",
    playerId: attacker.owner,
    tick: s.tick,
    entityIds: [attacker.id],
    targetId: target.id,
  });

/** Steps until `heli` has fired once, and returns the tick it fired on. */
function untilFirstShot(s: GameState, heli: Entity): number {
  for (let i = 0; i < 400; i++) {
    step(s);
    const shot = s.events.find(
      (e) => e.type === "shot" && e.entityId === heli.id,
    );
    if (shot) return shot.tick;
  }
  throw new Error("the helicopter never fired");
}

describe("rocket splash", () => {
  it("hits the target and its nearest enemy neighbors, for a share of a direct shot", () => {
    const s = emptyGame();
    const target = place(s, "harvester", 1, 20, 12);
    // Four Sentinels next to the target: only the configured number are hit.
    const neighbors = [
      place(s, "soldier", 1, 21, 12),
      place(s, "soldier", 1, 19, 12),
      place(s, "soldier", 1, 20, 13),
      place(s, "soldier", 1, 20, 11),
    ];
    // Out of the splash radius.
    const far = place(s, "soldier", 1, 23, 12);
    const heli = place(s, "aircraft", 0, 16, 12);
    expect(attack(s, heli, target).ok).toBe(true);
    const tick = untilFirstShot(s, heli);
    const direct = shotDamage(s, heli, neighbors[0]!);
    const splash = Math.floor((direct * SPLASH.percent + 50) / 100);
    const hit = neighbors.filter((n) => n.health < n.maxHealth);
    expect(hit).toHaveLength(SPLASH.maxTargets);
    for (const n of hit) expect(n.maxHealth - n.health).toBe(splash);
    expect(far.health).toBe(far.maxHealth);
    expect(target.maxHealth - target.health).toBe(shotDamage(s, heli, target));
    expect(
      s.events.filter((e) => e.type === "splash-hit" && e.tick === tick),
    ).toHaveLength(SPLASH.maxTargets);
  });

  it("never hits the attacker's own units, or a flyer over the target", () => {
    const s = emptyGame();
    const target = place(s, "harvester", 1, 20, 12);
    const friend = place(s, "soldier", 0, 21, 12);
    const enemyFlyer = place(s, "aircraft", 1, 20, 13);
    enemyFlyer.maxHealth = enemyFlyer.health = 100000;
    // Hold its fire, or its own rockets would hit the friendly Sentinel.
    enemyFlyer.nextAttack = Number.MAX_SAFE_INTEGER;
    const heli = place(s, "aircraft", 0, 16, 12);
    expect(attack(s, heli, target).ok).toBe(true);
    untilFirstShot(s, heli);
    expect(friend.health).toBe(friend.maxHealth);
    expect(enemyFlyer.health).toBe(enemyFlyer.maxHealth);
  });

  it("leaves weapons without a splash rule hitting only their target", () => {
    const s = emptyGame();
    const target = place(s, "harvester", 1, 20, 12);
    const neighbor = place(s, "soldier", 1, 21, 12);
    const tank = place(s, "tank", 0, 17, 12);
    expect(attack(s, tank, target).ok).toBe(true);
    for (let i = 0; i < 100; i++) step(s);
    expect(target.health).toBeLessThan(target.maxHealth);
    // The Sentinel fires back at the Tank, but nothing splashes onto it.
    expect(s.events.some((e) => e.type === "splash-hit")).toBe(false);
    expect(neighbor.health).toBe(neighbor.maxHealth);
  });
});

/** A helicopter over (20, 12), shot down on the next tick. */
function shotDown() {
  const s = emptyGame();
  const heli = place(s, "aircraft", 0, 20, 12);
  const under = place(s, "harvester", 0, 20, 12);
  const enemy = place(s, "tank", 1, 21, 12);
  const outside = place(s, "soldier", 1, 23, 12);
  const flyer = place(s, "anti-tank-drone", 1, 20, 13);
  // Keep the Tank from shooting and the helicopter from being shot, so only
  // the wreck deals damage.
  enemy.nextAttack = outside.nextAttack = Number.MAX_SAFE_INTEGER;
  heli.nextAttack = Number.MAX_SAFE_INTEGER;
  heli.health = 0;
  step(s);
  return { s, heli, under, enemy, outside, flyer };
}

describe("crash and falling wreck", () => {
  it("leaves a wreck that lands a fixed time after the helicopter is destroyed", () => {
    const { s, heli } = shotDown();
    expect(s.entities.some((e) => e.id === heli.id)).toBe(false);
    expect(s.wrecks).toHaveLength(1);
    const wreck = s.wrecks[0]!;
    expect(wreck.owner).toBe(0);
    expect(wreck.landTick - wreck.startTick).toBe(CRASH.ticks);
    expect(CRASH.ticks).toBeLessThanOrEqual(2 * TICKS_PER_SECOND);
  });

  it("damages every ground entity of either side under it when it lands, and nothing else", () => {
    const { s, under, enemy, outside, flyer } = shotDown();
    const landTick = s.wrecks[0]!.landTick;
    while (s.tick < landTick) {
      step(s);
      // Nothing is damaged while it falls.
      expect(under.health).toBe(under.maxHealth);
    }
    step(s);
    expect(s.wrecks).toHaveLength(0);
    // Flat damage, friend or foe.
    expect(under.maxHealth - under.health).toBe(CRASH.damage);
    expect(enemy.maxHealth - enemy.health).toBe(CRASH.damage);
    expect(outside.health).toBe(outside.maxHealth);
    expect(flyer.health).toBe(flyer.maxHealth);
    expect(s.events.filter((e) => e.type === "wreck-impact")).toHaveLength(1);
  });

  it("does not hurt an underground traveller beneath it, as for the Base Blast", () => {
    const { s } = shotDown();
    const surface = place(s, "soldier", 0, 20, 12);
    const underground = place(s, "soldier", 0, 20, 12);
    // Tunnel transit is maintained elsewhere; here only the wreck's rule runs.
    underground.tunnel = { id: 1, entry: 0, progress: 0 };
    const landTick = s.wrecks[0]!.landTick;
    s.tick = landTick;
    resolveWrecks(s);
    expect(surface.maxHealth - surface.health).toBe(CRASH.damage);
    expect(underground.health).toBe(underground.maxHealth);
  });

  it("removes what the wreck destroys on the tick it lands", () => {
    const { s, enemy } = shotDown();
    enemy.health = 1;
    const landTick = s.wrecks[0]!.landTick;
    while (s.tick <= landTick) step(s);
    expect(s.entities.some((e) => e.id === enemy.id)).toBe(false);
  });

  it("keeps the wreck's radius within a tile and a half of where it fell", () => {
    expect(CRASH.tileRadius * TILE).toBeLessThanOrEqual(1.5 * TILE);
  });

  it("continues identically from a snapshot taken while the wreck falls", () => {
    const { s } = shotDown();
    for (let i = 0; i < CRASH.ticks / 2; i++) step(s);
    expect(s.wrecks).toHaveLength(1);
    const copy = restore(serialize(s));
    for (let i = 0; i < CRASH.ticks; i++) {
      step(s);
      step(copy);
    }
    expect(hashState(copy)).toBe(hashState(s));
  });

  it("restores an older snapshot without a wreck list", () => {
    const s = createGame();
    const old = JSON.parse(serialize(s)) as Record<string, unknown>;
    delete old.wrecks;
    expect(restore(JSON.stringify(old)).wrecks).toEqual([]);
  });

  it("lands each wreck once: it is keyed by the destroyed unit's id", () => {
    const { s, heli } = shotDown();
    expect(s.wrecks[0]!.id).toBe(heli.id);
  });

  describe("restoring a snapshot with a falling wreck", () => {
    /** A snapshot taken mid-fall, with its wreck list replaced. */
    const withWrecks = (
      change: (wrecks: unknown[], state: GameState) => void,
    ) => {
      const { s } = shotDown();
      for (let i = 0; i < CRASH.ticks / 2; i++) step(s);
      const raw = JSON.parse(serialize(s)) as GameState & { wrecks: unknown[] };
      change(raw.wrecks, raw);
      return JSON.stringify(raw);
    };
    const wreck = (wrecks: unknown[]) => wrecks[0] as Record<string, unknown>;

    it("accepts the wreck this simulation made", () => {
      expect(restore(withWrecks(() => {})).wrecks).toHaveLength(1);
    });

    it("rejects a fall that starts before the match began", () => {
      // The genuine wreck starts at tick 0, lands at 30 and is saved at 16:
      // moving both ends back by one keeps the fall's length, keeps it started
      // before the snapshot and still falling, so only the start bound rejects it.
      const genuine = wreck(JSON.parse(withWrecks(() => {})).wrecks);
      expect([genuine.startTick, genuine.landTick]).toEqual([0, CRASH.ticks]);
      expect(() =>
        restore(
          withWrecks((w) => {
            wreck(w).startTick = -1;
            wreck(w).landTick = CRASH.ticks - 1;
          }),
        ),
      ).toThrow("Invalid falling wrecks");
    });

    it("rejects a missing or malformed entry instead of failing on a later tick", () => {
      for (const bad of [null, 7, "wreck", []])
        expect(
          () => restore(withWrecks((w) => w.splice(0, 1, bad))),
          String(bad),
        ).toThrow("Invalid falling wrecks");
    });

    it("rejects a duplicated wreck, which would deal its landing damage twice", () => {
      expect(() => restore(withWrecks((w) => w.push({ ...wreck(w) })))).toThrow(
        "Invalid falling wrecks",
      );
    });

    it("rejects a wreck that could not have been made or has already landed", () => {
      const cases: [
        string,
        (w: Record<string, unknown>, s: GameState) => void,
      ][] = [
        ["a kind without a crash rule", (w) => (w.kind = "tank")],
        ["an unknown kind", (w) => (w.kind = "spaceship")],
        ["a living entity's id", (w, s) => (w.id = s.entities[0]!.id)],
        ["an id not yet assigned", (w, s) => (w.id = s.nextId)],
        ["an owner that is not a player", (w) => (w.owner = 2)],
        ["a position off the battlefield", (w) => (w.x = -1)],
        ["a fractional position", (w) => (w.y = 100.5)],
        [
          "a fall of the wrong length",
          (w) => (w.landTick = Number(w.landTick) + 1),
        ],
        [
          "a fall that has already landed",
          (w, s) => {
            w.landTick = s.tick - 1;
            w.startTick = s.tick - 1 - CRASH.ticks;
          },
        ],
        [
          "a fall that starts in the future",
          (w, s) => {
            w.startTick = s.tick;
            w.landTick = s.tick + CRASH.ticks;
          },
        ],
        ["a facing that is not a number", (w) => (w.facing = null)],
      ];
      for (const [name, change] of cases)
        expect(
          () => restore(withWrecks((w, s) => change(wreck(w), s))),
          name,
        ).toThrow("Invalid falling wrecks");
    });
  });

  it("hides an enemy wreck that falls on ground the player has not explored", () => {
    const { s } = shotDown();
    expect(observe(s, 1).wrecks).toHaveLength(1);
    s.explored[1] = s.explored[1].map(() => 0);
    expect(observe(s, 1).wrecks).toHaveLength(0);
    expect(observe(s, 0).wrecks).toHaveLength(1);
  });
});

/**
 * The balance trial requested on #167, for the numbers chosen on #328: one
 * helicopter ordered to attack a Harvester, against each defense standing next
 * to it. The helicopter's range is just short of a Tank's.
 */
function raid(defenders: [EntityKind, number, number][]) {
  const s = emptyGame();
  const harvester = place(s, "harvester", 1, 24, 24);
  defenders.forEach(([kind, x, y]) => place(s, kind, 1, x, y));
  const heli = place(s, "aircraft", 0, 16, 24);
  expect(attack(s, heli, harvester).ok).toBe(true);
  for (let i = 0; i < 60 * TICKS_PER_SECOND; i++) step(s);
  return {
    harvesterAlive: s.entities.some((e) => e.id === harvester.id),
    heliAlive: s.entities.some((e) => e.id === heli.id),
  };
}

describe("balance trial: a lone raid on a Harvester", () => {
  it("kills an unprotected Harvester and survives", () => {
    expect(raid([])).toEqual({ harvesterAlive: false, heliAlive: true });
  });

  it("is not stopped by Sentinels or Tanks, which cannot shoot air (#328, #429)", () => {
    expect(
      raid([
        ["soldier", 23, 23],
        ["soldier", 25, 23],
        ["soldier", 23, 25],
        ["soldier", 25, 25],
      ]),
    ).toEqual({ harvesterAlive: false, heliAlive: true });
    expect(
      raid([
        ["tank", 24, 23],
        ["tank", 24, 25],
      ]),
    ).toEqual({ harvesterAlive: false, heliAlive: true });
  });

  it("is shot down by one Turret after it kills the Harvester", () => {
    expect(raid([["turret", 24, 26]])).toEqual({
      harvesterAlive: false,
      heliAlive: false,
    });
  });

  it("is shot down by a Flak Truck escort before it kills the Harvester (#429)", () => {
    expect(raid([["flak-truck", 24, 23]])).toEqual({
      harvesterAlive: true,
      heliAlive: false,
    });
  });
});

describe("content validation of the splash and crash rules", () => {
  const withHeli = (changes: Record<string, unknown>) => ({
    ...DEFINITIONS,
    aircraft: { ...HELI, ...changes },
  });

  it("accepts the released definitions", () => {
    expect(() => validateDefinitions(DEFINITIONS)).not.toThrow();
  });

  it("rejects a splash or crash rule that is not made of positive integers", () => {
    for (const splash of [
      { ...SPLASH, percent: 0 },
      { ...SPLASH, percent: 101 },
      { ...SPLASH, tileRadius: -1 },
      { ...SPLASH, maxTargets: 1.5 },
    ])
      expect(() => validateDefinitions(withHeli({ splash }))).toThrow(
        "Invalid aircraft.splash",
      );
    for (const crash of [
      { ...CRASH, ticks: 0 },
      { ...CRASH, damage: -60 },
      { ...CRASH, tileRadius: Number.NaN },
    ])
      expect(() => validateDefinitions(withHeli({ crash }))).toThrow(
        "Invalid aircraft.crash",
      );
  });

  it("rejects a splash on an unarmed piece and a crash on a building", () => {
    expect(() =>
      validateDefinitions({
        ...DEFINITIONS,
        harvester: { ...DEFINITIONS.harvester, splash: SPLASH },
      }),
    ).toThrow("Invalid harvester.splash");
    expect(() =>
      validateDefinitions({
        ...DEFINITIONS,
        turret: { ...DEFINITIONS.turret, crash: CRASH },
      }),
    ).toThrow("Invalid turret.crash");
  });
});
