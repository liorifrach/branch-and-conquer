import { describe, expect, it } from "vitest";
import {
  createGame,
  hashState,
  restore,
  serialize,
  spawnEntity,
  step,
} from "@bac/simulation";
import {
  CLEAR_TICKS,
  DEFINITIONS,
  RAIN_SPEED_PERCENT,
  RAIN_TICKS,
  raining,
  ticksUntilWeatherChange,
  tileCenter,
} from "@bac/content";

describe("rain cycle", () => {
  it("is clear first, rains for RAIN_TICKS, then repeats", () => {
    expect(raining(0)).toBe(false);
    expect(raining(CLEAR_TICKS - 1)).toBe(false);
    expect(raining(CLEAR_TICKS)).toBe(true);
    expect(raining(CLEAR_TICKS + RAIN_TICKS - 1)).toBe(true);
    expect(raining(CLEAR_TICKS + RAIN_TICKS)).toBe(false);
    expect(raining(2 * CLEAR_TICKS + RAIN_TICKS)).toBe(true);
  });

  it("counts down to the next change", () => {
    expect(ticksUntilWeatherChange(0)).toBe(CLEAR_TICKS);
    expect(ticksUntilWeatherChange(CLEAR_TICKS)).toBe(RAIN_TICKS);
    expect(ticksUntilWeatherChange(CLEAR_TICKS + RAIN_TICKS - 1)).toBe(1);
  });
});

/** Distance a lone Sentinel covers in 20 ticks starting at `tick`. */
function walk(tick: number): number {
  const state = createGame(1);
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  state.tick = tick;
  const unit = spawnEntity(state, "soldier", 0, tileCenter(12, 10));
  unit.order = { type: "move", destination: tileCenter(28, 10) };
  const start = unit.x;
  for (let i = 0; i < 20; i++) step(state);
  return unit.x - start;
}

describe("rain slows ground units", () => {
  it("moves units at RAIN_SPEED_PERCENT while it rains and at full speed otherwise", () => {
    const speed = DEFINITIONS.soldier.speed;
    expect(walk(0)).toBe(20 * speed);
    expect(walk(CLEAR_TICKS)).toBe(
      20 * Math.floor((speed * RAIN_SPEED_PERCENT) / 100),
    );
    expect(walk(CLEAR_TICKS + RAIN_TICKS)).toBe(20 * speed);
  });

  it("continues identically across a weather change after restore", () => {
    const state = createGame(2);
    state.tick = CLEAR_TICKS - 30;
    for (let i = 0; i < 10; i++) step(state);
    const copy = restore(serialize(state));
    for (let i = 0; i < 60; i++) {
      step(state);
      step(copy);
    }
    expect(hashState(copy)).toBe(hashState(state));
  });
});
