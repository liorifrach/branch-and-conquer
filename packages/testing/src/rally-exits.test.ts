import { expect, it } from "vitest";
import { TILE } from "@bac/shared";
import { tileCenter } from "@bac/content";
import { createGame, headquarters, submitCommand } from "@bac/simulation";
import { advance } from "./index";

it.each([0, 1] as const)(
  "keeps HQ %s producing 30 recruits with a flag beside its exits",
  (owner) => {
    const state = createGame();
    const hq = headquarters(state, owner)!;
    const sign = owner === 0 ? 1 : -1;
    state.players[owner].credits = 100_000;
    expect(
      submitCommand(state, {
        type: "set-rally",
        tick: state.tick,
        playerId: owner,
        headquartersId: hq.id,
        destination: tileCenter(
          Math.floor(hq.x / TILE) + sign * 2,
          Math.floor(hq.y / TILE),
        ),
      }).ok,
    ).toBe(true);
    advance(state, 1);
    for (let i = 0; i < 30; i++) {
      submitCommand(state, {
        type: "produce",
        tick: state.tick,
        playerId: owner,
        kind: "soldier",
        headquartersId: hq.id,
      });
      advance(state, 100);
    }
    expect(state.players[owner].produced).toBe(30);
    expect(hq.queue).toHaveLength(0);
  },
);
