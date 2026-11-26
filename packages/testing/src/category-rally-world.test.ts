import { describe, expect, it } from "vitest";
import { step, submitCommand } from "@bac/simulation";
import { TILE } from "@bac/shared";
import { match, setRally } from "./category-rally-helpers";

// Per-category rally points (#544) in the rest of the game.

describe("building on a category's rally point (#544)", () => {
  it("is refused like building on the default rally point", () => {
    const { state, infantry } = match(0);
    setRally(state, 0, infantry, "infantry");
    step(state);
    expect(
      submitCommand(state, {
        type: "build",
        playerId: 0,
        tick: state.tick,
        buildingKind: "turret",
        tileX: Math.floor(infantry.x / TILE),
        tileY: Math.floor(infantry.y / TILE),
      }),
    ).toEqual({
      ok: false,
      reason: "Move the rally point before building here.",
    });
  });
});
