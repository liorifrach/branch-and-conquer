import { describe, expect, it } from "vitest";
import {
  CLEAR_TICKS,
  CRIPPLED_SPEED_PERCENT,
  canBeCrippled,
  isCrippled,
  tileCenter,
} from "@bac/content";
import type { EntityKind, GameState, PlayerId } from "@bac/shared";
import {
  hashState,
  restore,
  serialize,
  spawnEntity,
  submitCommand,
} from "@bac/simulation";
import { advance } from "./index";
import { createTunnelTestGame } from "./tunnel-fixtures";

const OWNERS = [0, 1] as const;
const TICKS = 40;

function field() {
  const state = createTunnelTestGame();
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  return state;
}

/** Spawns `kind` at `percent` health and orders it 20 tiles to the right. */
function mover(
  state: GameState,
  kind: EntityKind,
  owner: PlayerId,
  percent: number,
  row = 8,
) {
  const unit = spawnEntity(state, kind, owner, tileCenter(6, row));
  unit.order = { type: "idle" };
  unit.health = Math.floor((unit.maxHealth * percent) / 100);
  expect(
    submitCommand(state, {
      type: "move",
      playerId: owner,
      tick: state.tick,
      entityIds: [unit.id],
      destination: tileCenter(28, row),
    }).ok,
  ).toBe(true);
  return unit;
}

/** Distance `kind` covers in TICKS ticks at `percent` health. */
function travelled(
  kind: EntityKind,
  owner: PlayerId,
  percent: number,
  startTick = 0,
) {
  const state = field();
  state.tick = startTick;
  const unit = mover(state, kind, owner, percent);
  const start = unit.x;
  advance(state, TICKS);
  return unit.x - start;
}

describe("crippled vehicles (#829)", () => {
  it("only land combat vehicles can be crippled", () => {
    for (const kind of [
      "tank",
      "artillery",
      "flak-truck",
      "attack-jeep",
    ] as const)
      expect(canBeCrippled(kind)).toBe(true);
    for (const kind of [
      "harvester",
      "heavy-harvester",
      "gunboat",
      "warship",
      "soldier",
    ] as const)
      expect(canBeCrippled(kind)).toBe(false);
  });

  it.each(OWNERS)(
    "a Tank of player %i below 25%% health moves at the crippled speed",
    (owner) => {
      const healthy = travelled("tank", owner, 26);
      const crippled = travelled("tank", owner, 24);
      expect(healthy).toBeGreaterThan(0);
      expect(crippled).toBeLessThan(healthy);
      const ratio = (crippled * 100) / healthy;
      expect(Math.abs(ratio - CRIPPLED_SPEED_PERCENT)).toBeLessThan(2);
    },
  );

  it("a Tank at exactly 25% health still moves at full speed", () => {
    const state = field();
    const unit = spawnEntity(state, "tank", 0, tileCenter(6, 8));
    unit.health = unit.maxHealth / 4;
    expect(unit.health * 4).toBe(unit.maxHealth);
    expect(isCrippled(unit)).toBe(false);
    unit.health -= 1;
    expect(isCrippled(unit)).toBe(true);
  });

  it("repairing a crippled Tank above the threshold restores its speed", () => {
    const state = field();
    const unit = mover(state, "tank", 0, 24);
    advance(state, 5);
    unit.health = Math.ceil(unit.maxHealth * 0.26);
    const start = unit.x;
    advance(state, TICKS);
    expect(unit.x - start).toBe(travelled("tank", 0, 100));
  });

  it.each(["soldier", "harvester"] as const)(
    "a badly damaged %s is not slowed",
    (kind) => {
      expect(travelled(kind, 0, 10)).toBe(travelled(kind, 0, 100));
    },
  );

  it("stacks with rain instead of replacing it", () => {
    const inRain = CLEAR_TICKS + 10;
    const dry = travelled("tank", 0, 100);
    const rain = travelled("tank", 0, 100, inRain);
    const crippledRain = travelled("tank", 0, 24, inRain);
    expect(rain).toBeLessThan(dry);
    expect(crippledRain).toBeLessThan(rain);
  });

  it("one crippled Tank in a group doesn't slow down the healthy one", () => {
    const run = (secondHealth: number) => {
      const state = field();
      const a = spawnEntity(state, "tank", 0, tileCenter(6, 8));
      const b = spawnEntity(state, "tank", 0, tileCenter(6, 10));
      a.order = b.order = { type: "idle" };
      b.health = Math.floor((b.maxHealth * secondHealth) / 100);
      submitCommand(state, {
        type: "move",
        playerId: 0,
        tick: state.tick,
        entityIds: [a.id, b.id],
        destination: tileCenter(28, 9),
      });
      const start = a.x;
      advance(state, TICKS);
      return { healthy: a.x - start, healthyX: a.x, otherX: b.x };
    };
    const together = run(100);
    const withCrippled = run(20);
    // Two healthy Tanks bump into each other on the way, so the healthy one
    // can only do as well or better when its partner falls behind.
    expect(withCrippled.healthy).toBeGreaterThanOrEqual(together.healthy);
    expect(withCrippled.otherX).toBeLessThan(withCrippled.healthyX);
  });

  it("continues identically from a snapshot while crippled", () => {
    const state = field();
    mover(state, "tank", 1, 20);
    advance(state, 10);
    const copy = restore(serialize(state));
    advance(state, 30);
    advance(copy, 30);
    expect(hashState(copy)).toBe(hashState(state));
  });
});
