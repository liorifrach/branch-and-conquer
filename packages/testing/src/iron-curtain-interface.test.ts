import { describe, expect, it } from "vitest";
import { IRON_CURTAIN_COOLDOWN_TICKS, tileCenter } from "@bac/content";
import { TICKS_PER_SECOND } from "@bac/shared";
import { ironCurtainTicksLeft, observe, step } from "@bac/simulation";
import { EventFeed } from "../../../apps/web/src/game/event-feed";
import { describeOrder } from "../../../apps/web/src/ui/labels";
import { ironCurtainStatus } from "../../../apps/web/src/ui/iron-curtain-status";
import {
  OWNERS,
  curtain,
  emptyCurtainGame,
  other,
  place,
  run,
} from "./iron-curtain-helpers";

// What the interface tells about an Iron Curtain (#810): the button's
// recharge, the protected unit's label and the event feed, to both sides.

describe("the Iron Curtain in the interface (#810)", () => {
  it.each(OWNERS)(
    "shows Shield, then the recharge time rounded up, then Shield again (owner %i)",
    (owner) => {
      const state = emptyCurtainGame();
      expect(ironCurtainStatus(state, owner)).toBe("Shield");
      curtain(state, owner, 30, 20);
      step(state);
      expect(ironCurtainStatus(state, owner)).toBe("3:00");
      expect(ironCurtainStatus(state, other(owner))).toBe("Shield");
      run(state, IRON_CURTAIN_COOLDOWN_TICKS - 2);
      expect(ironCurtainStatus(state, owner)).toBe("0:01");
      step(state);
      expect(ironCurtainStatus(state, owner)).toBe("Shield");
    },
  );

  it.each(OWNERS)(
    "labels a protected unit with its seconds left, for both sides (owner %i)",
    (owner) => {
      const state = emptyCurtainGame();
      const unit = place(state, "tank", owner, tileCenter(30, 20));
      curtain(state, owner, 30, 20);
      step(state);
      const left = ironCurtainTicksLeft(state, owner);
      expect(left).toBeGreaterThan(0);
      const label = `Iron Curtain · ${Math.ceil(left / TICKS_PER_SECOND)}s · takes no damage`;
      expect(describeOrder(unit, state)).toBe(label);
      state.explored[other(owner)].fill(1);
      const seen = observe(state, other(owner));
      const theirs = seen.entities.find((e) => e.id === unit.id)!;
      expect(theirs.ironCurtain).toBe(true);
      expect(describeOrder(theirs, seen)).toBe(label);
    },
  );

  it("adds a feed line for each side's cast", () => {
    const state = emptyCurtainGame();
    const feed = new EventFeed();
    feed.record(observe(state, 0));
    curtain(state, 0, 30, 20);
    curtain(state, 1, 40, 20);
    step(state);
    feed.record(observe(state, 0));
    expect(feed.history().map((line) => line.text)).toEqual(
      expect.arrayContaining(["Iron Curtain cast", "Enemy Iron Curtain cast"]),
    );
  });
});
