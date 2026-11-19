import { describe, expect, it } from "vitest";
import { SkirmishOpponent } from "@bac/computer-ai";
import {
  SUPPLY_DROP,
  VERDANT_DIVIDE_SUPPLY_SITES,
  tileCenter,
} from "@bac/content";
import {
  TILE,
  type GameCommand,
  type GameState,
  type PlayerId,
  type Point,
} from "@bac/shared";
import {
  createGame,
  distance,
  hashState,
  headquarters,
  restore,
  serialize,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import { advance } from "./index";

const other = (owner: PlayerId): PlayerId => (owner === 0 ? 1 : 0);

/**
 * Both headquarters and the starting Sentinels of `owner` only. Nobody has
 * credits, so the opponent issues no production and no Harvester orders,
 * and with three fighters it never launches a wave (it needs four).
 */
function field(owner: PlayerId): GameState {
  const state = createGame();
  state.entities = state.entities.filter(
    (e) =>
      e.kind === "headquarters" || (e.owner === owner && e.kind === "soldier"),
  );
  state.players[0].credits = 0;
  state.players[1].credits = 0;
  return state;
}

/** The listed site closest to `owner`'s headquarters, and its centre. */
function nearestSite(state: GameState, owner: PlayerId) {
  const hq = headquarters(state, owner)!;
  const site = [...VERDANT_DIVIDE_SUPPLY_SITES].sort(
    (a, b) =>
      distance(tileCenter(a.tileX, a.tileY), hq) -
      distance(tileCenter(b.tileX, b.tileY), hq),
  )[0]!;
  return { ...site, centre: tileCenter(site.tileX, site.tileY) };
}

/**
 * The opponent decides on ticks that are multiples of 20. This one, shortly
 * after the first landing, is neither an announcement nor a wave tick
 * (checked in the control test).
 */
const DECISION = SUPPLY_DROP.firstLandTick + 20;

/** Sets a drop at `owner`'s nearest site. */
function drop(
  state: GameState,
  owner: PlayerId,
  phase: "announced" | "landed",
  tick = DECISION,
) {
  const site = nearestSite(state, owner);
  state.tick = tick;
  state.supplyDrop = {
    tileX: site.tileX,
    tileY: site.tileY,
    landTick: phase === "landed" ? SUPPLY_DROP.firstLandTick : tick + 300,
    holder: null,
    progress: 0,
  };
  return site.centre;
}

/** An attack-move whose destination is within one tile of the site. */
function toSite(command: GameCommand, site: Point): boolean {
  return (
    command.type === "attack-move" &&
    Math.abs(command.destination.x - site.x) <= TILE &&
    Math.abs(command.destination.y - site.y) <= TILE
  );
}

function sentIds(commands: GameCommand[], site: Point): number[] {
  return [
    ...new Set(
      commands
        .filter((c) => toSite(c, site))
        .flatMap((c) => ("entityIds" in c ? c.entityIds : [])),
    ),
  ];
}

describe("computer opponent and supply drops", () => {
  it.each([0, 1] as const)(
    "player %i sends its idle Sentinels to an announced or landed crate with attack-move",
    (owner) => {
      for (const phase of ["announced", "landed"] as const) {
        const state = field(owner);
        const site = drop(state, owner, phase);
        const commands = new SkirmishOpponent().commands(state, owner);
        const sent = sentIds(commands, site);
        const own = state.entities
          .filter((e) => e.owner === owner && e.kind === "soldier")
          .map((e) => e.id);
        expect(sent.length).toBeGreaterThan(0);
        for (const id of sent) expect(own).toContain(id);
        expect(commands.some((c) => c.type === "move")).toBe(false);
        for (const command of commands)
          expect(submitCommand(state, command)).toEqual({ ok: true });
      }
    },
  );

  it("does nothing new without a drop (control)", () => {
    const announce = SUPPLY_DROP.firstLandTick - SUPPLY_DROP.noticeTicks;
    expect(DECISION % 20).toBe(0);
    expect(DECISION >= announce).toBe(true);
    expect((DECISION - announce) % SUPPLY_DROP.intervalTicks).not.toBe(0);
    expect(DECISION >= 1800 && DECISION % 600 === 0).toBe(false);
    const state = field(1);
    state.tick = DECISION;
    expect(state.supplyDrop).toBeNull();
    const commands = new SkirmishOpponent().commands(state, 1);
    expect(commands.filter((c) => c.type === "attack-move")).toEqual([]);
  });

  it("commits at most three fighters and counts those already committed", () => {
    const state = field(1);
    const site = drop(state, 1, "landed");
    for (let i = 0; i < 2; i++)
      spawnEntity(state, "soldier", 1, tileCenter(31, 16 + i));
    const fighters = state.entities.filter(
      (e) => e.owner === 1 && e.kind === "soldier",
    );
    expect(fighters).toHaveLength(5);
    expect(
      sentIds(new SkirmishOpponent().commands(state, 1), site),
    ).toHaveLength(3);

    // Three already on their way: nothing more is sent.
    for (const unit of fighters.slice(0, 3))
      unit.order = { type: "attack-move", destination: { ...site } };
    expect(sentIds(new SkirmishOpponent().commands(state, 1), site)).toEqual(
      [],
    );

    // Three already standing on the site count as committed too.
    for (const unit of fighters) unit.order = { type: "idle" };
    fighters.slice(0, 3).forEach((unit, i) => {
      unit.x = site.x + (i - 1) * 400;
      unit.y = site.y;
    });
    expect(sentIds(new SkirmishOpponent().commands(state, 1), site)).toEqual(
      [],
    );
  });

  it.each([0, 1] as const)(
    "player %i sends no squad while an enemy is near its headquarters",
    (owner) => {
      const state = field(owner);
      const site = drop(state, owner, "landed");
      const hq = headquarters(state, owner)!;
      const intruder = spawnEntity(state, "soldier", other(owner), {
        x: hq.x + (owner === 0 ? 3000 : -3000),
        y: hq.y + 2000,
      });
      const commands = new SkirmishOpponent().commands(state, owner);
      expect(sentIds(commands, site)).toEqual([]);
      // The existing local defense still answers the intruder.
      expect(
        commands.some((c) => c.type === "attack" && c.targetId === intruder.id),
      ).toBe(true);
    },
  );

  it.each([0, 1] as const)(
    "player %i collects an uncontested crate through normal orders",
    (owner) => {
      const state = field(owner);
      const site = drop(state, owner, "landed", SUPPLY_DROP.firstLandTick);
      const ai = new SkirmishOpponent();
      const issued: GameCommand[] = [];
      const jumps: number[] = [];
      const end = SUPPLY_DROP.firstLandTick + SUPPLY_DROP.lifetimeTicks;
      while (state.supplyDrop && state.tick < end) {
        for (const command of ai.commands(state, owner)) {
          issued.push(command);
          expect(submitCommand(state, command)).toEqual({ ok: true });
        }
        const before = state.players[owner].credits;
        step(state);
        if (state.players[owner].credits !== before)
          jumps.push(state.players[owner].credits - before);
      }
      expect(state.supplyDrop).toBeNull();
      expect(state.tick).toBeLessThan(end);
      expect(jumps).toEqual([SUPPLY_DROP.reward]);
      expect(state.players[other(owner)].credits).toBe(0);
      expect(issued.some((c) => c.type === "move")).toBe(false);
      expect(sentIds(issued, site).length).toBeGreaterThan(0);
      expect(
        state.entities.some(
          (e) =>
            e.owner === owner &&
            e.kind === "soldier" &&
            distance(e, site) <= SUPPLY_DROP.radius,
        ),
      ).toBe(true);
    },
  );

  it("a restored snapshot yields the same commands and the same continuation", () => {
    const state = field(1);
    drop(state, 1, "landed", SUPPLY_DROP.firstLandTick);
    advance(state, 20, [1]);
    expect(state.tick % 20).toBe(0);
    const restored = restore(serialize(state));
    const commands = new SkirmishOpponent().commands(state, 1);
    expect(new SkirmishOpponent().commands(restored, 1)).toEqual(commands);
    advance(state, 300, [1]);
    advance(restored, 300, [1]);
    expect(hashState(restored)).toBe(hashState(state));

    // The same holds at the moment the squad is chosen.
    const fresh = field(1);
    const site = drop(fresh, 1, "landed");
    const again = restore(serialize(fresh));
    const first = new SkirmishOpponent().commands(fresh, 1);
    expect(sentIds(first, site).length).toBeGreaterThan(0);
    expect(new SkirmishOpponent().commands(again, 1)).toEqual(first);
  });
});
