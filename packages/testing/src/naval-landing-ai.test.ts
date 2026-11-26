import { expect, it } from "vitest";
import { NavalOpponent } from "@bac/computer-ai";
import {
  createGame,
  restore,
  serialize,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import { tileCenter } from "@bac/content";

it.each([0, 1] as const)(
  "player %i's naval opponent lands, establishes island income, and attacks the enemy coast legally",
  (owner) => {
    const state = createGame(653, undefined, "naval");
    state.difficulty = owner === 0 ? "normal" : "hard";
    state.players[owner].credits = 5000;
    const port = owner === 0 ? tileCenter(18, 20) : tileCenter(53, 27);
    spawnEntity(state, "port", owner, port);
    spawnEntity(
      state,
      "gunboat",
      owner,
      owner === 0 ? tileCenter(19, 24) : tileCenter(52, 23),
    );
    const ai = new NavalOpponent();
    let carried = false,
      islandIncome = false,
      landedEnemy = false;
    for (let i = 0; i < 4500 && state.outcome === "playing"; i++) {
      const commands = ai.commands(state, owner);
      for (const command of commands)
        expect(submitCommand(state, command)).toEqual({ ok: true });
      step(state);
      carried ||= state.entities.some(
        (e) => e.owner === owner && !!e.passengers?.length,
      );
      islandIncome ||= state.events.some(
        (e) =>
          e.type === "delivered" &&
          e.owner === owner &&
          e.receiverKind === "port",
      );
      landedEnemy ||= state.entities.some(
        (e) =>
          e.owner === owner &&
          e.kind === "soldier" &&
          (owner === 0 ? e.x > 53_000 : e.x < 19_000),
      );
      if (carried && islandIncome && landedEnemy) break;
    }
    expect(carried).toBe(true);
    expect(islandIncome).toBe(true);
    expect(landedEnemy).toBe(true);
    const resumed = restore(serialize(state));
    expect(ai.commands(resumed, owner)).toEqual(ai.commands(state, owner));
  },
);
