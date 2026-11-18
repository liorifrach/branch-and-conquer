import { describe, expect, it } from "vitest";
import { BASE_BLAST_CHARGE_TICKS, BASE_BLAST_RADIUS } from "@bac/content";
import {
  createGame,
  distance,
  headquarters,
  spawnEntity,
  submitCommand,
} from "@bac/simulation";
import { TILE, type Entity, type GameState } from "@bac/shared";
import { advance } from "./index";

/**
 * Red besieges the blue headquarters: units inside the zone attacking it,
 * one at the edge and one outside ordered to advance into it. Blue has no
 * units, so only the blast can hurt Red.
 */
function siege() {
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
  const besiegers = [
    red("soldier", 2 * TILE, 0),
    red("soldier", 2 * TILE, TILE),
    red("tank", 3 * TILE, -TILE),
    red("tank", 2500, 2000),
    red("soldier", 0, BASE_BLAST_RADIUS - 300),
    // The hardest escape: a Tank against the headquarters' wall.
    red("tank", 0, 2 * TILE),
  ];
  const reinforcement = red("soldier", BASE_BLAST_RADIUS + 3 * TILE, 0);
  reinforcement.order = {
    type: "attack-move",
    destination: { x: hq.x, y: hq.y },
  };
  return { state, hq, besiegers, reinforcement };
}

function startBlast(state: GameState, headquartersId: number) {
  expect(
    submitCommand(state, {
      type: "base-blast",
      playerId: 0,
      tick: state.tick,
      headquartersId,
    }).ok,
  ).toBe(true);
}

describe("the computer opponent and an enemy Base Blast", () => {
  it("gets every unit out of the zone before it detonates", () => {
    const { state, hq, besiegers, reinforcement } = siege();
    const red = [...besiegers, reinforcement];
    startBlast(state, hq.id);
    // One tick before the detonation every Red unit is out of the zone and
    // none is heading back in.
    advance(state, BASE_BLAST_CHARGE_TICKS - 1, [1]);
    for (const unit of red) {
      expect(distance(unit, hq), `unit ${unit.id}`).toBeGreaterThan(
        BASE_BLAST_RADIUS,
      );
      // Still leaving, or already stopped outside: never heading back in.
      const order = unit.order;
      expect(["move", "idle"]).toContain(order.type);
      if (order.type === "move")
        expect(distance(order.destination, hq)).toBeGreaterThan(
          BASE_BLAST_RADIUS,
        );
    }
    const health = red.map((unit) => unit.health);
    advance(state, 1, [1]);
    expect(state.events.some((e) => e.type === "base-blast")).toBe(true);
    expect(red.map((unit) => unit.health)).toEqual(health);
    expect(red.every((unit) => state.entities.includes(unit))).toBe(true);
  });

  it("without the retreat, the same siege is hit (control)", () => {
    const { state, hq, besiegers } = siege();
    startBlast(state, hq.id);
    advance(state, BASE_BLAST_CHARGE_TICKS);
    const survivors = besiegers.filter((unit) => state.entities.includes(unit));
    // Every Sentinel dies and every Tank is hurt.
    expect(survivors.every((unit) => unit.kind === "tank")).toBe(true);
    for (const tank of survivors) expect(tank.health).toBeLessThan(450);
  });

  it("pauses its other orders during the charge and resumes after it", () => {
    const { state, hq } = siege();
    const redHq = headquarters(state, 1)!;
    state.players[1].credits = 1000;
    startBlast(state, hq.id);
    // The blast starts during the first step; Red may still order once then.
    advance(state, 1, [1]);
    const orders = state.nextProductionId;
    // No new production while it is busy getting out of the zone.
    advance(state, BASE_BLAST_CHARGE_TICKS - 2, [1]);
    expect(state.nextProductionId).toBe(orders);
    // After the detonation the next decision tick produces again.
    advance(state, 41, [1]);
    expect(state.nextProductionId).toBeGreaterThan(orders);
    expect(redHq.queue.length).toBeGreaterThan(0);
  });
});
