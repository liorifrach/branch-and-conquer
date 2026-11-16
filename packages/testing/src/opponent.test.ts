import { describe, expect, it } from "vitest";
import { tileCenter } from "@bac/content";
import {
  createGame,
  headquarters,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import {
  MAX_AI_TURRETS,
  RAID_SQUAD_SIZE,
  SkirmishOpponent,
} from "@bac/computer-ai";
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
          (e) => e.owner === 0 && e.kind === "soldier",
        );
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
                : "soldier",
          });
        if (army.length >= 25) offensive = true;
        if (offensive && state.tick % 100 === 0) {
          const target = headquarters(state, 1)!;
          submitCommand(state, {
            type: "attack-move",
            playerId: 0,
            tick: state.tick,
            entityIds: army.map((e) => e.id),
            destination: { x: target.x - 3500, y: target.y },
          });
        }
      }
      step(state);
    }
    expect(state.outcome).toBe("blue");
    expect(state.players[0].gathered).toBeGreaterThan(3000);
  });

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

  it("normal difficulty keeps existing rules without building turrets or early raids", () => {
    const state = createGame();
    const normal = new SkirmishOpponent("normal");
    spawnEntity(state, "harvester", 0, tileCenter(7, 10));
    for (let i = 0; i < 1780; i++) {
      for (const command of normal.commands(state, 1)) {
        expect(command.type).not.toBe("build");
        expect(command.type).not.toBe("attack");
        submitCommand(state, command);
      }
      step(state);
    }
    expect(
      state.entities.filter((e) => e.owner === 1 && e.kind === "turret"),
    ).toHaveLength(0);
  });

  it("hard difficulty builds defensive turrets and raids harvesters then pivots to the base", () => {
    const state = createGame();
    const hard = new SkirmishOpponent("hard");
    // Give the player a second harvester so the Hard AI targets harvesters first.
    const extraHarvester = spawnEntity(state, "harvester", 0, tileCenter(8, 9));
    let sawHarvesterRaid = false;
    let sawBasePivot = false;

    for (let i = 0; i < 2400 && state.outcome === "playing"; i++) {
      const commands = hard.commands(state, 1);
      for (const command of commands) {
        const res = submitCommand(state, command);
        expect(res.ok).toBe(true);
        if (command.type === "attack") {
          const playerHarvesters = state.entities.filter(
            (e) => e.owner === 0 && e.kind === "harvester" && e.health > 0,
          );
          if (
            playerHarvesters.length > 1 &&
            playerHarvesters.some((h) => h.id === command.targetId) &&
            command.entityIds.length === RAID_SQUAD_SIZE
          ) {
            sawHarvesterRaid = true;
          }
          const playerHq = headquarters(state, 0);
          if (
            playerHarvesters.length <= 1 &&
            playerHq &&
            command.targetId === playerHq.id
          ) {
            sawBasePivot = true;
          }
        }
      }
      // Once the first 6-sentinel harvester raid is underway, remove the second
      // harvester to verify raiders immediately pivot to the player's base.
      if (sawHarvesterRaid && extraHarvester.health > 0 && state.tick >= 700) {
        extraHarvester.health = 0;
      }
      step(state);
    }

    const aiTurrets = state.entities.filter(
      (e) => e.owner === 1 && e.kind === "turret",
    );
    expect(aiTurrets.length).toBeGreaterThanOrEqual(1);
    expect(aiTurrets.length).toBeLessThanOrEqual(MAX_AI_TURRETS);
    expect(sawHarvesterRaid).toBe(true);
    expect(sawBasePivot).toBe(true);
  });

  it("hard difficulty raids the player base directly when the player has at most one harvester", () => {
    const state = createGame();
    const hard = new SkirmishOpponent("hard");
    const playerHq = headquarters(state, 0)!;
    let sawBaseSquadRaid = false;

    for (let i = 0; i < 1200 && state.outcome === "playing"; i++) {
      for (const command of hard.commands(state, 1)) {
        const res = submitCommand(state, command);
        expect(res.ok).toBe(true);
        if (
          command.type === "attack" &&
          command.targetId === playerHq.id &&
          command.entityIds.length === RAID_SQUAD_SIZE
        ) {
          sawBaseSquadRaid = true;
        }
      }
      step(state);
    }

    expect(sawBaseSquadRaid).toBe(true);
  });
});
