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
} from "@bac/simulation";
import { REACTION_TICKS, SkirmishOpponent } from "@bac/computer-ai";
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

  it("gets fast units out in time, but a slow Tank at the wall is hit", () => {
    const { state, hq, sentinels, wallTank } = redSiege();
    startBlast(state, 0, hq.id);
    advance(state, BASE_BLAST_CHARGE_TICKS, [1]);
    expect(state.events.some((e) => e.type === "base-blast")).toBe(true);
    for (const sentinel of sentinels) {
      expect(state.entities.includes(sentinel), `${sentinel.id}`).toBe(true);
      expect(sentinel.health).toBe(DEFINITIONS.soldier.health);
    }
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
    for (const sentinel of sentinels)
      expect(distance(sentinel, home), `${sentinel.id}`).toBeLessThan(6 * TILE);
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
      y: hq.y + 3 * TILE,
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
