import { describe, expect, it } from "vitest";
import { TILE, type GameState } from "@bac/shared";
import { tileCenter } from "@bac/content";
import {
  canObserve,
  createGame,
  footprintTiles,
  siteCheck,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import { advance } from "./index";
import { createTunnelTestGame } from "./tunnel-fixtures";

const tileOf = (unit: { x: number; y: number }) => ({
  x: Math.floor(unit.x / TILE),
  y: Math.floor(unit.y / TILE),
});

function hiddenSentinel(state: GameState, x: number, y: number) {
  const unit = spawnEntity(state, "soldier", 1, tileCenter(x, y));
  unit.order = { type: "idle" };
  unit.camouflagedUntil = state.tick + 10_000;
  expect(canObserve(state, 0, unit)).toBe(false);
  return unit;
}

function refinerySite(state: GameState) {
  for (let y = 0; y < state.map.height; y++)
    for (let x = 0; x < state.map.width; x++)
      if (siteCheck(state, 0, "refinery", x, y).ok) return { x, y };
  throw new Error("no refinery site");
}

describe("building over a hidden enemy unit (#828)", () => {
  it("moves a camouflaged unit out of a new Refinery and lets it walk away", () => {
    const state = createGame(1);
    state.explored.forEach((tiles) => tiles.fill(1));
    state.players[0].credits = 5000;
    const site = refinerySite(state);
    const unit = hiddenSentinel(state, site.x, site.y);
    expect(
      submitCommand(state, {
        type: "build",
        playerId: 0,
        tick: state.tick,
        buildingKind: "refinery",
        tileX: site.x,
        tileY: site.y,
      }),
    ).toEqual({ ok: true });
    step(state);
    const footprint = footprintTiles("refinery", site.x, site.y);
    const at = tileOf(unit);
    expect(footprint.some(({ x, y }) => x === at.x && y === at.y)).toBe(false);
    const start = { x: unit.x, y: unit.y };
    expect(
      submitCommand(state, {
        type: "move",
        playerId: 1,
        tick: state.tick,
        entityIds: [unit.id],
        destination: tileCenter(at.x, at.y + 4),
      }).ok,
    ).toBe(true);
    advance(state, 200);
    expect(Math.hypot(unit.x - start.x, unit.y - start.y)).toBeGreaterThan(
      TILE,
    );
  });

  it("moves a camouflaged unit off a new Tunnel Entrance tile", () => {
    const state = createTunnelTestGame();
    state.entities = state.entities.filter((e) => e.kind === "headquarters");
    state.players[0].credits = 2000;
    const end = { tileX: 15, tileY: 16 };
    const unit = hiddenSentinel(state, end.tileX, end.tileY);
    expect(
      submitCommand(state, {
        type: "build-tunnel",
        playerId: 0,
        tick: state.tick,
        start: { tileX: 9, tileY: 16 },
        end,
      }).ok,
    ).toBe(true);
    step(state);
    expect(state.tunnels).toHaveLength(1);
    const at = tileOf(unit);
    expect(at.x !== end.tileX || at.y !== end.tileY).toBe(true);
    expect(Math.abs(at.x - end.tileX) + Math.abs(at.y - end.tileY)).toBe(1);
  });

  it("still refuses a site with a visible unit on it", () => {
    const state = createGame(1);
    state.explored.forEach((tiles) => tiles.fill(1));
    state.players[0].credits = 5000;
    const site = refinerySite(state);
    const unit = spawnEntity(state, "soldier", 1, tileCenter(site.x, site.y));
    unit.order = { type: "idle" };
    expect(siteCheck(state, 0, "refinery", site.x, site.y)).toEqual({
      ok: false,
      reason: "Units are in the way.",
    });
  });
});
