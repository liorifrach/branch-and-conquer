import { describe, expect, it } from "vitest";
import {
  FREEZE_FLIGHT_TICKS,
  IRON_CURTAIN_COST,
  IRON_CURTAIN_TICKS,
  tileCenter,
} from "@bac/content";
import {
  createGame,
  ironCurtainTicksLeft,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import type { Entity, GameState, PlayerId } from "@bac/shared";
import { advance } from "./index";

// The Iron Curtain's contract (#810) says a covered unit or building takes
// no damage, keeps moving and fighting, and cannot be captured. Three
// mechanics slipped past it: the Thief stole from a protected Refinery
// (#862), mines detonated under protected units for nothing (#864), and
// Freeze Shot pinned a protected unit (#865).

/** Flat, fully explored Copper Spring with only the headquarters. */
function field(): GameState {
  const state = createGame(2026, "copper-spring");
  state.map.terrain.fill(0);
  state.map.elevation!.fill(0);
  state.map.vantagePoints = [];
  state.map.deposits = [];
  state.explored.forEach((tiles) => tiles.fill(1));
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  return state;
}

/** Casts a real iron-curtain command for `owner` on (tileX, tileY). */
function cast(
  state: GameState,
  owner: PlayerId,
  tileX: number,
  tileY: number,
): void {
  const hq = state.entities.find(
    (e) => e.kind === "headquarters" && e.owner === owner,
  )!;
  state.players[owner].credits += IRON_CURTAIN_COST;
  expect(
    submitCommand(state, {
      type: "iron-curtain",
      playerId: owner,
      tick: state.tick,
      headquartersId: hq.id,
      tileX,
      tileY,
    }),
  ).toEqual({ ok: true });
  step(state);
  expect(ironCurtainTicksLeft(state, owner)).toBeGreaterThan(0);
}

function unit(
  state: GameState,
  kind: Parameters<typeof spawnEntity>[1],
  owner: PlayerId,
  x: number,
  y: number,
): Entity {
  const entity = spawnEntity(state, kind, owner, tileCenter(x, y));
  entity.order = { type: "idle" };
  return entity;
}

describe("the Iron Curtain against the Thief (#862)", () => {
  function heist() {
    const state = field();
    const refinery = spawnEntity(state, "refinery", 1, tileCenter(20, 20));
    refinery.construction = 0;
    state.players[1].credits = 1000;
    state.players[0].credits = 1000;
    const thief = unit(state, "thief", 0, 24, 20);
    return { state, refinery, thief };
  }

  const infiltrate = (state: GameState, thief: Entity, refinery: Entity) =>
    submitCommand(state, {
      type: "infiltrate",
      playerId: 0,
      tick: state.tick,
      entityIds: [thief.id],
      refineryId: refinery.id,
    });

  it("refuses a new infiltrate order on a protected Refinery", () => {
    const { state, refinery, thief } = heist();
    cast(state, 1, 20, 20);
    expect(refinery.ironCurtain).toBe(true);
    expect(infiltrate(state, thief, refinery)).toEqual({
      ok: false,
      reason: "The Iron Curtain protects it.",
    });
  });

  it("makes a Thief already underway wait out the curtain, then steal", () => {
    const { state, refinery, thief } = heist();
    expect(infiltrate(state, thief, refinery)).toEqual({ ok: true });
    step(state);
    cast(state, 1, 20, 20);
    // The whole curtain passes: the thief stands beside the Refinery and
    // takes nothing while the protection lasts.
    while (ironCurtainTicksLeft(state, 1) > 0) {
      step(state);
      expect(state.players[1].credits).toBe(1000);
    }
    expect(state.entities.some((e) => e.id === thief.id)).toBe(true);
    // The curtain is down: the wait ends in an ordinary steal.
    advance(state, 20);
    expect(state.players[1].credits).toBe(600);
    expect(state.players[0].credits).toBe(1400);
    expect(state.entities.some((e) => e.id === thief.id)).toBe(false);
  });
});

describe("the Iron Curtain against Freeze Shot (#865)", () => {
  function standoff() {
    const state = field();
    const cryo = unit(state, "cryo-trooper", 1, 21, 15);
    // The two stand in each other's range for a full curtain in the last
    // test; the trooper survives the incidental fire to stay selectable.
    cryo.maxHealth = cryo.health = 1_000_000;
    const target = unit(state, "soldier", 0, 20, 15);
    const freeze = () =>
      submitCommand(state, {
        type: "freeze-shot",
        playerId: 1,
        tick: state.tick,
        trooperId: cryo.id,
        targetId: target.id,
      });
    return { state, cryo, target, freeze };
  }

  it("refuses the shot at a protected unit, with the curtain as the reason", () => {
    const { state, target, freeze } = standoff();
    cast(state, 0, 20, 15);
    expect(target.ironCurtain).toBe(true);
    expect(freeze()).toEqual({
      ok: false,
      reason: "The Iron Curtain protects it.",
    });
    advance(state, 10);
    expect(target.frozenUntil).toBeUndefined();
  });

  it("lets a curtain cast during the shot's flight stop the freeze", () => {
    const { state, target, freeze } = standoff();
    expect(freeze()).toEqual({ ok: true });
    step(state); // the shot is in the air
    expect(state.freezeShots).toHaveLength(1);
    cast(state, 0, 20, 15);
    advance(state, FREEZE_FLIGHT_TICKS + 2);
    expect(state.freezeShots).toBeUndefined();
    expect(target.frozenUntil).toBeUndefined();
    expect(target.freezeImmuneUntil).toBeUndefined();
  });

  it("freezes normally once the curtain has run out", () => {
    const { state, cryo, target, freeze } = standoff();
    cast(state, 0, 20, 15);
    advance(state, IRON_CURTAIN_TICKS);
    expect(ironCurtainTicksLeft(state, 0)).toBe(0);
    // The wait's incidental shots leave an ordinary weapon cooldown.
    cryo.weapon!.nextAttack = state.tick;
    expect(freeze()).toEqual({ ok: true });
    advance(state, FREEZE_FLIGHT_TICKS + 2);
    expect((target.frozenUntil ?? 0) > state.tick).toBe(true);
  });
});
