import { describe, expect, it } from "vitest";
import {
  createGame,
  distance,
  headquarters,
  step,
  submitCommand,
} from "@bac/simulation";
import { SkirmishOpponent } from "@bac/computer-ai";
describe("opponent scenarios", () => {
  it("a player can win by expanding the economy, defending, and assembling an assault", () => {
    const state = createGame(),
      opponent = new SkirmishOpponent();
    let offensive = false;
    for (let i = 0; i < 18000 && state.outcome === "playing"; i++) {
      for (const command of opponent.commands(state, 1))
        submitCommand(state, command);
      if (state.tick % 20 === 0) {
        const hq = headquarters(state, 0)!;
        const army = state.entities.filter(
          (e) => e.owner === 0 && (e.kind === "soldier" || e.kind === "tank"),
        );
        const tanks = army.filter((e) => e.kind === "tank");
        const harvesters = state.entities.filter(
          (e) => e.owner === 0 && e.kind === "harvester",
        );
        if (hq.queue.length < 2)
          submitCommand(state, {
            type: "produce",
            playerId: 0,
            tick: state.tick,
            headquartersId: hq.id,
            kind:
              harvesters.length +
                hq.queue.filter((p) => p.kind === "harvester").length <
              3
                ? "harvester"
                : tanks.length +
                      hq.queue.filter((p) => p.kind === "tank").length <
                    2
                  ? "tank"
                  : "soldier",
          });
        if (army.length >= 24) offensive = true;
        const threat = state.entities.find(
          (e) => e.owner === 1 && distance(e, hq) < 6500,
        );
        if (offensive && state.tick % 100 === 0) {
          const target = headquarters(state, 1)!;
          submitCommand(state, {
            type: "attack-move",
            playerId: 0,
            tick: state.tick,
            entityIds: army.map((e) => e.id),
            destination: { x: target.x - 3500, y: target.y },
          });
        } else if (!offensive && threat) {
          const idle = army.filter((e) => e.order.type === "idle");
          if (idle.length)
            submitCommand(state, {
              type: "attack",
              playerId: 0,
              tick: state.tick,
              entityIds: idle.map((e) => e.id),
              targetId: threat.id,
            });
        }
      }
      step(state);
    }
    expect(state.outcome).toBe("blue");
    expect(state.players[0].gathered).toBeGreaterThan(3000);
  }, 30000);

  it("can finish a complete headless skirmish through normal orders", () => {
    const state = createGame();
    // A deterministic player builds an assault, then targets the opposing base.
    const ai = new SkirmishOpponent();
    for (let i = 0; i < 18000 && state.outcome === "playing"; i++) {
      for (const owner of [0, 1] as const)
        for (const command of ai.commands(state, owner))
          submitCommand(state, command);
      if (state.tick % 600 === 0 && state.tick > 2400) {
        const soldiers = state.entities
          .filter((e) => e.owner === 0 && e.kind === "soldier")
          .map((e) => e.id);
        const enemy = headquarters(state, 1);
        if (enemy && soldiers.length)
          submitCommand(state, {
            type: "attack",
            tick: state.tick,
            playerId: 0,
            entityIds: soldiers,
            targetId: enemy.id,
          });
      }
      step(state);
    }
    expect(state.outcome).not.toBe("playing");
    expect(state.tick).toBeGreaterThan(1800);
  }, 30000);
});
