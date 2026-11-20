import { describe, expect, it } from "vitest";
import {
  BASE_BLAST_CHARGE_TICKS,
  BASE_BLAST_DAMAGE,
  BASE_BLAST_RADIUS,
  DEFINITIONS,
} from "@bac/content";
import {
  createGame,
  distance,
  headquarters,
  revealVision,
  spawnEntity,
  step,
  submitCommand,
  walkable,
} from "@bac/simulation";
import {
  baseBlastRetreat,
  REACTION_TICKS,
  SkirmishOpponent,
} from "@bac/computer-ai";
import { TILE, type Entity, type GameState, type PlayerId } from "@bac/shared";
import { advance } from "./index";

/**
 * Red besieges the blue headquarters: Sentinels and Tanks attacking it, a
 * Tank against its wall (the hardest escape), and one Sentinel ordered to
 * advance into the zone. Blue has no units, so only the blast hurts Red.
 */
function redSiege() {
  const state = createGame();
  const hq = headquarters(state, 0)!;
  state.entities = state.entities.filter(
    (e) => e.kind === "headquarters" || e.owner === 1,
  );
  const red = (kind: Entity["kind"], dx: number, dy: number) => {
    const unit = spawnEntity(state, kind, 1, { x: hq.x + dx, y: hq.y + dy });
    unit.order = { type: "attack", targetId: hq.id };
    return unit;
  };
  const sentinels = [
    red("soldier", 2 * TILE, 0),
    red("soldier", 2 * TILE, TILE),
    red("soldier", 0, BASE_BLAST_RADIUS - 300),
  ];
  const wallTank = red("tank", 0, 2 * TILE);
  const reinforcement = red("soldier", BASE_BLAST_RADIUS + 3 * TILE, 0);
  reinforcement.order = {
    type: "attack-move",
    destination: { x: hq.x, y: hq.y },
  };
  // The units were placed by hand: let them see the headquarters they attack.
  revealVision(state);
  return { state, hq, sentinels: [...sentinels, reinforcement], wallTank };
}

function startBlast(
  state: GameState,
  playerId: PlayerId,
  headquartersId: number,
) {
  expect(
    submitCommand(state, {
      type: "base-blast",
      playerId,
      tick: state.tick,
      headquartersId,
    }).ok,
  ).toBe(true);
}

describe("the opponent and the player's Base Blast", () => {
  it("notices the charge only after its reaction time", () => {
    const { state, hq, sentinels } = redSiege();
    startBlast(state, 0, hq.id);
    advance(state, REACTION_TICKS, [1]);
    // Not noticed yet: still attacking.
    expect(sentinels[0]!.order.type).toBe("attack");
    advance(state, 1, [1]);
    expect(sentinels[0]!.order.type).toBe("move");
  });

  it("hits everything inside the zone, even a Sentinel near its edge and a slow Tank, and spares a reinforcement outside it", () => {
    const { state, hq, sentinels, wallTank } = redSiege();
    const [near, nearToo, edge, reinforcement] = sentinels;
    startBlast(state, 0, hq.id);
    advance(state, BASE_BLAST_CHARGE_TICKS, [1]);
    expect(state.events.some((e) => e.type === "base-blast")).toBe(true);
    // With a nine-tile zone, nobody who started inside it gets out in the
    // 1.5 seconds left after the opponent notices the charge: the unit at the
    // edge first walked in to its firing range, so it is caught too.
    for (const unit of [near!, nearToo!, edge!])
      expect(state.entities.includes(unit), `${unit.id}`).toBe(false);
    // A reinforcement that began outside the zone and turned back is safe.
    expect(state.entities.includes(reinforcement!)).toBe(true);
    expect(reinforcement!.health).toBe(DEFINITIONS.soldier.health);
    expect(wallTank.health).toBe(DEFINITIONS.tank.health - BASE_BLAST_DAMAGE);
  });

  it("without the retreat, every Sentinel of the same siege dies (control)", () => {
    const { state, hq, sentinels } = redSiege();
    startBlast(state, 0, hq.id);
    advance(state, BASE_BLAST_CHARGE_TICKS);
    const inside = sentinels.filter(
      (unit) => distance(unit, hq) <= BASE_BLAST_RADIUS,
    );
    expect(inside.length).toBeGreaterThan(0);
    for (const unit of inside)
      expect(state.entities.includes(unit)).toBe(false);
  });

  it("orders nothing but retreats once it has noticed, until the blast has gone off", () => {
    const { state, hq } = redSiege();
    state.players[1].credits = 1000;
    const ai = new SkirmishOpponent();
    startBlast(state, 0, hq.id);
    const seen = new Set<string>();
    for (let tick = 0; tick < BASE_BLAST_CHARGE_TICKS + 60; tick++) {
      const commands = ai.commands(state, 1);
      const noticed = tick > REACTION_TICKS && tick < BASE_BLAST_CHARGE_TICKS;
      for (const command of commands) {
        if (noticed) expect(command.type, `tick ${tick}`).toBe("move");
        else seen.add(command.type);
        submitCommand(state, command);
      }
      step(state);
    }
    // Before noticing and after the blast it gives its usual orders again.
    expect(seen.has("produce")).toBe(true);
  });

  it("then sends its surviving fighters home until the next attack wave", () => {
    const { state, hq, sentinels } = redSiege();
    const home = headquarters(state, 1)!;
    startBlast(state, 0, hq.id);
    advance(state, BASE_BLAST_CHARGE_TICKS + 900, [1]);
    // Before the first wave (1:30) they wait in front of their base.
    expect(state.tick).toBeLessThan(1800);
    const survivors = sentinels.filter((unit) => state.entities.includes(unit));
    expect(survivors.length).toBeGreaterThan(0);
    for (const sentinel of survivors)
      expect(distance(sentinel, home), `${sentinel.id}`).toBeLessThan(6 * TILE);
    // At the wave the opponent sends the same survivors back at the base:
    // pressure returns. (The decision is checked, since group orders can
    // leave some units of a large group without a formation slot.)
    advance(state, 1800 - state.tick, [1]);
    const wave = new SkirmishOpponent()
      .commands(state, 1)
      .find((command) => command.type === "attack-move");
    expect(wave?.type).toBe("attack-move");
    if (wave?.type !== "attack-move") return;
    expect(wave.entityIds).toEqual(
      expect.arrayContaining(survivors.map((sentinel) => sentinel.id)),
    );
    expect(distance(wave.destination, hq)).toBeLessThan(TILE);
  });
});

/**
 * Eight Red Sentinels crowd together six and a half tiles east of the blue
 * headquarters, attacking it, with blue Turrets on the given tiles (offsets
 * from the headquarters). Blue fires its blast and the whole charge runs
 * through the normal tick path with the opponent deciding every tick; no
 * unit is moved by the test. Returns the crowd and how many survive.
 */
function crowdedExit(turrets: readonly (readonly [number, number])[]) {
  const state = createGame();
  const hq = headquarters(state, 0)!;
  state.entities = state.entities.filter(
    (e) => e.kind === "headquarters" || e.owner === 1,
  );
  const crowd = Array.from({ length: 8 }, (_, i) => {
    const unit = spawnEntity(state, "soldier", 1, {
      x: hq.x + 6.5 * TILE + (i % 2) * 200,
      y: hq.y + Math.floor(i / 2) * 200,
    });
    unit.order = { type: "attack", targetId: hq.id };
    return unit;
  });
  for (const [dx, dy] of turrets) {
    const turret = spawnEntity(state, "turret", 0, {
      x: hq.x + dx * TILE + TILE / 2,
      y: hq.y + dy * TILE + TILE / 2,
    });
    turret.nextAttack = Number.MAX_SAFE_INTEGER;
  }
  revealVision(state);
  const start = crowd.map((unit) => ({ x: unit.x, y: unit.y }));
  startBlast(state, 0, hq.id);
  advance(state, BASE_BLAST_CHARGE_TICKS, [1]);
  expect(state.events.some((e) => e.type === "base-blast")).toBe(true);
  return {
    crowd,
    start,
    survivors: crowd.filter((unit) => state.entities.includes(unit)).length,
  };
}

describe("a large siege the player cannot hold", () => {
  it("breaks it: every Sentinel is destroyed and the Tanks are hurt", () => {
    // 15 Sentinels and 3 Tanks spread 3 to 5 tiles around the headquarters,
    // as staged in the game when the issue's playtest found that, with a
    // 1.25 s reaction, all 18 escaped untouched.
    const state = createGame();
    const hq = headquarters(state, 0)!;
    state.entities = state.entities.filter(
      (e) => e.kind === "headquarters" || e.owner === 1,
    );
    const siege = Array.from({ length: 18 }, (_, i) => {
      const angle = -1.2 + (i / 17) * 2.4,
        reach = [3.2, 4, 4.8][i % 3]! * TILE;
      const unit = spawnEntity(state, i % 6 === 0 ? "tank" : "soldier", 1, {
        x: Math.round(hq.x + Math.cos(angle) * reach),
        y: Math.round(hq.y + Math.sin(angle) * reach),
      });
      unit.order = { type: "attack", targetId: hq.id };
      return unit;
    });
    revealVision(state);
    // The headquarters' health is not what this measures.
    hq.health = hq.maxHealth = 1e9;
    startBlast(state, 0, hq.id);
    advance(state, BASE_BLAST_CHARGE_TICKS, [1]);
    const destroyed = siege.filter((unit) => !state.entities.includes(unit)),
      tanks = siege.filter((unit) => unit.kind === "tank");
    // Measured with the opponent retreating after its reaction time: at 6.5
    // tiles 8 of the 15 Sentinels were destroyed, and from 7 tiles up (this
    // test uses 9) all 15 are. A radius that large is an army wipe on
    // purpose (#219): the Tanks live because they have more health.
    expect(destroyed.length).toBe(15);
    for (const tank of tanks)
      expect(tank.health, `${tank.id}`).toBe(
        DEFINITIONS.tank.health - BASE_BLAST_DAMAGE,
      );
  });
});

describe("a crowded or blocked way out of the zone", () => {
  it("leaves a besieging crowd no way out in time, open or walled in", () => {
    const open = crowdedExit([]);
    const walled = crowdedExit(
      [-2, -1, 0, 1, 2, 3].map((dy) => [8, dy] as const),
    );
    // Measured: at 6.5 tiles 4 of 8 got out in the open and none around the
    // wall. With a nine-tile zone the crowd first walks in to its firing
    // range during the opponent's reaction time, then has 1.5 seconds left,
    // so neither the open way nor the walled one saves anyone.
    expect(open.survivors).toBe(0);
    expect(walled.survivors).toBe(0);
  });

  it("turns the escape aside when the straight way out ends on a building", () => {
    const state = createGame();
    const hq = headquarters(state, 0)!;
    state.entities = state.entities.filter(
      (e) => e.kind === "headquarters" || e.owner === 1,
    );
    const unit = spawnEntity(state, "soldier", 1, {
      x: hq.x + 3 * TILE,
      y: hq.y,
    });
    // A Turret covers the straight escape point, nine tiles due east.
    const straight = { x: hq.x + 9 * TILE, y: hq.y };
    spawnEntity(state, "turret", 0, straight);
    const tile = (p: { x: number; y: number }) =>
      [Math.floor(p.x / TILE), Math.floor(p.y / TILE)] as const;
    expect(walkable(state, ...tile(straight))).toBe(false);
    startBlast(state, 0, hq.id);
    advance(state, REACTION_TICKS);
    const [order] = baseBlastRetreat(state, 1)!;
    expect(order?.type).toBe("move");
    if (order?.type !== "move") return;
    expect(walkable(state, ...tile(order.destination))).toBe(true);
    expect(distance(order.destination, hq)).toBeGreaterThanOrEqual(
      BASE_BLAST_RADIUS + 2 * TILE,
    );
    expect(order.entityIds).toEqual([unit.id]);
  });
});

/**
 * Blue besieges the red headquarters with `count` Sentinels inside its
 * zone; Red's headquarters has been hit to `share` of its health.
 */
function blueSiege(count: number, share: number) {
  const state = createGame();
  const hq = headquarters(state, 1)!;
  state.entities = state.entities.filter(
    (e) => e.kind === "headquarters" || e.owner === 1,
  );
  hq.health = Math.floor(hq.maxHealth * share);
  const blue = Array.from({ length: count }, (_, i) => {
    const unit = spawnEntity(state, "soldier", 0, {
      x: hq.x - 2 * TILE - i * 300,
      y: hq.y + i * 400,
    });
    unit.order = { type: "attack", targetId: hq.id };
    return unit;
  });
  return { state, hq, blue };
}

describe("the opponent's own Base Blast", () => {
  it("fires when its base is hit and besieged, and hurts the besiegers", () => {
    const { state, hq, blue } = blueSiege(3, 0.8);
    advance(state, 1, [1]);
    expect(state.baseBlasts).toEqual([
      { owner: 1, headquartersId: hq.id, startTick: 0 },
    ]);
    advance(state, BASE_BLAST_CHARGE_TICKS, [1]);
    // Blue did not retreat: every Sentinel inside is destroyed.
    for (const unit of blue) expect(state.entities.includes(unit)).toBe(false);
  });

  it("moves its own units out of its own zone while it charges", () => {
    const { state, hq } = blueSiege(3, 0.8);
    const guard = spawnEntity(state, "tank", 1, {
      x: hq.x,
      y: hq.y + 8 * TILE,
    });
    advance(state, BASE_BLAST_CHARGE_TICKS + 1, [1]);
    expect(guard.health).toBe(DEFINITIONS.tank.health);
    expect(distance(guard, hq)).toBeGreaterThan(BASE_BLAST_RADIUS);
  });

  it("waits while its base is healthy or only a few units are inside", () => {
    for (const [count, share] of [
      [3, 1],
      [2, 0.5],
    ] as const) {
      const { state } = blueSiege(count, share);
      advance(state, 200, [1]);
      expect(state.baseBlasts).toEqual([]);
    }
  });
});
