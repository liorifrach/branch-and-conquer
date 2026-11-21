import { tileCenter, POPULATION_LIMIT } from "@bac/content";
import {
  type CableCarStation,
  TILE,
  type GameState,
  type PlayerId,
} from "@bac/shared";
import { describe, expect, it } from "vitest";
import {
  countCableCarPassengers,
  createGame,
  observe,
  restore,
  serialize,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import { advance } from "./index";

const stations = [tileCenter(10, 7), tileCenter(28, 8)] as const;
const dockFor = (owner: PlayerId) => stations[owner];

function cableCarFixture() {
  const state = createGame();
  state.entities = state.entities.filter(
    (unit) => unit.kind === "headquarters",
  );
  state.map.terrain.fill(0);
  state.map.cableCar = { stations: [...stations] };
  for (let y = 6; y <= 9; y++)
    for (let x = 11; x <= 27; x++)
      state.map.terrain[y * state.map.width + x] = 2;
  state.explored[0].fill(1);
  state.explored[1].fill(1);
  return state;
}

function board(
  state: GameState,
  playerId: PlayerId,
  station: CableCarStation,
  ...ids: number[]
) {
  return submitCommand(state, {
    type: "board-cable-car",
    playerId,
    tick: state.tick,
    station,
    entityIds: ids,
  });
}

describe("Alpine Spring cable car", () => {
  it.each(["grenadier", "rpg-soldier"] as const)(
    "boards and unloads the newly available %s infantry",
    (kind) => {
      const state = cableCarFixture();
      const unit = spawnEntity(state, kind, 0, dockFor(0));
      expect(board(state, 0, 0, unit.id)).toEqual({ ok: true });
      step(state);
      expect(state.cableCar?.journey?.passengers.map(({ id }) => id)).toEqual([
        unit.id,
      ]);
      const restored = restore(serialize(state));
      advance(restored, 120);
      expect(restored.entities.find(({ id }) => id === unit.id)).toMatchObject({
        kind,
        order: { type: "idle" },
      });
    },
  );

  it.each([0, 1] as const)(
    "carries player %i infantry across the lake, dispatching empty if needed",
    (owner) => {
      const state = cableCarFixture();
      const unit = spawnEntity(state, "soldier", owner, dockFor(owner));
      expect(board(state, owner, owner, unit.id).ok).toBe(true);
      step(state);
      if (owner === 1) {
        expect(state.cableCar?.journey?.passengers).toEqual([]);
        expect(state.cableCar?.journey?.destination).toBe(1);
      }
      advance(state, 220);
      expect(state.cableCar?.station).toBe(owner === 0 ? 1 : 0);
      expect(state.cableCar?.journey).toBeUndefined();
      expect(
        state.entities.find((entity) => entity.id === unit.id),
      ).toMatchObject({
        ...dockFor(owner === 0 ? 1 : 0),
        owner,
        health: unit.maxHealth,
        order: { type: "idle" },
      });
    },
  );

  it("cannot board vehicles, enemies, or from a station hidden by fog", () => {
    const state = cableCarFixture();
    const tank = spawnEntity(state, "tank", 0, dockFor(0));
    const enemy = spawnEntity(state, "soldier", 1, dockFor(1));
    const unit = spawnEntity(state, "soldier", 0, tileCenter(9, 7));
    expect(board(state, 0, 0, tank.id).ok).toBe(false);
    expect(board(state, 0, 0, enemy.id).ok).toBe(false);
    expect(board(state, 0, 0, unit.id, unit.id).ok).toBe(false);
    state.explored[0].fill(0);
    expect(board(state, 0, 0, unit.id)).toEqual({
      ok: false,
      reason: "Choose a visible cable car station.",
    });
    expect(state.commands).toEqual([]);
  });

  it("walks to the platform and honors Stop before boarding", () => {
    const state = cableCarFixture();
    const unit = spawnEntity(state, "medic", 0, tileCenter(7, 7));
    const startX = unit.x;
    expect(board(state, 0, 0, unit.id).ok).toBe(true);
    advance(state, 5);
    expect(unit.x).toBeGreaterThan(startX);
    expect(unit.order.type).toBe("board-cable-car");
    expect(state.cableCar?.journey).toBeUndefined();
    expect(
      submitCommand(state, {
        type: "stop",
        playerId: 0,
        tick: state.tick,
        entityIds: [unit.id],
      }).ok,
    ).toBe(true);
    step(state);
    const stoppedAt = unit.x;
    advance(state, 200);
    expect(unit.order.type).toBe("idle");
    expect(unit.x).toBe(stoppedAt);
    expect(state.cableCar?.journey).toBeUndefined();
  });

  it("waits for an open landing slot and resumes the same trip after restoring", () => {
    const state = cableCarFixture();
    const unit = spawnEntity(state, "shielded-sentinel", 0, dockFor(0));
    const blockers: number[] = [];
    for (let y = 7; y <= 9; y++)
      for (let x = 28; x <= 29; x++)
        blockers.push(spawnEntity(state, "tank", 0, tileCenter(x, y)).id);
    expect(board(state, 0, 0, unit.id).ok).toBe(true);
    advance(state, 50);
    const restored = restore(serialize(state));
    advance(state, 100);
    advance(restored, 100);
    expect(serialize(restored)).toBe(serialize(state));
    expect(
      state.cableCar?.journey?.passengers.map((entity) => entity.id),
    ).toEqual([unit.id]);
    expect(state.entities.some((entity) => entity.id === unit.id)).toBe(false);
    const clear = blockers[1];
    for (const game of [state, restored]) {
      const blocker = game.entities.find((entity) => entity.id === clear)!;
      blocker.x += 5 * TILE;
      step(game);
    }
    expect(serialize(restored)).toBe(serialize(state));
    expect(state.cableCar?.journey).toBeUndefined();
    expect(
      state.entities.find((entity) => entity.id === unit.id),
    ).toMatchObject({
      ...tileCenter(29, 7),
      shield: unit.maxShield,
    });
  });

  it("reassigns a boarding slot blocked by new construction", () => {
    const state = createGame(2026, "alpine-spring");
    const unit = state.entities.find(
      (candidate) => candidate.kind === "soldier" && candidate.owner === 0,
    )!;
    expect(board(state, 0, 0, unit.id).ok).toBe(true);
    step(state);
    const original = tileCenter(11, 18);
    expect(unit.order).toMatchObject({
      type: "board-cable-car",
      destination: original,
    });
    expect(
      submitCommand(state, {
        type: "build",
        playerId: 0,
        tick: state.tick,
        buildingKind: "turret",
        tileX: 11,
        tileY: 18,
      }),
    ).toEqual({ ok: true });
    step(state);
    expect(
      state.entities.find((candidate) => candidate.kind === "turret"),
    ).toMatchObject(original);
    expect(unit.order.type).toBe("board-cable-car");
    expect(unit.order).not.toMatchObject({ destination: original });
    advance(state, 240);
    expect(unit.x).toBeGreaterThan(27 * TILE);
    expect(unit.order).toEqual({ type: "idle" });
  });

  it("gathers the standard Alpine starting squad on the first trip", () => {
    const state = createGame(2026, "alpine-spring");
    const units = state.entities.filter(
      (unit) => unit.kind === "soldier" && unit.owner === 0,
    );
    expect(board(state, 0, 0, ...units.map((unit) => unit.id)).ok).toBe(true);
    for (let i = 0; i < 90 && !state.cableCar?.journey; i++) step(state);
    expect(state.cableCar?.journey?.passengers).toEqual(units);
    advance(state, 120);
    expect(
      units.every((unit) => unit.x > 27 * TILE && unit.order.type === "idle"),
    ).toBe(true);
  });

  it("boards different units from separate tiles and unloads them at distinct destinations", () => {
    const state = cableCarFixture();
    const units = [
      spawnEntity(state, "soldier", 0, dockFor(0)),
      spawnEntity(state, "medic", 0, tileCenter(9, 7)),
      spawnEntity(state, "shielded-sentinel", 0, tileCenter(10, 8)),
    ];
    expect(board(state, 0, 0, ...units.map((unit) => unit.id)).ok).toBe(true);
    step(state);
    expect(state.cableCar?.journey?.passengers).toEqual(units);
    advance(state, 120);
    expect(new Set(units.map((unit) => `${unit.x},${unit.y}`)).size).toBe(3);
    expect(units.every((unit) => unit.x >= 28 * TILE)).toBe(true);
  });

  it("redacts enemy passengers and keeps riders in their own population limit", () => {
    const state = cableCarFixture();
    const unit = spawnEntity(state, "soldier", 0, dockFor(0));
    for (let i = 1; i < POPULATION_LIMIT; i++)
      spawnEntity(state, "tank", 0, tileCenter(2, 3));
    expect(board(state, 0, 0, unit.id).ok).toBe(true);
    step(state);
    expect(countCableCarPassengers(observe(state, 0), 0)).toBe(1);
    expect(observe(state, 1).cableCar?.journey?.passengers).toEqual([]);
    const hq = state.entities.find(
      (entity) => entity.kind === "headquarters" && entity.owner === 0,
    )!;
    state.players[0].credits = 10000;
    expect(
      submitCommand(state, {
        type: "produce",
        playerId: 0,
        tick: state.tick,
        headquartersId: hq.id,
        kind: "soldier",
      }),
    ).toEqual({ ok: false, reason: "Unit capacity reached." });
  });
});
