import { describe, expect, it } from "vitest";
import { CAMOUFLAGE_REVEAL_DISTANCE, DEFINITIONS } from "@bac/content";
import { CAMOUFLAGE_APPROACH, planCamouflageSpending } from "@bac/computer-ai";
import { distance, spawnEntity, step, submitCommand } from "@bac/simulation";
import { TILE, type Entity, type GameState, type PlayerId } from "@bac/shared";
import { OWNERS, home, other, view } from "./opponent-camouflage-helpers";

// When the computer opponent spends camouflage (#600): on attackers just
// before they meet the enemy, so they open the fight with a free volley.

const RANGE = DEFINITIONS.soldier.weapon!.range;

const spend = (state: GameState, owner: PlayerId) => {
  const { seen, fighters } = view(state, owner);
  return planCamouflageSpending(seen, owner, fighters);
};

/**
 * Four of `owner`'s Sentinels attack-moving towards an enemy Harvester whose
 * edge is `gap` beyond their weapon range, with one camouflage in stock.
 */
function approach(owner: PlayerId, gap = CAMOUFLAGE_APPROACH / 2) {
  const { state, hq } = home(owner, 0);
  const enemy = other(owner);
  const side = owner === 0 ? 1 : -1;
  const origin = { x: hq.x + side * 6 * TILE, y: hq.y };
  const harvester = spawnEntity(state, "harvester", enemy, {
    x: origin.x + side * (RANGE + DEFINITIONS.harvester.radius + gap),
    y: origin.y,
  });
  harvester.order = { type: "idle" };
  const attackers = [0, 1, 2, 3].map((i) => {
    const unit = spawnEntity(state, "soldier", owner, {
      x: origin.x - side * i * 300,
      y: origin.y + (i % 2) * 300,
    });
    unit.order = {
      type: "attack-move",
      destination: { x: harvester.x, y: harvester.y },
    } as Entity["order"];
    return unit;
  });
  state.players[owner].camouflage = 1;
  return { state, harvester, attackers };
}

describe("when the opponent spends camouflage (#600)", () => {
  it.each(OWNERS)(
    "hides the three attackers nearest the enemy as they close in (owner %i)",
    (owner) => {
      const { state, harvester, attackers } = approach(owner);
      const commands = spend(state, owner);
      const nearest = [...attackers]
        .sort(
          (a, b) =>
            distance(a, harvester) - distance(b, harvester) || a.id - b.id,
        )
        .slice(0, 3)
        .map((e) => e.id);
      expect(commands).toEqual([
        {
          playerId: owner,
          tick: state.tick,
          type: "camouflage",
          entityIds: nearest,
        },
      ]);
      expect(submitCommand(state, commands[0]!)).toEqual({ ok: true });
      // The charge is queued: nothing more to spend this decision.
      expect(spend(state, owner)).toEqual([]);
      step(state);
      expect(state.players[owner].camouflage).toBe(0);
      for (const id of nearest)
        expect(
          state.entities.find((e) => e.id === id)!.camouflagedUntil,
        ).toBeGreaterThan(state.tick);
    },
  );

  it.each(OWNERS)(
    "keeps its charge before the approach, once in range, or when an enemy unit is close enough to reveal them (owner %i)",
    (owner) => {
      const far = approach(owner, CAMOUFLAGE_APPROACH + 200);
      expect(spend(far.state, owner)).toEqual([]);
      // Every attacker already in range: the first volley is gone.
      const near = approach(owner, -1500);
      expect(spend(near.state, owner)).toEqual([]);
      // Range reaches the target's edge, as in combat: in range although
      // the Harvester's centre is still beyond it.
      const edge = approach(owner, -DEFINITIONS.harvester.radius / 2);
      for (const unit of edge.attackers.slice(1)) unit.order = { type: "idle" };
      expect(distance(edge.attackers[0]!, edge.harvester)).toBeGreaterThan(
        RANGE,
      );
      expect(spend(edge.state, owner)).toEqual([]);
      const found = approach(owner);
      spawnEntity(found.state, "soldier", other(owner), {
        x: found.attackers[0]!.x,
        y: found.attackers[0]!.y + CAMOUFLAGE_REVEAL_DISTANCE - 100,
      });
      expect(spend(found.state, owner)).toEqual([]);
    },
  );

  it("spends nothing without stock, on defenders at home, or on Sentinels already hidden", () => {
    const owner = 1;
    const empty = approach(owner);
    empty.state.players[owner].camouflage = 0;
    expect(spend(empty.state, owner)).toEqual([]);
    const idle = approach(owner);
    for (const unit of idle.attackers) unit.order = { type: "idle" };
    expect(spend(idle.state, owner)).toEqual([]);
    const hidden = approach(owner);
    for (const unit of hidden.attackers)
      unit.camouflagedUntil = hidden.state.tick + 50;
    expect(spend(hidden.state, owner)).toEqual([]);
  });
});
