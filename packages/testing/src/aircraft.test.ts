import { describe, expect, it } from "vitest";
import {
  AIRSTRIKE_COST,
  airstrikeDuration,
  DEFINITIONS,
  MINE_DAMAGE,
  tileCenter,
} from "@bac/content";
import { TILE, type Entity, type GameState } from "@bac/shared";
import {
  canTarget,
  createGame,
  distance,
  hashState,
  headquarters,
  placementCheck,
  restore,
  serialize,
  spawnEntity,
  step,
  submitCommand,
  walkable,
} from "@bac/simulation";
import { advance } from "./index";

/** A battlefield with only the two headquarters, for isolated scenarios. */
function emptyGame(): GameState {
  const s = createGame();
  s.entities = s.entities.filter((e) => e.kind === "headquarters");
  return s;
}

const idle = (e: Entity): Entity => {
  e.order = { type: "idle" };
  return e;
};

const move = (s: GameState, entity: Entity, x: number, y: number) =>
  submitCommand(s, {
    type: "move",
    playerId: entity.owner,
    tick: s.tick,
    entityIds: [entity.id],
    destination: tileCenter(x, y),
  });

const attack = (s: GameState, entity: Entity, target: Entity) =>
  submitCommand(s, {
    type: "attack",
    playerId: entity.owner,
    tick: s.tick,
    entityIds: [entity.id],
    targetId: target.id,
  });

const AIRCRAFT = DEFINITIONS.aircraft;

describe("aircraft definition", () => {
  it("is a fragile, fast, dearer raider that flies and hits only the ground", () => {
    expect(AIRCRAFT.layer).toBe("air");
    expect(AIRCRAFT.targets).toEqual(["ground"]);
    expect(AIRCRAFT.speed).toBeGreaterThan(DEFINITIONS.soldier.speed);
    expect(AIRCRAFT.health).toBeLessThan(DEFINITIONS.soldier.health);
    expect(AIRCRAFT.cost).toBeGreaterThan(DEFINITIONS.soldier.cost);
  });
});

describe("aircraft movement", () => {
  it("flies straight onto a rock tile, while a Sentinel stops on open ground", () => {
    const s = emptyGame();
    const plane = spawnEntity(s, "aircraft", 0, tileCenter(12, 11));
    const sentinel = spawnEntity(s, "soldier", 0, tileCenter(12, 13));
    idle(plane);
    idle(sentinel);
    expect(walkable(s, 17, 11)).toBe(false);
    expect(move(s, plane, 17, 11).ok).toBe(true);
    expect(move(s, sentinel, 17, 11).ok).toBe(true);
    step(s);
    // The aircraft keeps the rock tile as its goal; the Sentinel's is moved.
    expect(plane.order).toEqual({
      type: "move",
      destination: tileCenter(17, 11),
    });
    expect(sentinel.order.type).toBe("move");
    if (sentinel.order.type === "move")
      expect(
        walkable(
          s,
          Math.floor(sentinel.order.destination.x / TILE),
          Math.floor(sentinel.order.destination.y / TILE),
        ),
      ).toBe(true);
    advance(s, 40);
    expect(plane.order.type).toBe("idle");
    expect(distance(plane, tileCenter(17, 11))).toBeLessThan(160);
  });

  it("holds a straight line over a building and keeps no path", () => {
    const s = emptyGame();
    const plane = idle(spawnEntity(s, "aircraft", 0, tileCenter(12, 11)));
    spawnEntity(s, "turret", 0, tileCenter(14, 11));
    expect(move(s, plane, 17, 11).ok).toBe(true);
    for (let i = 0; i < 30; i++) {
      step(s);
      expect(plane.y).toBe(tileCenter(12, 11).y);
      expect(plane.path).toEqual([]);
    }
  });

  it("neither blocks nor is blocked by ground units", () => {
    const s = emptyGame();
    const plane = idle(spawnEntity(s, "aircraft", 0, tileCenter(12, 12)));
    const sentinel = idle(spawnEntity(s, "soldier", 0, tileCenter(10, 12)));
    // The plane hovers exactly where the Sentinel is sent.
    expect(move(s, sentinel, 12, 12).ok).toBe(true);
    advance(s, 60);
    expect(distance(sentinel, tileCenter(12, 12))).toBeLessThan(160);
    // And an order through ground units is not delayed by them.
    const other = idle(spawnEntity(s, "soldier", 0, tileCenter(14, 12)));
    other.x = plane.x;
    other.y = plane.y;
    expect(move(s, plane, 16, 12).ok).toBe(true);
    advance(s, 30);
    expect(distance(plane, tileCenter(16, 12))).toBeLessThan(160);
  });

  it("never leaves the battlefield", () => {
    const s = emptyGame();
    const plane = idle(spawnEntity(s, "aircraft", 0, tileCenter(2, 2)));
    expect(
      submitCommand(s, {
        type: "move",
        playerId: 0,
        tick: s.tick,
        entityIds: [plane.id],
        destination: {
          x: s.map.width * TILE - 1,
          y: s.map.height * TILE - 1,
        },
      }).ok,
    ).toBe(true);
    for (let i = 0; i < 400; i++) {
      step(s);
      expect(plane.x).toBeGreaterThanOrEqual(0);
      expect(plane.y).toBeGreaterThanOrEqual(0);
      expect(plane.x).toBeLessThan(s.map.width * TILE);
      expect(plane.y).toBeLessThan(s.map.height * TILE);
    }
  });

  it("lifts off from the exit tile even when a unit stands on it", () => {
    const s = emptyGame();
    s.players[0].credits = 1000;
    const hq = headquarters(s, 0)!;
    const exit = tileCenter(
      Math.floor(hq.x / TILE) + 2,
      Math.floor(hq.y / TILE),
    );
    const blocker = idle(spawnEntity(s, "soldier", 0, exit));
    expect(
      submitCommand(s, {
        type: "produce",
        playerId: 0,
        tick: s.tick,
        headquartersId: hq.id,
        kind: "aircraft",
      }).ok,
    ).toBe(true);
    advance(s, AIRCRAFT.buildTicks + 2);
    const plane = s.entities.find((e) => e.kind === "aircraft")!;
    expect(plane).toBeDefined();
    expect(blocker.health).toBeGreaterThan(0);
    // It spawned at the exit tile and has since moved at most a few ticks.
    expect(distance(plane, exit)).toBeLessThan(AIRCRAFT.speed * 4);
  });
});

describe("targeting rules", () => {
  it("declares which weapons can hit which layer", () => {
    const air = { kind: "aircraft" } as const;
    const ground = { kind: "soldier" } as const;
    expect(canTarget({ kind: "soldier" }, air)).toBe(true);
    expect(canTarget({ kind: "turret" }, air)).toBe(true);
    expect(canTarget({ kind: "sniper-tower" }, air)).toBe(false);
    expect(canTarget({ kind: "sniper-tower" }, ground)).toBe(true);
    expect(canTarget(air, air)).toBe(false);
    expect(canTarget(air, ground)).toBe(true);
    expect(canTarget(air, { kind: "turret" })).toBe(true);
    expect(canTarget(air, { kind: "headquarters" })).toBe(true);
  });

  it("lets a Sentinel and a Turret shoot an aircraft, but not a Sniper Tower", () => {
    for (const [kind, shot] of [
      ["soldier", true],
      ["turret", true],
      ["sniper-tower", false],
    ] as const) {
      const s = emptyGame();
      const plane = idle(spawnEntity(s, "aircraft", 1, tileCenter(12, 12)));
      // The aircraft has no ground target here, so only the defender fires.
      spawnEntity(s, kind, 0, tileCenter(10, 12));
      advance(s, 100);
      expect(plane.health < plane.maxHealth, kind).toBe(shot);
    }
  });

  it("lets an aircraft damage ground units and buildings but not another aircraft", () => {
    const s = emptyGame();
    const sentinel = idle(spawnEntity(s, "soldier", 1, tileCenter(10, 12)));
    spawnEntity(s, "aircraft", 0, tileCenter(12, 12));
    advance(s, 40);
    expect(sentinel.health).toBeLessThan(sentinel.maxHealth);

    const t = emptyGame();
    const turret = spawnEntity(t, "turret", 1, tileCenter(10, 12));
    // The Turret shoots back, so keep the plane alive to see it work.
    const raider = spawnEntity(t, "aircraft", 0, tileCenter(12, 12));
    raider.maxHealth = raider.health = 100000;
    advance(t, 40);
    expect(turret.health).toBeLessThan(turret.maxHealth);

    const u = emptyGame();
    const a = spawnEntity(u, "aircraft", 0, tileCenter(12, 12));
    const b = spawnEntity(u, "aircraft", 1, tileCenter(13, 12));
    advance(u, 100);
    expect(a.health).toBe(a.maxHealth);
    expect(b.health).toBe(b.maxHealth);
  });

  it("refuses an attack order a unit's weapon cannot carry out", () => {
    const s = emptyGame();
    const a = idle(spawnEntity(s, "aircraft", 0, tileCenter(12, 12)));
    const b = idle(spawnEntity(s, "aircraft", 1, tileCenter(20, 12)));
    const before = hashState(s);
    const result = attack(s, a, b);
    expect(result.ok).toBe(false);
    expect(hashState(s)).toBe(before);
    const sentinel = idle(spawnEntity(s, "soldier", 0, tileCenter(10, 12)));
    expect(attack(s, sentinel, b).ok).toBe(true);
    expect(attack(s, a, sentinel).ok).toBe(false);
  });
});

describe("ground-only effects", () => {
  it("does not trigger mines on an aircraft", () => {
    const s = emptyGame();
    s.mines.push({ owner: 0, tileX: 12, tileY: 12 });
    const plane = idle(spawnEntity(s, "aircraft", 1, tileCenter(12, 12)));
    advance(s, 5);
    expect(s.mines).toHaveLength(1);
    expect(plane.health).toBe(plane.maxHealth);
    // Control: a ground unit on the same tile does trigger it.
    const sentinel = idle(spawnEntity(s, "soldier", 1, tileCenter(12, 12)));
    step(s);
    expect(s.mines).toHaveLength(0);
    expect(sentinel.health).toBe(sentinel.maxHealth - MINE_DAMAGE);
  });

  it("is not hit by airstrikes that hit a ground unit on the same tile", () => {
    const s = emptyGame();
    s.players[0].credits = AIRSTRIKE_COST;
    const plane = idle(spawnEntity(s, "aircraft", 1, tileCenter(12, 12)));
    const harvester = idle(spawnEntity(s, "harvester", 1, tileCenter(12, 12)));
    expect(
      submitCommand(s, {
        type: "airstrike",
        playerId: 0,
        tick: s.tick,
        headquartersId: headquarters(s, 0)!.id,
        tileX: 12,
        tileY: 12,
      }).ok,
    ).toBe(true);
    advance(s, airstrikeDuration(s.map.width) + 5);
    expect(harvester.health).toBeLessThan(harvester.maxHealth);
    expect(plane.health).toBe(plane.maxHealth);
  });

  it("does not block a building site that a ground unit would block", () => {
    const s = emptyGame();
    s.players[0].credits = 1000;
    const hq = headquarters(s, 0)!;
    const tileX = Math.floor(hq.x / TILE) + 4;
    const tileY = Math.floor(hq.y / TILE) + 3;
    const check = () => placementCheck(s, 0, "turret", tileX, tileY);
    expect(check().ok).toBe(true);
    // A plane overhead does not make the site unavailable...
    const plane = idle(spawnEntity(s, "aircraft", 0, tileCenter(tileX, tileY)));
    expect(check().ok).toBe(true);
    // ...but a ground unit on the same tile does.
    s.entities = s.entities.filter((e) => e.id !== plane.id);
    idle(spawnEntity(s, "soldier", 0, tileCenter(tileX, tileY)));
    expect(check().ok).toBe(false);
  });
});

describe("raid and escort", () => {
  it("kills an undefended Harvester", () => {
    const s = emptyGame();
    const harvester = idle(spawnEntity(s, "harvester", 1, tileCenter(20, 12)));
    const plane = idle(spawnEntity(s, "aircraft", 0, tileCenter(14, 12)));
    expect(attack(s, plane, harvester).ok).toBe(true);
    advance(s, 500);
    expect(s.entities.some((e) => e.id === harvester.id)).toBe(false);
    expect(s.entities.some((e) => e.id === plane.id)).toBe(true);
  });

  it("is shot down by an escorted Harvester's guards before the Harvester dies", () => {
    const s = emptyGame();
    const harvester = idle(spawnEntity(s, "harvester", 1, tileCenter(20, 12)));
    idle(spawnEntity(s, "soldier", 1, tileCenter(19, 12)));
    idle(spawnEntity(s, "soldier", 1, tileCenter(21, 12)));
    const plane = idle(spawnEntity(s, "aircraft", 0, tileCenter(14, 12)));
    expect(attack(s, plane, harvester).ok).toBe(true);
    advance(s, 500);
    expect(s.entities.some((e) => e.id === plane.id)).toBe(false);
    expect(s.entities.some((e) => e.id === harvester.id)).toBe(true);
  });
});

describe("ground units and a flyer", () => {
  const attackMove = (s: GameState, entity: Entity, x: number, y: number) =>
    submitCommand(s, {
      type: "attack-move",
      playerId: entity.owner,
      tick: s.tick,
      entityIds: [entity.id],
      destination: tileCenter(x, y),
    });

  it("does not leave its route to chase an aircraft out of weapon range", () => {
    const s = emptyGame();
    const sentinel = idle(spawnEntity(s, "soldier", 0, tileCenter(10, 12)));
    // 5 tiles away: inside an attack-move's acquire range, outside the rifle's.
    const plane = idle(spawnEntity(s, "aircraft", 1, tileCenter(10, 7)));
    expect(attackMove(s, sentinel, 14, 12).ok).toBe(true);
    advance(s, 100);
    expect(sentinel.order.type).toBe("idle");
    expect(distance(sentinel, tileCenter(14, 12))).toBeLessThan(160);
    expect(plane.health).toBe(plane.maxHealth);
  });

  it("still chases an aircraft it was explicitly ordered to attack", () => {
    const s = emptyGame();
    const sentinel = idle(spawnEntity(s, "soldier", 0, tileCenter(10, 12)));
    const plane = idle(spawnEntity(s, "aircraft", 1, tileCenter(10, 7)));
    const before = distance(sentinel, plane);
    expect(attack(s, sentinel, plane).ok).toBe(true);
    advance(s, 20);
    expect(distance(sentinel, plane)).toBeLessThan(before - 1000);
  });

  it("shoots an aircraft that comes into range while holding its position", () => {
    const s = emptyGame();
    const sentinel = idle(spawnEntity(s, "soldier", 0, tileCenter(10, 12)));
    const start = { x: sentinel.x, y: sentinel.y };
    const plane = idle(spawnEntity(s, "aircraft", 1, tileCenter(12, 12)));
    advance(s, 20);
    expect(plane.health).toBeLessThan(plane.maxHealth);
    expect(distance(sentinel, start)).toBe(0);
  });
});

describe("snapshots and replay", () => {
  it("continues identically from a snapshot taken mid-flight", () => {
    const s = createGame();
    s.players[0].credits = 1000;
    submitCommand(s, {
      type: "produce",
      playerId: 0,
      tick: 0,
      headquartersId: headquarters(s, 0)!.id,
      kind: "aircraft",
    });
    advance(s, AIRCRAFT.buildTicks + 20, [1]);
    const plane = s.entities.find((e) => e.kind === "aircraft")!;
    move(s, plane, 17, 11);
    advance(s, 10, [1]);
    const copy = restore(serialize(s));
    advance(s, 200, [1]);
    advance(copy, 200, [1]);
    expect(hashState(copy)).toBe(hashState(s));
  });
});
