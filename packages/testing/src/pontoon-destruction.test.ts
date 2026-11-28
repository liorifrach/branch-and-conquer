import { describe, expect, it } from "vitest";
import {
  PONTOON_BUILD_TICKS,
  PONTOON_HEALTH,
  TERRAIN_OPEN,
  TERRAIN_WATER,
  tileCenter,
} from "@bac/content";
import {
  canStand,
  createGame,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import { damagePontoon } from "../../simulation/src/systems/pontoons";

function setupRiverWithPontoon() {
  const state = createGame(66);
  state.explored[0].fill(1);
  state.explored[1].fill(1);
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  for (let y = 12; y <= 24; y++) {
    for (let x = 12; x <= 24; x++) {
      const idx = y * state.map.width + x;
      state.map.terrain[idx] =
        x >= 18 && x <= 19 ? TERRAIN_WATER : TERRAIN_OPEN;
      if (state.map.elevation) state.map.elevation[idx] = 0;
    }
  }
  state.pontoons = [
    {
      id: 1,
      owner: 0,
      tiles: [
        { tileX: 18, tileY: 18 },
        { tileX: 19, tileY: 18 },
      ],
      nearBank: { tileX: 17, tileY: 18 },
      farBank: { tileX: 20, tileY: 18 },
      status: "active",
      progress: PONTOON_BUILD_TICKS,
      buildTicks: PONTOON_BUILD_TICKS,
      health: PONTOON_HEALTH,
      maxHealth: PONTOON_HEALTH,
      builderId: 99,
    },
  ];
  state.pontoonVersion = 1;
  return state;
}

describe("Pontoon destruction, naval counterplay, and collapse casualties (#684)", () => {
  it("destroys enemy pontoon via Gunboat fire, sinks units on the span, and reopens waterway", () => {
    const state = setupRiverWithPontoon();
    const onSpan = spawnEntity(state, "soldier", 0, tileCenter(18, 18));
    const onBank = spawnEntity(state, "soldier", 0, tileCenter(12, 18));
    const boat = spawnEntity(state, "gunboat", 1, tileCenter(18, 16));

    expect(canStand(state, "water", 18, 18)).toBe(false);
    // Reduce pontoon health so a single Gunboat + collapse test finishes cleanly
    state.pontoons![0]!.health = 60;
    for (let t = 0; t < 250 && state.pontoons!.length > 0; t++) step(state);

    expect(state.pontoons).toHaveLength(0);
    expect(state.pontoonVersion).toBe(2);
    expect(onSpan.health).toBeLessThanOrEqual(0);
    expect(onBank.health).toBeGreaterThan(0);
    expect(canStand(state, "water", 18, 18)).toBe(true);
    expect(state.events.some((e) => e.type === "pontoon-destroyed")).toBe(true);
    expect(boat.health).toBeGreaterThan(0);
  });

  it("sinks a shielded occupant while leaving bank survivors intact", () => {
    const state = setupRiverWithPontoon();
    const shielded = spawnEntity(
      state,
      "shielded-sentinel",
      0,
      tileCenter(19, 18),
    );
    const onBank = spawnEntity(state, "soldier", 0, tileCenter(20, 18));
    shielded.shield = 100;
    damagePontoon(state, state.pontoons![0]!, PONTOON_HEALTH);
    expect(state.pontoons).toHaveLength(0);
    expect(shielded.health).toBeLessThanOrEqual(0);
    expect(onBank.health).toBeGreaterThan(0);
  });

  it("damages and destroys pontoons caught in an airstrike", () => {
    const state = setupRiverWithPontoon();
    const hq1 = state.entities.find((e) => e.owner === 1)!;
    state.players[1].credits = 2000;
    expect(
      submitCommand(state, {
        type: "airstrike",
        playerId: 1,
        tick: state.tick,
        headquartersId: hq1.id,
        tileX: 18,
        tileY: 18,
      }).ok,
    ).toBe(true);
    for (
      let t = 0;
      t < 350 && state.pontoons![0]!.health === PONTOON_HEALTH;
      t++
    )
      step(state);
    expect(state.pontoons![0]!.health).toBeLessThan(PONTOON_HEALTH);
    // Wait for airstrike cooldown/flight to finish, then launch second airstrike
    for (let t = 0; t < 350 && state.airstrikes.length > 0; t++) step(state);
    state.pontoons![0]!.health = 80;
    expect(
      submitCommand(state, {
        type: "airstrike",
        playerId: 1,
        tick: state.tick,
        headquartersId: hq1.id,
        tileX: 18,
        tileY: 18,
      }).ok,
    ).toBe(true);
    for (let t = 0; t < 350 && state.pontoons!.length > 0; t++) step(state);
    expect(state.pontoons).toHaveLength(0);
  });
});
