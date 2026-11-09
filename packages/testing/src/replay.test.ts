import { describe, expect, it } from "vitest";
import {
  createGame,
  hashState,
  restore,
  serialize,
  submitCommand,
} from "@bac/simulation";
import { tileCenter } from "@bac/content";
import { advance } from "./index";
describe("replay scenarios", () => {
  it("replays identically and continues deterministically after snapshot restoration", () => {
    const first = createGame(55),
      second = createGame(55);
    const command = {
      type: "attack-move",
      playerId: 0,
      tick: 0,
      entityIds: [3, 4, 5],
      destination: tileCenter(19, 14),
    };
    submitCommand(first, command);
    submitCommand(second, command);
    advance(first, 1000, [1]);
    advance(second, 1000, [1]);
    expect(hashState(first)).toBe(hashState(second));
    const restored = restore(serialize(first));
    advance(first, 1200, [1]);
    advance(restored, 1200, [1]);
    expect(hashState(first)).toBe(hashState(restored));
  });
});
