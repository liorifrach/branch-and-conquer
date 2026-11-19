import { describe, expect, it } from "vitest";
import {
  DRONE_CENTER_DAMAGE,
  DRONE_EDGE_DAMAGE,
  DRONE_HEALTH,
  DRONE_MAX_STOCK,
  DRONE_RENEW_TICKS,
  DRONE_SPEED,
  DRONE_START_STOCK,
  tileCenter,
} from "@bac/content";
import type { Entity, GameState, PlayerId, UnitKind } from "@bac/shared";
import {
  createGame,
  dronesReady,
  hashState,
  headquarters,
  restore,
  serialize,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import { SkirmishOpponent } from "@bac/computer-ai";
import { FIRST_DRONE_TICK } from "../../computer-ai/src/drone-target";
import { advance } from "./index";
import { HIDDEN_SOURCE, observe } from "@bac/simulation";

// Strike drones (#159): a renewable stock launched from the headquarters at
// a tile, exploding there for heavy, local damage. Headquarters are immune,
// friendly fire is on, and rifles in range shoot drones down in flight.

/** The battlefield with only the two headquarters. */
function battlefield(): GameState {
  const state = createGame();
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  return state;
}

function launch(
  state: GameState,
  tileX: number,
  tileY: number,
  owner: PlayerId = 0,
) {
  return {
    type: "launch-drone" as const,
    tick: state.tick,
    playerId: owner,
    headquartersId: headquarters(state, owner)!.id,
    tileX,
    tileY,
  };
}

function place(
  state: GameState,
  kind: UnitKind | "turret",
  owner: PlayerId,
  tileX: number,
  tileY: number,
): Entity {
  const entity = spawnEntity(state, kind, owner, tileCenter(tileX, tileY));
  entity.order = { type: "idle" };
  return entity;
}

/** Steps until no drone is in flight (or `limit` ticks pass). */
function untilLanded(state: GameState, limit = 400): number {
  let ticks = 0;
  do {
    step(state);
    ticks++;
  } while (state.drones.length && ticks < limit);
  return ticks;
}

describe("strike drone stock", () => {
  it("starts with one drone, earns one a minute, and holds at most three", () => {
    expect(DRONE_RENEW_TICKS).toBe(1200);
    expect(DRONE_MAX_STOCK).toBe(3);
    const state = battlefield();
    expect(state.players.map((p) => p.drones)).toEqual([
      DRONE_START_STOCK,
      DRONE_START_STOCK,
    ]);
    advance(state, DRONE_RENEW_TICKS);
    expect(state.players[0].drones).toBe(DRONE_START_STOCK);
    advance(state, 1);
    expect(state.players[0].drones).toBe(DRONE_START_STOCK + 1);
    advance(state, DRONE_RENEW_TICKS);
    expect(state.players[0].drones).toBe(DRONE_START_STOCK + 2);
    advance(state, DRONE_RENEW_TICKS * 3);
    expect(state.players.map((p) => p.drones)).toEqual([
      DRONE_MAX_STOCK,
      DRONE_MAX_STOCK,
    ]);
  });

  it("spending from a full stock starts the clock from that moment", () => {
    const state = battlefield();
    state.players[0].drones = DRONE_MAX_STOCK;
    advance(state, 50);
    expect(submitCommand(state, launch(state, 30, 3)).ok).toBe(true);
    const launchTick = state.tick;
    step(state);
    expect(state.players[0].drones).toBe(DRONE_MAX_STOCK - 1);
    // One tick short of a full renewal period: still one down.
    advance(state, DRONE_RENEW_TICKS - 1);
    expect(state.tick).toBe(launchTick + DRONE_RENEW_TICKS);
    expect(state.players[0].drones).toBe(DRONE_MAX_STOCK - 1);
    advance(state, 1);
    expect(state.players[0].drones).toBe(DRONE_MAX_STOCK);
  });
});

describe("launching a strike drone", () => {
  it("validates the headquarters, the tile, extra fields and the stock, counting queued launches", () => {
    const state = battlefield();
    const order = launch(state, 20, 10);
    for (const changes of [
      { tileX: -1 },
      { tileX: state.map.width },
      { tileY: state.map.height },
      { tileX: 2.5 },
      { tileY: null },
      { headquartersId: headquarters(state, 1)!.id },
      { headquartersId: 999 },
      { damage: 500 },
    ])
      expect(submitCommand(state, { ...order, ...changes }).ok).toBe(false);
    expect(submitCommand(state, order)).toEqual({ ok: true });
    // The only drone is already committed by the queued launch.
    expect(dronesReady(state, 0)).toBe(0);
    expect(submitCommand(state, launch(state, 21, 10))).toEqual({
      ok: false,
      reason: "No strike drone ready.",
    });
    step(state);
    expect(state.players[0].drones).toBe(0);
    expect(state.drones).toHaveLength(1);
    expect(state.events.some((e) => e.type === "drone-launch")).toBe(true);
  });

  it("flies from the headquarters at a fixed speed and arrives in a few seconds", () => {
    const state = battlefield();
    const hq = headquarters(state, 0)!;
    const target = { x: 30, y: 13 };
    submitCommand(state, launch(state, target.x, target.y));
    step(state);
    // It leaves the headquarters and covers one step in its launch tick.
    const drone = state.drones[0]!;
    expect(Math.hypot(drone.x - hq.x, drone.y - hq.y)).toBeCloseTo(
      DRONE_SPEED,
      -1,
    );
    const center = tileCenter(target.x, target.y);
    const flight = untilLanded(state);
    const expected = Math.ceil(
      Math.hypot(center.x - hq.x, center.y - hq.y) / DRONE_SPEED,
    );
    expect(Math.abs(flight - expected)).toBeLessThanOrEqual(1);
    // About 3 to 5 seconds at 20 ticks per second for a cross-field strike.
    expect(flight).toBeGreaterThanOrEqual(60);
    expect(flight).toBeLessThanOrEqual(100);
    expect(state.events.some((e) => e.type === "drone-impact")).toBe(true);
  });
});

describe("the blast", () => {
  it("hits the target tile hard and the eight around it less, once each, and nothing farther", () => {
    const state = battlefield();
    const center = place(state, "tank", 1, 20, 10);
    const edge = place(state, "tank", 1, 21, 11);
    const outside = place(state, "tank", 1, 22, 10);
    submitCommand(state, launch(state, 20, 10));
    untilLanded(state);
    expect(center.maxHealth - center.health).toBe(DRONE_CENTER_DAMAGE);
    expect(edge.maxHealth - edge.health).toBe(DRONE_EDGE_DAMAGE);
    expect(outside.health).toBe(outside.maxHealth);
  });

  it("never damages a headquarters, but hits a building on any covered tile once", () => {
    const state = battlefield();
    const enemyHq = headquarters(state, 1)!;
    const turret = place(state, "turret", 1, 31, 15);
    turret.construction = 5; // Inactive, so it does not shoot the drone down.
    const tileX = Math.floor(enemyHq.x / 1000),
      tileY = Math.floor(enemyHq.y / 1000);
    state.players[0].drones = 2;
    submitCommand(state, launch(state, tileX, tileY));
    submitCommand(state, launch(state, 32, 15));
    untilLanded(state);
    expect(enemyHq.health).toBe(enemyHq.maxHealth);
    // The turret's single tile sits beside the second drone's target.
    expect(turret.maxHealth - turret.health).toBe(DRONE_EDGE_DAMAGE);
  });

  it("hits your own units too, and shields absorb it first", () => {
    const state = battlefield();
    const own = place(state, "harvester", 0, 20, 10);
    // Both are the launcher's own: friendly fire is on.
    const shielded = place(state, "shielded-sentinel", 0, 20, 11);
    submitCommand(state, launch(state, 20, 10));
    untilLanded(state);
    expect(own.maxHealth - own.health).toBe(DRONE_CENTER_DAMAGE);
    expect(shielded.maxShield - shielded.shield).toBe(
      Math.min(shielded.maxShield, DRONE_EDGE_DAMAGE),
    );
    expect(shielded.maxHealth - shielded.health).toBe(
      Math.max(0, DRONE_EDGE_DAMAGE - shielded.maxShield),
    );
  });
});

describe("interception", () => {
  it("rifles in range shoot a drone down; it deals no damage and stays spent", () => {
    const state = battlefield();
    const target = place(state, "tank", 1, 30, 13);
    // Two turrets on the flight path, ready to fire.
    place(state, "turret", 1, 20, 12);
    place(state, "turret", 1, 20, 14);
    submitCommand(state, launch(state, 30, 13));
    untilLanded(state);
    expect(state.events.some((e) => e.type === "drone-down")).toBe(true);
    expect(state.events.some((e) => e.type === "intercept")).toBe(true);
    expect(state.events.some((e) => e.type === "drone-impact")).toBe(false);
    expect(target.health).toBe(target.maxHealth);
    expect(state.players[0].drones).toBe(0);
  });

  it("cannons cannot hit a drone, so a Tank on the path does not stop it", () => {
    const state = battlefield();
    const target = place(state, "tank", 1, 30, 13);
    place(state, "tank", 1, 20, 12);
    submitCommand(state, launch(state, 30, 13));
    untilLanded(state);
    expect(state.events.some((e) => e.type === "drone-down")).toBe(false);
    expect(target.maxHealth - target.health).toBe(DRONE_CENTER_DAMAGE);
  });

  it("a squad of three Sentinels cannot stop a drone aimed at it; a fourth can", () => {
    const run = (guards: number) => {
      const state = battlefield();
      const squad = Array.from({ length: guards }, (_, i) =>
        place(state, "soldier", 1, 30, 11 + i),
      );
      submitCommand(state, launch(state, 30, 12));
      untilLanded(state);
      return {
        down: state.events.some((e) => e.type === "drone-down"),
        hurt: squad.filter((u) => u.health < u.maxHealth).length,
      };
    };
    expect(run(3)).toEqual({ down: false, hurt: 3 });
    expect(run(4).down).toBe(true);
    expect(DRONE_HEALTH).toBeGreaterThan(3 * 13);
    expect(DRONE_HEALTH).toBeLessThanOrEqual(4 * 13);
  });
});

describe("counterplay and balance trials", () => {
  it("an army that moves out of the marker after launch takes no damage", () => {
    const state = battlefield();
    const squad = [0, 1, 2].map((i) => place(state, "soldier", 1, 32, 12 + i));
    submitCommand(state, launch(state, 32, 13));
    step(state);
    // The defender sees the marker and steps three tiles away.
    submitCommand(state, {
      type: "move",
      tick: state.tick,
      playerId: 1,
      entityIds: squad.map((u) => u.id),
      destination: tileCenter(32, 18),
    });
    untilLanded(state);
    expect(state.events.some((e) => e.type === "drone-impact")).toBe(true);
    for (const unit of squad) expect(unit.health).toBe(unit.maxHealth);
  });

  it("an opening strike on a Harvester does not erase the economy", () => {
    const run = (strike: boolean) => {
      const state = createGame();
      const harvester = state.entities.find(
        (e) => e.owner === 1 && e.kind === "harvester",
      )!;
      if (strike)
        submitCommand(
          state,
          launch(
            state,
            Math.floor(harvester.x / 1000),
            Math.floor(harvester.y / 1000),
          ),
        );
      advance(state, 1200, [1]);
      return {
        gathered: state.players[1].gathered,
        harvesters: state.entities.filter(
          (e) => e.owner === 1 && e.kind === "harvester",
        ).length,
      };
    };
    const held = run(false),
      spent = run(true);
    // One drone cannot destroy a full-health Harvester: the economy keeps
    // running, and first-minute income stays within a fifth of the held case.
    expect(DRONE_CENTER_DAMAGE).toBeLessThan(280);
    expect(spent.harvesters).toBe(held.harvesters);
    expect(spent.gathered).toBeGreaterThanOrEqual(held.gathered * 0.8);
  });
});

describe("replay and snapshots", () => {
  function scripted(state: GameState) {
    place(state, "soldier", 1, 25, 13);
    place(state, "turret", 1, 15, 4);
    submitCommand(state, launch(state, 25, 13));
    advance(state, 40);
    submitCommand(state, launch(state, 16, 4, 1));
  }

  it("is deterministic, and a snapshot taken mid-flight continues identically", () => {
    const a = battlefield(),
      b = battlefield();
    scripted(a);
    scripted(b);
    expect(a.drones.length).toBeGreaterThan(0);
    const copy = restore(serialize(a));
    advance(a, 300);
    advance(b, 300);
    advance(copy, 300);
    expect(hashState(b)).toBe(hashState(a));
    expect(hashState(copy)).toBe(hashState(a));
  });

  it("restores snapshots made before drones with the opening stock", () => {
    const state = battlefield();
    advance(state, 100);
    const legacy = JSON.parse(serialize(state)) as Record<string, unknown> & {
      players: Record<string, unknown>[];
    };
    delete legacy.drones;
    for (const player of legacy.players) {
      delete player.drones;
      delete player.nextDroneTick;
    }
    const restored = restore(JSON.stringify(legacy));
    expect(restored.drones).toEqual([]);
    expect(restored.players.map((p) => p.drones)).toEqual([1, 1]);
    expect(restored.players[0].nextDroneTick).toBe(100 + DRONE_RENEW_TICKS);
    const corrupt = JSON.parse(serialize(state));
    corrupt.players[0].drones = DRONE_MAX_STOCK + 1;
    expect(() => restore(JSON.stringify(corrupt))).toThrow();
  });
});

describe("the opponent's drone strategy", () => {
  const ai = new SkirmishOpponent();
  /** The opponent's launch this decision, if any. */
  const decision = (state: GameState) =>
    ai.commands(state, 1).find((c) => c.type === "launch-drone");
  /** A battlefield past the opening, the opponent holding `stock` drones. */
  function midgame(stock = 1): GameState {
    const state = battlefield();
    state.tick = FIRST_DRONE_TICK;
    state.players[1].drones = stock;
    // It has scouted the whole field; the fog case is tested on its own.
    state.explored[1].fill(1);
    return state;
  }

  it("never aims at enemies on ground it has not explored", () => {
    const state = midgame(DRONE_MAX_STOCK);
    state.explored[1].fill(0);
    for (const y of [12, 13, 14]) place(state, "soldier", 0, 24, y);
    place(state, "turret", 0, 12, 20);
    expect(decision(state)).toBeUndefined();
  });

  it("keeps its drone through the opening", () => {
    const state = battlefield();
    for (const y of [12, 13, 14]) place(state, "soldier", 0, 24, y);
    expect(decision(state)).toBeUndefined();
  });

  it("strikes a cluster of three through the same command, aimed at its middle", () => {
    const state = midgame();
    for (const y of [12, 13, 14]) place(state, "soldier", 0, 24, y);
    const commands = ai.commands(state, 1);
    // The middle of the column catches all three; an end tile only two.
    expect(commands.find((c) => c.type === "launch-drone")).toMatchObject({
      playerId: 1,
      tileX: 24,
      tileY: 13,
    });
    for (const command of commands)
      expect(submitCommand(state, command)).toEqual({ ok: true });
    untilLanded(state);
    expect(state.events.some((e) => e.type === "drone-impact")).toBe(true);
  });

  it("saves its drone for a pair far from its base, but strikes the same pair near it", () => {
    const far = midgame();
    place(far, "soldier", 0, 20, 13);
    place(far, "soldier", 0, 20, 14);
    expect(decision(far)).toBeUndefined();
    const near = midgame();
    // Within eight tiles of the red headquarters at (34, 14).
    place(near, "soldier", 0, 29, 13);
    place(near, "soldier", 0, 29, 14);
    expect(decision(near)).toMatchObject({ tileX: 29 });
  });

  it("breaks a lone Turret or Sniper Tower with a drone", () => {
    const state = midgame();
    place(state, "turret", 0, 12, 20);
    expect(decision(state)).toMatchObject({ tileX: 12, tileY: 20 });
  });

  it("with a full stock it spends on any worthwhile target instead of wasting the renewal", () => {
    const saving = midgame(1);
    place(saving, "harvester", 0, 15, 8);
    expect(decision(saving)).toBeUndefined();
    const full = midgame(DRONE_MAX_STOCK);
    place(full, "harvester", 0, 15, 8);
    expect(decision(full)).toMatchObject({ tileX: 15, tileY: 8 });
  });

  it("never catches its own pieces, never aims at headquarters, and never doubles up on a tile", () => {
    const own = midgame(DRONE_MAX_STOCK);
    for (const y of [12, 13, 14]) place(own, "soldier", 0, 24, y);
    place(own, "soldier", 1, 25, 13);
    expect(decision(own)).toBeUndefined();

    const headquartersOnly = midgame(DRONE_MAX_STOCK);
    expect(decision(headquartersOnly)).toBeUndefined();

    const aimed = midgame(DRONE_MAX_STOCK);
    place(aimed, "turret", 0, 12, 20);
    aimed.drones.push({
      id: aimed.nextId++,
      owner: 1,
      headquartersId: headquarters(aimed, 1)!.id,
      x: 30000,
      y: 15000,
      tileX: 12,
      tileY: 20,
      health: DRONE_HEALTH,
      launchTick: aimed.tick,
    });
    expect(decision(aimed)).toBeUndefined();
  });

  it("in a full computer-versus-computer match both sides use drones legally", () => {
    const state = createGame();
    const launches = [0, 0];
    const both = new SkirmishOpponent();
    for (let i = 0; i < 9000 && state.outcome === "playing"; i++) {
      for (const playerId of [0, 1] as const)
        for (const command of both.commands(state, playerId)) {
          const result = submitCommand(state, command);
          if (command.type === "launch-drone") {
            expect(result).toEqual({ ok: true });
            launches[playerId]!++;
          }
        }
      step(state);
    }
    expect(launches[0]).toBeGreaterThan(0);
    expect(launches[1]).toBeGreaterThan(0);
  });
});

describe("strike drones under fog of war", () => {
  it("the other side sees an enemy drone only over or aimed at explored ground, with no stock or hidden headquarters id", () => {
    const state = battlefield();
    // A target in the middle, out of sight of the red base; red's
    // exploration is cleared after the tick's vision, so red has seen none.
    submitCommand(state, launch(state, 20, 13));
    step(state);
    state.explored[1].fill(0);
    const drone = state.drones[0]!;
    // Nothing of it reaches red while both the drone and its target are in
    // red's shroud, and blue's stock is private either way.
    expect(observe(state, 1).drones).toEqual([]);
    expect(observe(state, 1).players[0].drones).toBe(0);
    expect(observe(state, 0).drones).toHaveLength(1);
    // Red has seen the target tile: the drone and its marker appear, but
    // the unobserved blue headquarters is not named.
    state.explored[1][13 * state.map.width + 20] = 1;
    const seen = observe(state, 1).drones;
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ id: drone.id, tileX: 20, tileY: 13 });
    expect(seen[0]!.headquartersId).toBe(HIDDEN_SOURCE);
    // Once red can see the blue headquarters, its id is no secret.
    const blueHq = headquarters(state, 0)!;
    state.explored[1][
      Math.floor(blueHq.y / 1000) * state.map.width +
        Math.floor(blueHq.x / 1000)
    ] = 1;
    expect(observe(state, 1).drones[0]!.headquartersId).toBe(blueHq.id);
  });

  it("a drone explores the ground around it, so the strike shows what it hit", () => {
    const state = battlefield();
    const index = (x: number, y: number) => y * state.map.width + x;
    expect(state.explored[0][index(30, 13)]).toBe(0);
    submitCommand(state, launch(state, 30, 13));
    untilLanded(state);
    for (const [x, y] of [
      [30, 13],
      [29, 12],
      [31, 14],
      [20, 13],
    ] as const)
      expect(state.explored[0][index(x, y)]).toBe(1);
  });

  it("only a side that has explored the drone's tile can shoot it down", () => {
    const run = (blind: boolean) => {
      const state = battlefield();
      place(state, "turret", 1, 20, 12);
      place(state, "turret", 1, 20, 14);
      submitCommand(state, launch(state, 30, 13));
      for (let i = 0; i < 400 && (i === 0 || state.drones.length); i++) {
        // A blind defender: red's exploration is cleared before each tick,
        // so its turrets never observe the drone when it is their turn.
        if (blind) state.explored[1].fill(0);
        step(state);
      }
      return state.events.some((e) => e.type === "drone-down");
    };
    expect(run(false)).toBe(true);
    expect(run(true)).toBe(false);
  });
});
