import { describe, expect, it } from "vitest";
import type {
  Entity,
  EntityKind,
  GameState,
  PlayerId,
  UnitDefinition,
} from "@bac/shared";
import {
  DEFINITIONS,
  POPULATION_LIMIT,
  tileCenter,
  validateDefinitions,
} from "@bac/content";
import {
  createGame,
  headquarters,
  observe,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import { exploreAll } from "./explore";

const KIND = "troop-transport";
const TRANSPORT = DEFINITIONS[KIND];

/** The definitions with one kind's entry changed. */
const withKind = (kind: EntityKind, change: Partial<UnitDefinition>) => ({
  ...DEFINITIONS,
  [kind]: { ...DEFINITIONS[kind], ...change },
});

/** Both headquarters on an explored battlefield, nothing else. */
function battlefield(): GameState {
  const state = createGame();
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  return exploreAll(state);
}

function place(
  state: GameState,
  kind: EntityKind,
  owner: PlayerId,
  tileX: number,
  tileY: number,
): Entity {
  const entity = spawnEntity(state, kind, owner, tileCenter(tileX, tileY));
  entity.order = { type: "idle" };
  return entity;
}

describe("the Troop Transport's definition (#392)", () => {
  it("is a fast, fragile, unarmed unit with room for four Sentinels", () => {
    expect(TRANSPORT.behavior).toBe("transport");
    expect(TRANSPORT.transport).toEqual({ capacity: 4 });
    expect(TRANSPORT.damage).toBe(0);
    expect(TRANSPORT.weapon).toBeNull();
    expect(TRANSPORT.speed).toBeGreaterThan(DEFINITIONS.soldier.speed);
    expect(TRANSPORT.layer ?? "ground").toBe("ground");
    expect(() => validateDefinitions(DEFINITIONS)).not.toThrow();
  });

  it("rejects a transport that fights, flies, has no room, or is not one", () => {
    expect(() =>
      validateDefinitions(
        withKind(KIND, { damage: 5, range: 3000, cooldown: 10 }),
      ),
    ).toThrow(`Invalid ${KIND}.transport`);
    expect(() => validateDefinitions(withKind(KIND, { layer: "air" }))).toThrow(
      `Invalid ${KIND}.transport`,
    );
    for (const capacity of [0, -1, 2.5])
      expect(() =>
        validateDefinitions(withKind(KIND, { transport: { capacity } })),
      ).toThrow(`Invalid ${KIND}.transport`);
    expect(() =>
      validateDefinitions(withKind("soldier", { transport: { capacity: 4 } })),
    ).toThrow("Invalid soldier.transport");
    expect(() =>
      validateDefinitions(withKind(KIND, { transport: undefined })),
    ).toThrow(`Invalid ${KIND}.transport`);
  });
});

describe("a Troop Transport on the field (#392)", () => {
  it("is produced at the headquarters like any unit and refunded on cancel", () => {
    const state = battlefield();
    state.players[0].credits = 1000;
    const hq = headquarters(state, 0)!;
    const before = state.players[0].credits;
    expect(
      submitCommand(state, {
        type: "produce",
        playerId: 0,
        tick: state.tick,
        headquartersId: hq.id,
        kind: KIND,
      }).ok,
    ).toBe(true);
    step(state);
    expect(state.players[0].credits).toBeLessThanOrEqual(
      before - TRANSPORT.cost,
    );
    for (let i = 0; i < TRANSPORT.buildTicks + 20; i++) step(state);
    expect(state.entities.some((e) => e.kind === KIND && e.owner === 0)).toBe(
      true,
    );
  });

  it("drives where it is sent and never fights", () => {
    const state = battlefield();
    const hq = headquarters(state, 0)!;
    const hx = Math.floor(hq.x / 1000),
      hy = Math.floor(hq.y / 1000);
    const jeep = place(state, KIND, 0, hx + 4, hy);
    const enemy = place(state, "tank", 1, hx + 6, hy);
    enemy.nextAttack = Number.MAX_SAFE_INTEGER;
    const point = tileCenter(hx + 10, hy);
    expect(
      submitCommand(state, {
        type: "move",
        playerId: 0,
        tick: state.tick,
        entityIds: [jeep.id],
        destination: point,
      }),
    ).toEqual({ ok: true });
    // The command is applied on the next step.
    step(state);
    expect(jeep.order.type).toBe("move");
    for (let i = 0; i < 1500 && jeep.order.type === "move"; i++) step(state);
    expect(jeep.order).toEqual({ type: "idle" });
    expect(Math.hypot(jeep.x - point.x, jeep.y - point.y)).toBeLessThan(1500);
    expect(enemy.health).toBe(enemy.maxHealth);
  });
});

/** The headquarters tile of `owner`, for placing things on open ground. */
function base(state: GameState, owner: PlayerId) {
  const hq = headquarters(state, owner)!;
  return { x: Math.floor(hq.x / 1000), y: Math.floor(hq.y / 1000) };
}

const board = (
  state: GameState,
  owner: PlayerId,
  entityIds: number[],
  transportId: number,
) =>
  submitCommand(state, {
    type: "board",
    playerId: owner,
    tick: state.tick,
    entityIds,
    transportId,
  });

describe("boarding a Troop Transport (#392)", () => {
  function setup(sentinels: number) {
    const state = battlefield();
    const { x, y } = base(state, 0);
    const jeep = place(state, KIND, 0, x + 5, y);
    const crew = Array.from({ length: sentinels }, (_, i) =>
      place(state, "soldier", 0, x + 5 + (i % 2), y + 2 + Math.floor(i / 2)),
    );
    return { state, jeep, crew };
  }

  it("takes Sentinels off the field and keeps their ids, owner and health", () => {
    const { state, jeep, crew } = setup(2);
    crew[0]!.health = 60;
    const ids = crew.map((e) => e.id);
    expect(board(state, 0, ids, jeep.id)).toEqual({ ok: true });
    for (let i = 0; i < 400 && jeep.passengers?.length !== 2; i++) step(state);
    expect(jeep.passengers?.map((e) => e.id).sort()).toEqual([...ids].sort());
    expect(jeep.passengers![0]).toMatchObject({ owner: 0, health: 60 });
    for (const id of ids)
      expect(state.entities.some((e) => e.id === id)).toBe(false);
  });

  it("refuses an order to a Sentinel that is already aboard", () => {
    const { state, jeep, crew } = setup(1);
    board(state, 0, [crew[0]!.id], jeep.id);
    for (let i = 0; i < 400 && !jeep.passengers?.length; i++) step(state);
    const result = submitCommand(state, {
      type: "move",
      playerId: 0,
      tick: state.tick,
      entityIds: [crew[0]!.id],
      destination: tileCenter(40, 40),
    });
    expect(result.ok).toBe(false);
  });

  it("holds four and sends the fifth away with a reason", () => {
    const { state, jeep, crew } = setup(5);
    const ids = crew.map((e) => e.id);
    expect(board(state, 0, ids, jeep.id)).toEqual({ ok: true });
    for (let i = 0; i < 800; i++) step(state);
    expect(jeep.passengers).toHaveLength(4);
    const left = crew.filter((e) => state.entities.includes(e));
    expect(left).toHaveLength(1);
    expect(left[0]!.order).toEqual({ type: "idle" });
    expect(board(state, 0, [left[0]!.id], jeep.id)).toEqual({
      ok: false,
      reason: "The Troop Transport is full.",
    });
  });

  it("refuses what cannot board, with a reason", () => {
    const { state, jeep, crew } = setup(1);
    const { x, y } = base(state, 0);
    const tank = place(state, "tank", 0, x + 8, y + 3);
    const enemy = place(state, "soldier", 1, x + 9, y + 3);
    const rival = place(state, KIND, 1, x + 9, y);
    const own = crew[0]!.id;
    expect(board(state, 0, [tank.id], jeep.id)).toEqual({
      ok: false,
      reason: "Only Sentinels can board.",
    });
    expect(board(state, 0, [enemy.id], jeep.id)).toEqual({
      ok: false,
      reason: "Only Sentinels can board.",
    });
    expect(board(state, 0, [own, own], jeep.id)).toEqual({
      ok: false,
      reason: "Only Sentinels can board.",
    });
    expect(board(state, 0, [], jeep.id)).toEqual({
      ok: false,
      reason: "Select your Sentinels.",
    });
    for (const transportId of [rival.id, tank.id, 99999])
      expect(board(state, 0, [own], transportId)).toEqual({
        ok: false,
        reason: "Select your Troop Transport.",
      });
  });

  it("drops the order when the transport is destroyed before they arrive", () => {
    const { state, jeep, crew } = setup(1);
    board(state, 0, [crew[0]!.id], jeep.id);
    step(state);
    jeep.health = 0;
    step(state);
    step(state);
    expect(crew[0]!.order).toEqual({ type: "idle" });
    expect(state.entities).toContain(crew[0]);
  });
});

describe("unloading a Troop Transport (#392)", () => {
  const unload = (state: GameState, owner: PlayerId, ids: number[]) =>
    submitCommand(state, {
      type: "unload",
      playerId: owner,
      tick: state.tick,
      entityIds: ids,
    });

  /** A transport with `n` Sentinels aboard, on open ground beside the base. */
  function loaded(n: number, owner: PlayerId = 0) {
    const state = battlefield();
    const { x, y } = base(state, owner);
    const sign = owner === 0 ? 1 : -1;
    const jeep = place(state, KIND, owner, x + sign * 5, y);
    const crew = Array.from({ length: n }, (_, i) =>
      place(state, "soldier", owner, x + sign * 5, y + sign * (2 + i)),
    );
    board(
      state,
      owner,
      crew.map((e) => e.id),
      jeep.id,
    );
    for (let i = 0; i < 800 && (jeep.passengers?.length ?? 0) < n; i++)
      step(state);
    return { state, jeep, crew };
  }

  it.each([0, 1] as const)(
    "puts every Sentinel back on free tiles around it, idle (owner %i)",
    (owner) => {
      const { state, jeep, crew } = loaded(4, owner);
      crew[1]!.health = 50;
      expect(unload(state, owner, [jeep.id])).toEqual({ ok: true });
      step(state);
      expect(jeep.passengers).toBeUndefined();
      const out = crew.map((e) => state.entities.find((s) => s.id === e.id)!);
      expect(out.every(Boolean)).toBe(true);
      expect(out[1]!.health).toBe(50);
      expect(out.every((e) => e.owner === owner)).toBe(true);
      expect(out.every((e) => e.order.type === "idle")).toBe(true);
      const spots = new Set(out.map((e) => `${e.x},${e.y}`));
      expect(spots.size).toBe(4);
      for (const e of out)
        expect(Math.hypot(e.x - jeep.x, e.y - jeep.y)).toBeLessThan(3000);
    },
  );

  it("refuses with a reason when nobody is aboard, it is not yours, or there is no room", () => {
    const empty = loaded(0);
    expect(unload(empty.state, 0, [empty.jeep.id])).toEqual({
      ok: false,
      reason: "Nobody is aboard.",
    });
    expect(unload(empty.state, 1, [empty.jeep.id])).toEqual({
      ok: false,
      reason: "Select your Troop Transport.",
    });
    expect(unload(empty.state, 0, [])).toEqual({
      ok: false,
      reason: "Select your Troop Transport.",
    });
    const { state, jeep } = loaded(2);
    // Fill every tile within two of the transport with idle Tanks.
    const { x, y } = {
      x: Math.floor(jeep.x / 1000),
      y: Math.floor(jeep.y / 1000),
    };
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++)
        if (dx !== 0 || dy !== 0) place(state, "tank", 0, x + dx, y + dy);
    expect(unload(state, 0, [jeep.id])).toEqual({
      ok: false,
      reason: "No free tile to unload on.",
    });
    expect(jeep.passengers).toHaveLength(2);
  });

  it("unloads as many as fit and keeps the rest aboard", () => {
    const { state, jeep } = loaded(4);
    const { x, y } = {
      x: Math.floor(jeep.x / 1000),
      y: Math.floor(jeep.y / 1000),
    };
    // Block all but the first free tile by filling the outer ring and most of the inner.
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++)
        if ((dx !== 0 || dy !== 0) && !(dx === -1 && dy === -1))
          place(state, "tank", 0, x + dx, y + dy);
    expect(unload(state, 0, [jeep.id])).toEqual({ ok: true });
    step(state);
    expect(jeep.passengers?.length).toBeGreaterThan(0);
    expect(jeep.passengers!.length).toBeLessThan(4);
  });
});

describe("passengers and the rest of the game (#392)", () => {
  function loadedBlue(sentinels: number) {
    const state = battlefield();
    const { x, y } = base(state, 0);
    const jeep = place(state, KIND, 0, x + 5, y);
    const crew = Array.from({ length: sentinels }, (_, i) =>
      place(state, "soldier", 0, x + 5, y + 2 + i),
    );
    board(
      state,
      0,
      crew.map((e) => e.id),
      jeep.id,
    );
    for (let i = 0; i < 800 && (jeep.passengers?.length ?? 0) < sentinels; i++)
      step(state);
    return { state, jeep };
  }

  const produceSoldier = (state: GameState) =>
    submitCommand(state, {
      type: "produce",
      playerId: 0,
      tick: state.tick,
      headquartersId: headquarters(state, 0)!.id,
      kind: "soldier",
    });

  it("counts Sentinels aboard against the unit limit", () => {
    const { state, jeep } = loadedBlue(2);
    state.players[0].credits = 100000;
    const onField = () =>
      state.entities.filter((e) => e.owner === 0 && e.kind !== "headquarters")
        .length;
    // Fill up to one short of the limit counting the two aboard.
    const { x, y } = base(state, 0);
    for (let i = 0; onField() + 2 < POPULATION_LIMIT - 1; i++)
      place(state, "tank", 0, x + 6 + (i % 20), y + 8 + Math.floor(i / 20));
    expect(produceSoldier(state)).toEqual({ ok: true });
    state.commands = [];
    place(state, "tank", 0, x + 30, y + 12);
    expect(produceSoldier(state)).toEqual({
      ok: false,
      reason: "Unit capacity reached.",
    });
    // The same field without the two aboard would still have room.
    jeep.passengers = [];
    expect(produceSoldier(state)).toEqual({ ok: true });
  });

  it("hides who rides in an enemy transport, but not from its owner", () => {
    const { state, jeep } = loadedBlue(2);
    const own = observe(state, 0).entities.find((e) => e.id === jeep.id)!;
    expect(own.passengers).toHaveLength(2);
    // Put the transport inside red's sight so it is observed at all.
    const seenByRed = observe(
      { ...state, explored: [state.explored[0], state.explored[0]] },
      1,
    ).entities.find((e) => e.id === jeep.id);
    expect(seenByRed?.passengers).toBeUndefined();
  });
});
