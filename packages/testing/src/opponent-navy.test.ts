import { describe, expect, it } from "vitest";
import { MAX_SHIPS_PER_PORT, PORT_RADIUS_TILES } from "@bac/content";
import { createGame, headquarters, step, submitCommand } from "@bac/simulation";
import { SkirmishOpponent } from "@bac/computer-ai";
import { TILE, type Entity, type GameState } from "@bac/shared";

const GROUND = ["soldier", "tank", "medic", "shielded-sentinel", "artillery"];

/**
 * The opponent (player 1) alone against a player who does nothing and whose
 * headquarters cannot fall, so the match keeps going and only the opponent's
 * own decisions are measured.
 */
function play(state: GameState, ticks: number): void {
  const hq = headquarters(state, 0)!;
  hq.health = hq.maxHealth = 1e9;
  const ai = new SkirmishOpponent();
  for (let t = 0; t < ticks && state.outcome === "playing"; t++) {
    for (const c of ai.commands(state, 1)) submitCommand(state, c);
    step(state);
  }
}

const terrainAt = (state: GameState, e: Entity) =>
  state.map.terrain[
    Math.floor(e.y / TILE) * state.map.width + Math.floor(e.x / TILE)
  ];

describe("the computer opponent's navy", () => {
  it("builds a port on a river bank, then trains Gunboats, with the player's commands and rules", () => {
    const state = createGame(1);
    play(state, 3300);
    const port = state.entities.find(
      (e) => e.owner === 1 && e.kind === "port",
    )!;
    expect(port, "a port").toBeTruthy();
    expect(port.construction, "finished").toBe(0);
    const hq = headquarters(state, 1)!;
    expect(Math.hypot(port.x - hq.x, port.y - hq.y) / TILE).toBeLessThanOrEqual(
      PORT_RADIUS_TILES + 0.5,
    );
    // On a bank: open ground touching water.
    const tx = Math.floor(port.x / TILE),
      ty = Math.floor(port.y / TILE);
    const { width, terrain } = state.map;
    expect(terrain[ty * width + tx]).toBe(0);
    expect(
      [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dx, dy]) => terrain[(ty + dy!) * width + tx + dx!] === 2),
    ).toBe(true);
    const ships = state.entities.filter(
      (e) => e.owner === 1 && e.kind === "gunboat",
    );
    expect(ships.length).toBeGreaterThanOrEqual(1);
    for (const ship of ships) expect([2, 3]).toContain(terrainAt(state, ship));
  }, 60_000);

  it("keeps its ground army, and never keeps more than a few ships", () => {
    const state = createGame(1);
    play(state, 9000);
    const ground = state.entities.filter(
      (e) => e.owner === 1 && GROUND.includes(e.kind),
    );
    const ships = state.entities.filter(
      (e) => e.owner === 1 && e.kind === "gunboat",
    );
    expect(ground.length).toBeGreaterThanOrEqual(15);
    expect(ships.length).toBeGreaterThanOrEqual(2);
    expect(ships.length).toBeLessThanOrEqual(MAX_SHIPS_PER_PORT);
    expect(
      state.entities.filter((e) => e.owner === 1 && e.kind === "port"),
    ).toHaveLength(1);
  }, 60_000);

  it("does not build a port or ships for the player: only its own", () => {
    const state = createGame(1);
    play(state, 4000);
    expect(
      state.entities.some(
        (e) => e.owner === 0 && (e.kind === "port" || e.kind === "gunboat"),
      ),
    ).toBe(false);
  }, 60_000);

  it("also builds one on Copper Spring, where the spring is next to its base", () => {
    const state = createGame(1, "copper-spring");
    play(state, 6000);
    expect(state.entities.some((e) => e.owner === 1 && e.kind === "port")).toBe(
      true,
    );
  }, 60_000);
});
