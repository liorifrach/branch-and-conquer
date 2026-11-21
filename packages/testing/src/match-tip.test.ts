import { describe, expect, it } from "vitest";
import {
  createGame,
  hashState,
  headquarters,
  restore,
  serialize,
  step,
  submitCommand,
} from "@bac/simulation";
import { SkirmishOpponent } from "@bac/computer-ai";
import type { GameState, PlayerState } from "@bac/shared";
import {
  ECONOMY_GAP_RATIO,
  LOSSES_MIN,
  LOSSES_RATIO,
  matchTip,
  PRODUCTION_GAP_MIN,
  PRODUCTION_GAP_RATIO,
  UNSPENT_CREDITS_MIN,
} from "../../../apps/web/src/ui/match-tip";
import { advance } from "./index";

type Counters = Record<"credits" | "gathered" | "produced" | "lost", number>;
const ZERO: Counters = { credits: 0, gathered: 0, produced: 0, lost: 0 };

/**
 * The same formatting as the tip and the summary table (the runtime's
 * locale), so expected texts hold on a machine with any locale.
 */
const fmt = (value: number) => value.toLocaleString();

type Outcome = GameState["outcome"];

/**
 * A fresh match whose final counters and outcome are set directly: the tip
 * reads only `players` and `outcome`, so each rule and threshold edge can be
 * staged exactly. Counters that are not given are zero; the outcome defaults
 * to a defeat.
 */
function finished(
  you: Partial<Counters>,
  red: Partial<Counters>,
  outcome: Outcome = "red",
): GameState {
  const state = createGame();
  Object.assign(state.players[0], ZERO, you);
  Object.assign(state.players[1], ZERO, red);
  state.outcome = outcome;
  return state;
}

const ruleOf = (
  you: Partial<Counters>,
  red: Partial<Counters>,
  outcome?: Outcome,
) => matchTip(finished(you, red, outcome))?.rule ?? null;

/** Rule 2's condition, restated here to guard the outcome fixtures. */
const outProduced = (you: PlayerState, red: PlayerState) =>
  red.produced >= PRODUCTION_GAP_RATIO * you.produced &&
  red.produced - you.produced >= PRODUCTION_GAP_MIN;

/**
 * Blue follows a fixed plan with legal commands against the skirmish
 * opponent until the match ends: first `harvesters` extra Harvesters, then a
 * Sentinel whenever one can be paid for. With `attackEvery`, every Sentinel
 * is sent to attack-move onto Red's headquarters at that interval.
 */
function scriptedMatch(harvesters: number, attackEvery?: number): GameState {
  const state = createGame();
  const opponent = new SkirmishOpponent();
  const blueHq = headquarters(state, 0)!.id;
  const redHq = headquarters(state, 1)!;
  const target = { x: redHq.x, y: redHq.y };
  let ordered = 0;
  while (state.outcome === "playing" && state.tick < 18000) {
    if (state.tick % 20 === 0) {
      const kind = ordered < harvesters ? "harvester" : "soldier";
      const result = submitCommand(state, {
        type: "produce",
        playerId: 0,
        kind,
        headquartersId: blueHq,
        tick: state.tick,
      });
      if (result.ok && kind === "harvester") ordered++;
    }
    if (attackEvery && state.tick % attackEvery === 0) {
      const ids = state.entities
        .filter((e) => e.owner === 0 && e.kind === "soldier")
        .map((e) => e.id);
      if (ids.length)
        submitCommand(state, {
          type: "attack-move",
          playerId: 0,
          entityIds: ids,
          destination: target,
          tick: state.tick,
        });
    }
    for (const command of opponent.commands(state, 1))
      submitCommand(state, command);
    step(state);
  }
  return state;
}

describe("match tip", () => {
  it("uses the agreed thresholds", () => {
    expect(UNSPENT_CREDITS_MIN).toBe(1000);
    expect(PRODUCTION_GAP_RATIO).toBe(2);
    expect(PRODUCTION_GAP_MIN).toBe(5);
    expect(ECONOMY_GAP_RATIO).toBe(1.5);
    expect(LOSSES_RATIO).toBe(2);
    expect(LOSSES_MIN).toBe(5);
  });

  it("returns null when no rule applies", () => {
    // Nothing happened at all: 0 vs 0 is not an economy gap.
    expect(matchTip(finished({}, {}))).toBeNull();
    // An even match just below every threshold.
    expect(
      matchTip(
        finished(
          { credits: 999, gathered: 1000, produced: 10, lost: 4 },
          { gathered: 1499, produced: 19, lost: 2 },
        ),
      ),
    ).toBeNull();
  });

  it("rule 1: unspent credits only together with a production gap", () => {
    expect(
      matchTip(finished({ credits: 12345, produced: 4 }, { produced: 9 })),
    ).toEqual({
      rule: "unspent-credits",
      text: `Next match, turn banked credits into units: you ended with ${fmt(12345)} credits while Red produced 9 units to your 4.`,
    });
    const gap = [{ produced: 0 }, { produced: PRODUCTION_GAP_MIN }] as const;
    expect(ruleOf({ ...gap[0], credits: UNSPENT_CREDITS_MIN }, gap[1])).toBe(
      "unspent-credits",
    );
    expect(
      ruleOf({ ...gap[0], credits: UNSPENT_CREDITS_MIN - 1 }, gap[1]),
    ).toBe("production-gap");
    // A large balance without a production gap may be an intended reserve.
    expect(ruleOf({ credits: 50000, produced: 10 }, { produced: 10 })).toBe(
      null,
    );
    expect(ruleOf({ credits: 50000, produced: 5 }, { produced: 9 })).toBe(null);
    expect(ruleOf({ credits: 5000, gathered: 1000 }, { gathered: 1500 })).toBe(
      "economy-gap",
    );
  });

  it("rule 2: production gap needs both the ratio and the difference", () => {
    expect(matchTip(finished({ produced: 4 }, { produced: 9 }))).toEqual({
      rule: "production-gap",
      text: "Next match, keep your headquarters producing: Red produced 9 units to your 4.",
    });
    // Ratio met, difference one short.
    expect(ruleOf({ produced: 4 }, { produced: 8 })).toBeNull();
    // Difference met, ratio one short.
    expect(ruleOf({ produced: 5 }, { produced: 9 })).toBeNull();
    // Both edges exactly met.
    expect(ruleOf({ produced: 5 }, { produced: 10 })).toBe("production-gap");
    expect(ruleOf({ produced: 0 }, { produced: PRODUCTION_GAP_MIN })).toBe(
      "production-gap",
    );
    expect(
      ruleOf({ produced: 0 }, { produced: PRODUCTION_GAP_MIN - 1 }),
    ).toBeNull();
  });

  it("rule 3: economy gap at 1.5 times Blue's income", () => {
    expect(matchTip(finished({ gathered: 2000 }, { gathered: 3000 }))).toEqual({
      rule: "economy-gap",
      text: `Next match, train extra Harvesters early: Red gathered ${fmt(3000)} credits to your ${fmt(2000)}.`,
    });
    expect(ruleOf({ gathered: 1000 }, { gathered: 1500 })).toBe("economy-gap");
    expect(ruleOf({ gathered: 1000 }, { gathered: 1499 })).toBeNull();
    // Blue gathered nothing while Red did.
    expect(ruleOf({ gathered: 0 }, { gathered: 50 })).toBe("economy-gap");
    expect(ruleOf({ gathered: 0 }, { gathered: 0 })).toBeNull();
  });

  it("rule 3 does not apply to a victory; the other rules still do", () => {
    const economy = [{ gathered: 1000 }, { gathered: 3000 }] as const;
    expect(ruleOf(...economy, "red")).toBe("economy-gap");
    expect(ruleOf(...economy, "draw")).toBe("economy-gap");
    expect(ruleOf(...economy, "blue")).toBeNull();
    // A victory with an economy gap falls through to the next rule.
    expect(
      ruleOf({ ...economy[0], lost: 6 }, { ...economy[1], lost: 3 }, "blue"),
    ).toBe("losses");
    expect(ruleOf({ credits: 1000 }, { produced: 5 }, "blue")).toBe(
      "unspent-credits",
    );
    expect(ruleOf({}, { produced: 5 }, "blue")).toBe("production-gap");
    expect(ruleOf({ lost: 5 }, {}, "blue")).toBe("losses");
  });

  it("rule 4: losses need both the ratio and the minimum", () => {
    expect(matchTip(finished({ lost: 10 }, { lost: 3 }))).toEqual({
      rule: "losses",
      text: "Next match, attack in groups and pull damaged units back: you lost 10 units and buildings to Red's 3.",
    });
    expect(ruleOf({ lost: LOSSES_MIN }, { lost: 2 })).toBe("losses");
    // Minimum met, ratio one short.
    expect(ruleOf({ lost: LOSSES_MIN }, { lost: 3 })).toBeNull();
    // Ratio met, minimum one short.
    expect(ruleOf({ lost: LOSSES_MIN - 1 }, { lost: 0 })).toBeNull();
  });

  it("applies the rules in priority order, first match wins", () => {
    const you = { credits: 1000, gathered: 1000, produced: 0, lost: 5 };
    const red = { gathered: 1500, produced: 5, lost: 0 };
    expect(ruleOf(you, red)).toBe("unspent-credits");
    expect(ruleOf({ ...you, credits: 0 }, red)).toBe("production-gap");
    expect(ruleOf(you, { ...red, produced: 0 })).toBe("economy-gap");
    expect(ruleOf(you, { ...red, produced: 0, gathered: 0 })).toBe("losses");
  });

  it("every tip is an action for the next match, never a verdict", () => {
    const tips = [
      finished({ credits: 1000 }, { produced: 5 }),
      finished({}, { produced: 5 }),
      finished({}, { gathered: 1 }),
      finished({ lost: 5 }, {}),
    ].map((state) => matchTip(state)!);
    expect(tips.map((tip) => tip.rule)).toEqual([
      "unspent-credits",
      "production-gap",
      "economy-gap",
      "losses",
    ]);
    for (const { text } of tips) {
      expect(text).toMatch(/^Next match, [a-z]/);
      expect(text).not.toMatch(/\b(should have|failed|bad|poor|mistake)\b/i);
    }
  });

  it("fast victory: no tip for a banked reserve or a smaller income", () => {
    const state = createGame();
    const hq = headquarters(state, 0)!.id;
    for (let i = 0; i < 3; i++)
      expect(
        submitCommand(state, {
          type: "produce",
          playerId: 0,
          kind: "soldier",
          headquartersId: hq,
          tick: state.tick,
        }).ok,
      ).toBe(true);
    advance(state, 900, [1]);
    // Staged end: Red's headquarters falls, as it would to an early rush.
    headquarters(state, 1)!.health = 0;
    step(state);
    expect(state.outcome).toBe("blue");
    const [you, red] = state.players;
    // Guard the fixture: Blue banked credits but kept pace in production,
    // and Red's income was large enough for an economy tip after a loss.
    expect(you.credits).toBeGreaterThanOrEqual(UNSPENT_CREDITS_MIN);
    expect(outProduced(you, red)).toBe(false);
    expect(red.gathered).toBeGreaterThanOrEqual(
      ECONOMY_GAP_RATIO * you.gathered,
    );
    expect(you.lost).toBeLessThan(LOSSES_MIN);
    // The same counters after a defeat would earn the economy tip.
    expect(matchTip({ ...state, outcome: "red" })?.rule).toBe("economy-gap");
    expect(matchTip(state)).toBeNull();
  });

  it("economy loss: one Harvester against Red's economy", () => {
    // Blue spends every credit on Sentinels and never adds a Harvester.
    const state = scriptedMatch(0);
    expect(state.outcome).toBe("red");
    const [you, red] = state.players;
    // Guard the fixture: production and spending kept up, income did not.
    expect(outProduced(you, red)).toBe(false);
    expect(you.credits).toBeLessThan(UNSPENT_CREDITS_MIN);
    expect(red.gathered).toBeGreaterThanOrEqual(
      ECONOMY_GAP_RATIO * you.gathered,
    );
    expect(matchTip(state)).toEqual({
      rule: "economy-gap",
      text: `Next match, train extra Harvesters early: Red gathered ${fmt(red.gathered)} credits to your ${fmt(you.gathered)}.`,
    });
  });

  it("army loss: Sentinels sent piecemeal into Red's base", () => {
    // Blue matches Red's economy, then keeps feeding Sentinels to the front.
    const state = scriptedMatch(2, 200);
    expect(state.outcome).toBe("red");
    const [you, red] = state.players;
    // Guard the fixture: a banked reserve, but no production or income gap.
    expect(you.credits).toBeGreaterThanOrEqual(UNSPENT_CREDITS_MIN);
    expect(outProduced(you, red)).toBe(false);
    expect(red.gathered).toBeLessThan(ECONOMY_GAP_RATIO * you.gathered);
    expect(you.lost).toBeGreaterThanOrEqual(LOSSES_RATIO * red.lost);
    expect(matchTip(state)).toEqual({
      rule: "losses",
      text: `Next match, attack in groups and pull damaged units back: you lost ${fmt(you.lost)} units and buildings to Red's ${fmt(red.lost)}.`,
    });
  });

  it("real defeat: idle Blue banks credits while Red out-produces it", () => {
    const state = createGame();
    advance(state, 12000, [1]);
    expect(state.outcome).toBe("red");
    const [you, red] = state.players;
    expect(you.credits).toBeGreaterThanOrEqual(UNSPENT_CREDITS_MIN);
    expect(outProduced(you, red)).toBe(true);
    expect(matchTip(state)).toEqual({
      rule: "unspent-credits",
      text: `Next match, turn banked credits into units: you ended with ${fmt(you.credits)} credits while Red produced ${fmt(red.produced)} units to your ${fmt(you.produced)}.`,
    });
  });

  it("reads state without mutating it and survives snapshot continuation", () => {
    const state = finished({ gathered: 400 }, { gathered: 900, lost: 1 });
    const before = hashState(state);
    const tip = matchTip(state);
    expect(tip?.rule).toBe("economy-gap");
    expect(hashState(state)).toBe(before);
    expect(matchTip(restore(serialize(state)))).toEqual(tip);
  });
});
