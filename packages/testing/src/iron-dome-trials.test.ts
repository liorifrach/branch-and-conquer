import { describe, expect, it } from "vitest";
import { tileCenter } from "@bac/content";
import type { Entity, GameState } from "@bac/shared";
import { createGame, spawnEntity, step, submitCommand } from "@bac/simulation";
import { exploreAll } from "./explore";

/**
 * Headless trials of what one Iron Dome changes for a raid. They are fixtures
 * that record how the first-guess numbers (200 damage, 6 tiles, 300 credits,
 * 250 health) behave in a few set-ups. They are not tuned balance and not a
 * player test: the opponent does not build Iron Domes or Aircraft, so nothing
 * here says how a match plays out. The layout is the one in aircraft.test.ts:
 * the Harvester stands on tile 20 of a row and the raiders start six tiles
 * west of it. The numbers quoted in the comments are ticks (20 per second) and
 * health points measured on this revision, so a balance change should update
 * them deliberately.
 */

function emptyGame(): GameState {
  const s = exploreAll(createGame());
  s.entities = s.entities.filter((e) => e.kind === "headquarters");
  return s;
}

const idle = (e: Entity): Entity => {
  e.order = { type: "idle" };
  return e;
};

const alive = (s: GameState, id: number) =>
  s.entities.some((e) => e.id === id && e.health > 0);

interface AirRaid {
  harvesterLost: number;
  harvesterDestroyed: boolean;
  raiders: { diedAt: number | null; firstShotAt: number | null }[];
}

/** `raiders` red-side Aircraft attack a Harvester that `defend` protects. */
function airRaid(
  defend: (s: GameState) => void,
  raiders = 1,
  ticks = 700,
): AirRaid {
  const s = emptyGame();
  const harvester = idle(spawnEntity(s, "harvester", 1, tileCenter(20, 12)));
  defend(s);
  const planes = Array.from({ length: raiders }, (_, i) => {
    const plane = idle(
      spawnEntity(s, "aircraft", 0, tileCenter(14, 12 + i - (raiders >> 1))),
    );
    expect(
      submitCommand(s, {
        type: "attack",
        playerId: 0,
        tick: s.tick,
        entityIds: [plane.id],
        targetId: harvester.id,
      }).ok,
    ).toBe(true);
    return plane;
  });
  const result: AirRaid = {
    harvesterLost: 0,
    harvesterDestroyed: false,
    raiders: planes.map(() => ({ diedAt: null, firstShotAt: null })),
  };
  for (let t = 0; t < ticks; t++) {
    step(s);
    for (const e of s.events) {
      const i = planes.findIndex((p) => p.id === e.entityId);
      if (
        e.type === "shot" &&
        i >= 0 &&
        result.raiders[i]!.firstShotAt === null
      )
        result.raiders[i]!.firstShotAt = e.tick;
    }
    planes.forEach((p, i) => {
      if (result.raiders[i]!.diedAt === null && !alive(s, p.id))
        result.raiders[i]!.diedAt = s.tick;
    });
  }
  const left = s.entities.find((e) => e.id === harvester.id);
  result.harvesterDestroyed = !left;
  result.harvesterLost = harvester.maxHealth - (left?.health ?? 0);
  return result;
}

const place = (
  s: GameState,
  kind: "iron-dome" | "turret" | "soldier",
  x: number,
  y = 12,
) => idle(spawnEntity(s, kind, 1, tileCenter(x, y)));

describe("one raider against a Harvester", () => {
  const undefended = airRaid(() => {});

  it("kills an undefended Harvester (destroyed at tick 344), the raider's first shot at tick 19", () => {
    expect(undefended.harvesterDestroyed).toBe(true);
    expect(undefended.raiders[0]!.diedAt).toBeNull();
    expect(undefended.raiders[0]!.firstShotAt).toBe(19);
  });

  it("is beaten by two Sentinels or by a Turret, but only after it has fired", () => {
    for (const defend of [
      (s: GameState) => {
        place(s, "soldier", 19);
        place(s, "soldier", 21);
      },
      (s: GameState) => {
        place(s, "turret", 21);
      },
    ]) {
      const raid = airRaid(defend);
      const [raider] = raid.raiders;
      // Dies at tick 102 (Sentinels) or 88 (Turret), after firing at 19: the
      // Harvester loses 70 or 60 of its 280 health.
      expect(raider!.diedAt).not.toBeNull();
      expect(raider!.firstShotAt).not.toBeNull();
      expect(raider!.diedAt!).toBeGreaterThan(raider!.firstShotAt!);
      expect(raid.harvesterLost).toBeGreaterThan(0);
      expect(raid.harvesterDestroyed).toBe(false);
    }
  });

  it("is destroyed by one Iron Dome before it fires, with no damage to the Harvester", () => {
    const raid = airRaid((s) => {
      place(s, "iron-dome", 21);
    });
    const [raider] = raid.raiders;
    // Dies at tick 6; an undefended raider first fires at tick 19, so the dome
    // acts 13 ticks (0.65 s) before the first shot would have been fired.
    expect(raider!.firstShotAt).toBeNull();
    expect(raider!.diedAt).not.toBeNull();
    expect(raider!.diedAt!).toBeLessThan(undefended.raiders[0]!.firstShotAt!);
    expect(raid.harvesterLost).toBe(0);
  });
});

describe("a group of raiders arriving together", () => {
  it("destroys the Harvester when a Turret guards it, but not when one Iron Dome does", () => {
    // Three raiders: the Turret loses the Harvester (destroyed at tick 140),
    // while one dome loses 60 of 280 health and all three raiders die by 66.
    const turret = airRaid((s) => place(s, "turret", 21), 3);
    const dome = airRaid((s) => place(s, "iron-dome", 21), 3);
    expect(turret.harvesterDestroyed).toBe(true);
    expect(dome.harvesterDestroyed).toBe(false);
    expect(dome.raiders.every((r) => r.diedAt !== null)).toBe(true);
    expect(dome.harvesterLost).toBeLessThan(turret.harvesterLost);
  });

  it("is overwhelmed by enough of them: five raiders (1100 credits) leave the Harvester at 60 health", () => {
    // Counterplay by numbers: the dome fires once every 30 ticks, so a larger
    // group gets shots off before it has killed them all. It still destroys
    // every raider (the last at tick 126) and the Harvester survives.
    const raid = airRaid((s) => place(s, "iron-dome", 21), 5);
    expect(raid.raiders.every((r) => r.diedAt !== null)).toBe(true);
    expect(raid.harvesterDestroyed).toBe(false);
    expect(raid.harvesterLost).toBeGreaterThan(150);
  });

  it("is blunted further by a second dome: three raiders deal 20 damage instead of 60", () => {
    const one = airRaid((s) => place(s, "iron-dome", 21), 3);
    const two = airRaid((s) => {
      place(s, "iron-dome", 21, 12);
      place(s, "iron-dome", 21, 13);
    }, 3);
    expect(two.harvesterLost).toBeLessThan(one.harvesterLost);
  });
});

describe("a ground raid on the dome", () => {
  /** Four Sentinels attack-move onto tile 20 against a defended building. */
  function groundRaid(defend: (s: GameState) => Entity, ticks = 1200) {
    const s = emptyGame();
    const target = defend(s);
    const raiders = [11, 12, 13, 14].map((y) => {
      const sentinel = idle(spawnEntity(s, "soldier", 0, tileCenter(12, y)));
      expect(
        submitCommand(s, {
          type: "attack-move",
          playerId: 0,
          tick: s.tick,
          entityIds: [sentinel.id],
          destination: tileCenter(20, 12),
        }).ok,
      ).toBe(true);
      return sentinel;
    });
    let targetDestroyedAt: number | null = null;
    for (let t = 0; t < ticks; t++) {
      step(s);
      if (targetDestroyedAt === null && !alive(s, target.id))
        targetDestroyedAt = s.tick;
    }
    return {
      targetDestroyedAt,
      raidersLost: raiders.filter((r) => !alive(s, r.id)).length,
    };
  }

  it("removes a lone dome in about seven seconds without losing a Sentinel", () => {
    // Four Sentinels (360 credits) destroy the dome (300 credits) at tick 147.
    const raid = groundRaid((s) => place(s, "iron-dome", 20));
    expect(raid.targetDestroyedAt).not.toBeNull();
    expect(raid.raidersLost).toBe(0);
  });

  it("still falls to the same raid with a Turret in front, where two Turrets hold", () => {
    // A dome behind a Turret falls at tick 306 and the raid loses one Sentinel.
    // Two Turrets destroy all four Sentinels and one survives.
    const guardedDome = groundRaid((s) => {
      const dome = place(s, "iron-dome", 21);
      place(s, "turret", 19);
      return dome;
    });
    const twoTurrets = groundRaid((s) => {
      const back = place(s, "turret", 21);
      place(s, "turret", 19);
      return back;
    });
    expect(guardedDome.targetDestroyedAt).not.toBeNull();
    expect(twoTurrets.targetDestroyedAt).toBeNull();
    expect(twoTurrets.raidersLost).toBe(4);
  });
});
