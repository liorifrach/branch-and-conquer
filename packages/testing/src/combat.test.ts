import { describe, expect, it } from "vitest";
import {
  createGame,
  headquarters,
  serialize,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import { DEFINITIONS, tileCenter } from "@bac/content";
import { advance } from "./index";
describe("combat scenarios", () => {
  it("uses a Shielded Sentinel shield before health and carries overflow into health", () => {
    const state = createGame();
    state.entities = state.entities.filter((e) => e.kind === "headquarters");
    const attacker = spawnEntity(state, "soldier", 0, tileCenter(10, 10));
    const defender = spawnEntity(
      state,
      "shielded-sentinel",
      1,
      tileCenter(12, 10),
    );
    attacker.order = { type: "attack", targetId: defender.id };
    step(state);
    expect(defender.shield).toBe(100 - DEFINITIONS.soldier.damage);
    expect(defender.health).toBe(defender.maxHealth);
    defender.shield = 5;
    attacker.nextAttack = state.tick;
    step(state);
    expect(defender.shield).toBe(0);
    expect(defender.health).toBe(defender.maxHealth - 8);
  });

  it("honors combat range, cooldown, destruction, and enemy-only targeting", () => {
    const state = createGame();
    state.entities = state.entities.filter((e) => e.kind === "headquarters");
    const attacker = spawnEntity(state, "soldier", 0, tileCenter(10, 10));
    const defender = spawnEntity(state, "harvester", 1, tileCenter(14, 10));
    defender.order = { type: "idle" };
    step(state);
    expect(defender.health).toBe(defender.maxHealth);
    submitCommand(state, {
      type: "attack",
      playerId: 0,
      tick: state.tick,
      entityIds: [attacker.id],
      targetId: defender.id,
    });
    advance(state, 30);
    expect(defender.health).toBeLessThan(defender.maxHealth);
    const after = defender.health;
    const remaining = attacker.nextAttack - state.tick;
    advance(state, Math.max(0, remaining));
    expect(defender.health).toBe(after);
    step(state);
    expect(defender.health).toBe(after - DEFINITIONS.soldier.damage);
    advance(state, 400);
    expect(state.entities.some((e) => e.id === defender.id)).toBe(false);
  });

  it.each(["blue", "red", "draw"] as const)(
    "ends with %s and freezes the finished simulation",
    (outcome) => {
      const state = createGame();
      if (outcome !== "red") headquarters(state, 1)!.health = 0;
      if (outcome !== "blue") headquarters(state, 0)!.health = 0;
      step(state);
      expect(state.outcome).toBe(outcome);
      const before = serialize(state);
      advance(state, 100);
      expect(serialize(state)).toBe(before);
      const fresh = createGame();
      expect(fresh.tick).toBe(0);
      expect(fresh.outcome).toBe("playing");
      expect(fresh.players[0].credits).toBe(360);
    },
  );
});
