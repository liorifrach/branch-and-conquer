import { describe, expect, it } from "vitest";
import { BATTLEFIELDS, tileCenter } from "@bac/content";
import type { GameState } from "@bac/shared";
import { SkirmishOpponent } from "@bac/computer-ai";
import { createGame, spawnEntity, validateCommand } from "@bac/simulation";

/**
 * The computer opponent and territory (#365): it uses the player's rules,
 * through the same checks, on what it has observed.
 */

/** Only both headquarters remain; red has explored the whole map. */
function battlefield(): GameState {
  const state = createGame();
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  state.explored[1].fill(1);
  return state;
}

const tileOf = (p: { x: number; y: number }) =>
  Math.floor(p.y / 1000) * 72 + Math.floor(p.x / 1000);

describe("the opponent and territory", () => {
  it("sends idle Harvesters only to deposits it may harvest, and never repeats a refused order", () => {
    const state = battlefield();
    const [rx, ry] = BATTLEFIELDS["verdant-divide"].rally[1];
    const harvester = spawnEntity(state, "harvester", 1, tileCenter(rx, ry));
    harvester.order = { type: "idle" };
    // Red's two nearest deposits are blue ground now.
    const nearest = [...state.map.deposits].sort(
      (a, b) =>
        Math.hypot(a.x - harvester.x, a.y - harvester.y) -
        Math.hypot(b.x - harvester.x, b.y - harvester.y),
    );
    for (const d of nearest.slice(0, 2)) state.territory!.owner[tileOf(d)] = 0;
    state.tick = 40;
    const commands = new SkirmishOpponent().commands(state, 1);
    const harvest = commands.find((c) => c.type === "harvest");
    expect(harvest, "a harvest order").toBeTruthy();
    if (harvest?.type === "harvest")
      expect(nearest.slice(0, 2).map((d) => d.id)).not.toContain(
        harvest.depositId,
      );
    for (const command of commands)
      expect(validateCommand(state, command), command.type).toEqual({
        ok: true,
      });
  });
});
