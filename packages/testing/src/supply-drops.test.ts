import { describe, expect, it } from "vitest";
import {
  FOOTPRINT,
  SUPPLY_DROP,
  VERDANT_DIVIDE_SUPPLY_SITES,
  createBattlefield,
  tileCenter,
  validateSupplySites,
} from "@bac/content";
import {
  TICKS_PER_SECOND,
  type Entity,
  type EntityKind,
  type GameState,
  type PlayerId,
  type Point,
} from "@bac/shared";
import {
  createGame,
  findPath,
  hashState,
  headquarters,
  restore,
  serialize,
  spawnEntity,
  step,
  supplyDropPhase,
} from "@bac/simulation";
import { advance } from "./index";

/** The tick whose step announces the first drop. */
const ANNOUNCE = SUPPLY_DROP.firstLandTick - SUPPLY_DROP.noticeTicks;
const CAPTURE = SUPPLY_DROP.captureTicks;
/** Match time in ticks: `seconds(90)` is 1:30. */
const seconds = (s: number) => s * TICKS_PER_SECOND;

/** Only both headquarters remain, so nothing else captures, fights or earns. */
function battlefield(seed?: number): GameState {
  const state = createGame(seed);
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  return state;
}

function stepTo(state: GameState, tick: number): void {
  while (state.tick < tick) step(state);
}

function stepTimes(state: GameState, ticks: number): void {
  for (let i = 0; i < ticks; i++) step(state);
}

function credits(state: GameState): [number, number] {
  return [state.players[0].credits, state.players[1].credits];
}

interface Drop {
  announcedAt: number;
  tileX: number;
  tileY: number;
  landTick: number;
}

/**
 * The first `count` drops of an otherwise empty battlefield: the tick whose
 * step announced each one, its site and its landing tick.
 */
function schedule(seed: number, count: number): Drop[] {
  const state = battlefield(seed);
  const drops: Drop[] = [];
  let previous = state.supplyDrop;
  const limit = ANNOUNCE + count * SUPPLY_DROP.intervalTicks + 1;
  while (drops.length < count && state.tick < limit) {
    step(state);
    const drop = state.supplyDrop;
    if (drop && previous === null)
      drops.push({
        announcedAt: state.tick - 1,
        tileX: drop.tileX,
        tileY: drop.tileY,
        landTick: drop.landTick,
      });
    previous = drop;
  }
  return drops;
}

const isSite = (tile: { tileX: number; tileY: number }) =>
  VERDANT_DIVIDE_SUPPLY_SITES.some(
    (site) => site.tileX === tile.tileX && site.tileY === tile.tileY,
  );

/**
 * Puts a crate that landed 20 ticks ago on a listed site, well inside its
 * lifetime and away from the next announcement, and returns the site centre.
 */
function landed(state: GameState, site = 0): Point {
  const { tileX, tileY } = VERDANT_DIVIDE_SUPPLY_SITES[site]!;
  state.tick = SUPPLY_DROP.firstLandTick + 20;
  state.supplyDrop = {
    tileX,
    tileY,
    landTick: SUPPLY_DROP.firstLandTick,
    holder: null,
    progress: 0,
  };
  return tileCenter(tileX, tileY);
}

/** A piece that never fires, so contested scenarios stay contested. */
function passive(
  state: GameState,
  kind: EntityKind,
  owner: PlayerId,
  at: Point,
  dx = 0,
  dy = 0,
): Entity {
  const entity = spawnEntity(state, kind, owner, {
    x: at.x + dx,
    y: at.y + dy,
  });
  entity.nextAttack = Number.MAX_SAFE_INTEGER;
  if (kind === "harvester") entity.order = { type: "idle" };
  return entity;
}

const other = (owner: PlayerId): PlayerId => (owner === 0 ? 1 : 0);

/**
 * Asserts that `owner` is paid exactly when its `CAPTURE`-th consecutive
 * holding tick is resolved, and not a tick earlier.
 */
function expectCaptureAfterFullHold(state: GameState, owner: PlayerId): void {
  const before = credits(state);
  stepTimes(state, CAPTURE - 1);
  expect(credits(state)).toEqual(before);
  expect(state.supplyDrop).toMatchObject({
    holder: owner,
    progress: CAPTURE - 1,
  });
  step(state);
  const paid = [...before] as [number, number];
  paid[owner] += SUPPLY_DROP.reward;
  expect(credits(state)).toEqual(paid);
  expect(state.supplyDrop).toBeNull();
}

describe("supply drop content", () => {
  it("defines the approved timing, radius and reward", () => {
    expect(SUPPLY_DROP).toEqual({
      firstLandTick: 600,
      intervalTicks: 1800,
      noticeTicks: 300,
      lifetimeTicks: 900,
      captureTicks: 100,
      radius: 1500,
      reward: 250,
    });
    // An unclaimed crate expires before the next one is announced.
    expect(SUPPLY_DROP.noticeTicks + SUPPLY_DROP.lifetimeTicks).toBeLessThan(
      SUPPLY_DROP.intervalTicks,
    );
  });

  it("lists four sites that pass validation on the real map", () => {
    expect(VERDANT_DIVIDE_SUPPLY_SITES).toEqual([
      { tileX: 20, tileY: 3 },
      { tileX: 20, tileY: 10 },
      { tileX: 19, tileY: 17 },
      { tileX: 19, tileY: 24 },
    ]);
    expect(() =>
      validateSupplySites(createBattlefield(), VERDANT_DIVIDE_SUPPLY_SITES),
    ).not.toThrow();
  });

  // Each rejected list adds one bad pair (closed under the half turn) to the
  // valid sites, so only the named defect can cause the rejection.
  const map = createBattlefield();
  const mirror = (tileX: number, tileY: number) => ({
    tileX: map.width - 1 - tileX,
    tileY: map.height - 1 - tileY,
  });
  const withPair = (tileX: number, tileY: number) => [
    ...VERDANT_DIVIDE_SUPPLY_SITES,
    { tileX, tileY },
    mirror(tileX, tileY),
  ];
  it.each([
    ["an empty list", []],
    ["a tile outside the map", withPair(-1, 5)],
    ["a fractional tile", withPair(20.5, 10)],
    ["a rock tile", withPair(17, 3)],
    ["a crystal deposit tile", withPair(20, 7)],
    ["a headquarters footprint tile", withPair(5, 13)],
    ["a headquarters exit-ring tile", withPair(7, 13)],
    [
      "a list that is not closed under the half turn",
      [{ tileX: 20, tileY: 10 }],
    ],
  ])("site validation rejects %s", (_name, sites) => {
    expect(() => validateSupplySites(createBattlefield(), sites)).toThrow();
  });

  it("every site is equally far from both headquarters on the real map", () => {
    const state = createGame();
    const ring = FOOTPRINT.headquarters + 1;
    const exits = (owner: PlayerId) => {
      const hq = headquarters(state, owner)!;
      const x = Math.floor(hq.x / 1000),
        y = Math.floor(hq.y / 1000);
      const tiles: Point[] = [];
      for (let dy = -ring; dy <= ring; dy++)
        for (let dx = -ring; dx <= ring; dx++)
          if (
            Math.max(Math.abs(dx), Math.abs(dy)) === ring &&
            state.map.terrain[(y + dy) * state.map.width + x + dx] === 0
          )
            tiles.push(tileCenter(x + dx, y + dy));
      // The exit facing the enemy: east of Blue's base, west of Red's.
      const facing = tileCenter(x + (owner === 0 ? ring : -ring), y);
      return { tiles, facing };
    };
    const lengths = VERDANT_DIVIDE_SUPPLY_SITES.map(({ tileX, tileY }) => {
      const site = tileCenter(tileX, tileY);
      const shortest = (owner: PlayerId) =>
        Math.min(
          ...exits(owner).tiles.map((from) => {
            const length = findPath(state, from, site).length;
            return length > 0 ? length : Infinity;
          }),
        );
      const facing = (owner: PlayerId) =>
        findPath(state, exits(owner).facing, site).length;
      expect(facing(0)).toBeGreaterThan(0);
      expect(facing(0)).toBe(facing(1));
      expect(shortest(0)).toBeLessThan(Infinity);
      expect(shortest(0)).toBe(shortest(1));
      return facing(0);
    });
    // The lengths stated when the issue was claimed.
    expect(lengths).toEqual([23, 16, 16, 23]);
  });
});

describe("supply drop schedule", () => {
  it("announces nothing before 0:15, then lands the first crate at 0:30", () => {
    const state = battlefield();
    const seedState = state.randomState;
    while (state.tick < ANNOUNCE) {
      step(state);
      expect(state.supplyDrop).toBeNull();
    }
    expect(state.randomState).toBe(seedState);
    expect(supplyDropPhase(state)).toEqual({ phase: "none" });
    // The step resolving tick 0:15 announces the drop for 0:30.
    expect(state.tick).toBe(seconds(15));
    step(state);
    expect(state.randomState).not.toBe(seedState);
    expect(state.supplyDrop).toEqual({
      tileX: expect.any(Number),
      tileY: expect.any(Number),
      landTick: seconds(30),
      holder: null,
      progress: 0,
    });
    expect(isSite(state.supplyDrop!)).toBe(true);
    expect(supplyDropPhase(state)).toEqual({
      phase: "announced",
      ticksRemaining: SUPPLY_DROP.firstLandTick - state.tick,
    });
    // Nothing is captured before landing, even with a unit on the site.
    passive(
      state,
      "soldier",
      0,
      tileCenter(state.supplyDrop!.tileX, state.supplyDrop!.tileY),
    );
    stepTo(state, SUPPLY_DROP.firstLandTick);
    expect(state.supplyDrop).toMatchObject({ holder: null, progress: 0 });
    expect(credits(state)).toEqual([360, 360]);
  });

  it("repeats every interval, advances the generator only at announcements, and is stable per seed", () => {
    const drops = schedule(2026, 4);
    expect(drops).toHaveLength(4);
    // Announced at 0:15, 1:45, 3:15 and 4:45; landing 15 s later.
    expect(drops.map((d) => d.announcedAt)).toEqual(
      [15, 105, 195, 285].map(seconds),
    );
    expect(drops.map((d) => d.landTick)).toEqual(
      [30, 120, 210, 300].map(seconds),
    );
    drops.forEach((drop, k) => {
      expect(drop.announcedAt).toBe(ANNOUNCE + k * SUPPLY_DROP.intervalTicks);
      expect(drop.landTick).toBe(
        SUPPLY_DROP.firstLandTick + k * SUPPLY_DROP.intervalTicks,
      );
      expect(isSite(drop)).toBe(true);
    });
    expect(schedule(2026, 4)).toEqual(drops);

    const state = battlefield(2026);
    const changes: number[] = [];
    while (state.tick <= ANNOUNCE + 2 * SUPPLY_DROP.intervalTicks + 5) {
      const before = state.randomState;
      const tick = state.tick;
      step(state);
      if (state.randomState !== before) changes.push(tick);
    }
    expect(changes).toEqual([
      ANNOUNCE,
      ANNOUNCE + SUPPLY_DROP.intervalTicks,
      ANNOUNCE + 2 * SUPPLY_DROP.intervalTicks,
    ]);
  });

  it("moves drops between sites within a match for several seeds", () => {
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
    const runs = seeds.map((seed) =>
      schedule(seed, 4).map((d) => `${d.tileX},${d.tileY}`),
    );
    for (const run of runs) expect(run).toHaveLength(4);
    const varied = runs.filter((run) => new Set(run).size > 1).length;
    expect(varied).toBeGreaterThanOrEqual(3);
    expect(new Set(runs.flat()).size).toBeGreaterThan(1);
    expect(new Set(runs.map((run) => run.join(" "))).size).toBeGreaterThan(1);
  });

  it("an unheld crate expires unpaid and the next one keeps the schedule", () => {
    const state = battlefield();
    stepTo(state, SUPPLY_DROP.firstLandTick + 1);
    expect(supplyDropPhase(state)).toEqual({
      phase: "landed",
      ticksRemaining:
        SUPPLY_DROP.firstLandTick + SUPPLY_DROP.lifetimeTicks - state.tick,
    });
    const expiry = SUPPLY_DROP.firstLandTick + SUPPLY_DROP.lifetimeTicks;
    stepTo(state, expiry - 1);
    expect(state.supplyDrop).not.toBeNull();
    stepTo(state, expiry + 1);
    expect(state.supplyDrop).toBeNull();
    expect(supplyDropPhase(state)).toEqual({ phase: "none" });
    stepTo(state, ANNOUNCE + SUPPLY_DROP.intervalTicks);
    expect(state.supplyDrop).toBeNull();
    step(state);
    expect(state.supplyDrop?.landTick).toBe(
      SUPPLY_DROP.firstLandTick + SUPPLY_DROP.intervalTicks,
    );
    expect(credits(state)).toEqual([360, 360]);
  });

  it("a snapshot taken before an announcement announces the same drop", () => {
    const state = createGame();
    advance(state, ANNOUNCE - 100, [0, 1]);
    expect(state.supplyDrop).toBeNull();
    const restored = restore(serialize(state));
    advance(state, ANNOUNCE + 1 - state.tick, [0, 1]);
    advance(restored, ANNOUNCE + 1 - restored.tick, [0, 1]);
    expect(state.supplyDrop).not.toBeNull();
    expect(restored.supplyDrop).toEqual(state.supplyDrop);
    expect(hashState(restored)).toBe(hashState(state));
  });
});

describe("supply drop capture", () => {
  it.each([0, 1] as const)(
    "a lone combat unit of player %i is paid exactly once after a full hold",
    (owner) => {
      const state = battlefield();
      const site = landed(state);
      passive(state, "soldier", owner, site);
      const gathered = state.players.map((p) => p.gathered);
      const produced = state.players.map((p) => p.produced);
      expectCaptureAfterFullHold(state, owner);
      // The reward is not harvesting income.
      expect(state.players.map((p) => p.gathered)).toEqual(gathered);
      expect(state.players.map((p) => p.produced)).toEqual(produced);
      // The unit keeps standing there: no second payment.
      const after = credits(state);
      stepTimes(state, 3 * CAPTURE);
      expect(credits(state)).toEqual(after);
      expect(state.supplyDrop).toBeNull();
    },
  );

  it.each(["tank", "shielded-sentinel", "artillery", "medic"] as const)(
    "a %s captures like a Sentinel",
    (kind) => {
      const state = battlefield();
      passive(state, kind, 1, landed(state, 2));
      expectCaptureAfterFullHold(state, 1);
    },
  );

  it("an enemy combat unit in the radius holds progress at zero until it leaves", () => {
    const state = battlefield();
    const site = landed(state, 1);
    passive(state, "soldier", 0, site, -600);
    const enemy = passive(state, "soldier", 1, site, 600);
    const before = credits(state);
    for (let i = 0; i < 3 * CAPTURE; i++) {
      step(state);
      expect(state.supplyDrop).toMatchObject({ holder: null, progress: 0 });
    }
    expect(credits(state)).toEqual(before);
    state.entities = state.entities.filter((e) => e.id !== enemy.id);
    expectCaptureAfterFullHold(state, 0);
  });

  it("a change of holder restarts the capture from zero", () => {
    const state = battlefield();
    const site = landed(state);
    const blue = passive(state, "soldier", 0, site);
    stepTimes(state, 60);
    expect(state.supplyDrop).toMatchObject({ holder: 0, progress: 60 });
    state.entities = state.entities.filter((e) => e.id !== blue.id);
    passive(state, "soldier", 1, site);
    step(state);
    expect(state.supplyDrop).toMatchObject({ holder: 1, progress: 1 });
    stepTimes(state, CAPTURE - 2);
    expect(credits(state)).toEqual([360, 360]);
    step(state);
    expect(credits(state)).toEqual([360, 360 + SUPPLY_DROP.reward]);
    expect(state.supplyDrop).toBeNull();
  });

  it("leaving the radius resets progress; the boundary uses distance from the tile centre", () => {
    const state = battlefield();
    const site = landed(state, 3);
    // 1414 from the centre: inside the 1500 radius.
    const unit = passive(state, "soldier", 0, site, 1000, 1000);
    stepTimes(state, 50);
    expect(state.supplyDrop).toMatchObject({ holder: 0, progress: 50 });
    // 1556 from the centre: outside.
    unit.x = site.x + 1100;
    unit.y = site.y + 1100;
    step(state);
    expect(state.supplyDrop).toMatchObject({ holder: null, progress: 0 });
    stepTimes(state, 2 * CAPTURE);
    expect(state.supplyDrop).toMatchObject({ holder: null, progress: 0 });
    // An enemy just outside the radius does not block a capture.
    passive(state, "soldier", 1, site, 1100, -1100);
    unit.x = site.x;
    unit.y = site.y;
    expectCaptureAfterFullHold(state, 0);
  });

  it("a Harvester neither captures nor blocks", () => {
    const state = battlefield();
    const site = landed(state);
    const harvester = passive(state, "harvester", 0, site);
    stepTimes(state, 3 * CAPTURE);
    expect(harvester.x).toBe(site.x);
    expect(state.supplyDrop).toMatchObject({ holder: null, progress: 0 });
    expect(credits(state)).toEqual([360, 360]);
    passive(state, "soldier", 1, site, 500);
    expectCaptureAfterFullHold(state, 1);
  });

  it("a building neither captures nor blocks", () => {
    const state = battlefield();
    const site = landed(state, 1);
    const { tileX, tileY } = VERDANT_DIVIDE_SUPPLY_SITES[1]!;
    const neighbour = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].find(
      ([dx, dy]) =>
        state.map.terrain[(tileY + dy!) * state.map.width + tileX + dx!] ===
          0 &&
        !state.map.deposits.some(
          (d) =>
            Math.floor(d.x / 1000) === tileX + dx! &&
            Math.floor(d.y / 1000) === tileY + dy!,
        ),
    )!;
    const turret = passive(
      state,
      "turret",
      0,
      tileCenter(tileX + neighbour[0]!, tileY + neighbour[1]!),
    );
    expect(turret.construction).toBe(0);
    stepTimes(state, 3 * CAPTURE);
    expect(state.supplyDrop).toMatchObject({ holder: null, progress: 0 });
    expect(credits(state)).toEqual([360, 360]);
    passive(state, "soldier", 1, site);
    expectCaptureAfterFullHold(state, 1);
  });

  it("a destroyed unit neither captures nor blocks on the tick it dies", () => {
    const blocked = battlefield();
    const site = landed(blocked);
    passive(blocked, "soldier", 0, site);
    passive(blocked, "soldier", 1, site, 500).health = 0;
    blocked.supplyDrop!.holder = 0;
    blocked.supplyDrop!.progress = CAPTURE - 1;
    step(blocked);
    expect(credits(blocked)).toEqual([360 + SUPPLY_DROP.reward, 360]);
    expect(blocked.supplyDrop).toBeNull();

    const lone = battlefield();
    passive(lone, "soldier", 0, landed(lone)).health = 0;
    lone.supplyDrop!.holder = 0;
    lone.supplyDrop!.progress = CAPTURE - 1;
    step(lone);
    expect(credits(lone)).toEqual([360, 360]);
    expect(lone.supplyDrop).toMatchObject({ holder: null, progress: 0 });
  });

  it("expiry interrupts an unfinished capture without payment", () => {
    const state = battlefield();
    const site = landed(state);
    state.supplyDrop!.landTick = state.tick - SUPPLY_DROP.lifetimeTicks + 30;
    passive(state, "soldier", 0, site);
    stepTimes(state, 40);
    expect(state.supplyDrop).toBeNull();
    expect(credits(state)).toEqual([360, 360]);
  });

  it.each([0, 1] as const)(
    "after a real fight, only the survivor's side (player %i) is paid",
    (winner) => {
      const state = battlefield();
      const site = landed(state, 2);
      const loser = other(winner);
      spawnEntity(state, "soldier", winner, { x: site.x - 500, y: site.y });
      spawnEntity(state, "soldier", winner, { x: site.x, y: site.y - 500 });
      const victim = spawnEntity(state, "soldier", loser, {
        x: site.x + 500,
        y: site.y,
      });
      const before = credits(state);
      let died = -1;
      let paid = -1;
      for (let i = 0; i < 800 && state.supplyDrop; i++) {
        step(state);
        if (died < 0 && !state.entities.some((e) => e.id === victim.id))
          died = state.tick;
        if (paid < 0 && credits(state)[winner] !== before[winner])
          paid = state.tick;
      }
      expect(died).toBeGreaterThan(0);
      expect(paid).toBeGreaterThanOrEqual(died + CAPTURE - 1);
      const expected = [...before] as [number, number];
      expected[winner] += SUPPLY_DROP.reward;
      expect(credits(state)).toEqual(expected);
    },
  );
});

describe("supply drop snapshots", () => {
  it("a snapshot taken mid-capture continues to the same payment and hash", () => {
    const state = battlefield();
    passive(state, "soldier", 0, landed(state));
    stepTimes(state, 40);
    const restored = restore(serialize(state));
    expect(restored.supplyDrop).toEqual(state.supplyDrop);
    expect(restored.supplyDrop).toMatchObject({ holder: 0, progress: 40 });
    stepTimes(state, CAPTURE);
    stepTimes(restored, CAPTURE);
    expect(credits(restored)).toEqual([360 + SUPPLY_DROP.reward, 360]);
    expect(hashState(restored)).toBe(hashState(state));
  });

  it("a full computer match continues identically from a snapshot taken after landing", () => {
    const state = createGame();
    advance(state, SUPPLY_DROP.firstLandTick + 50, [0, 1]);
    expect(state.supplyDrop === null || isSite(state.supplyDrop)).toBe(true);
    const restored = restore(serialize(state));
    expect(hashState(restored)).toBe(hashState(state));
    advance(state, 1500, [0, 1]);
    advance(restored, 1500, [0, 1]);
    expect(hashState(restored)).toBe(hashState(state));
  });

  it("a snapshot saved before supply drops existed loads with no drop and continues", () => {
    const state = createGame();
    advance(state, 100, [0, 1]);
    expect(state.tick).toBeLessThan(ANNOUNCE);
    const legacy = JSON.parse(serialize(state)) as Record<string, unknown>;
    expect(legacy.supplyDrop).toBeNull();
    delete legacy.supplyDrop;
    const restored = restore(JSON.stringify(legacy));
    expect(restored.supplyDrop).toBeNull();
    // Key order may differ from a fresh game, so compare values, not hashes.
    advance(state, ANNOUNCE + 1 - state.tick, [0, 1]);
    advance(restored, ANNOUNCE + 1 - restored.tick, [0, 1]);
    expect(restored.supplyDrop).not.toBeNull();
    expect(restored.supplyDrop).toEqual(state.supplyDrop);
    expect(restored.randomState).toBe(state.randomState);
    expect(restored.entities).toEqual(state.entities);
    expect(restored.players).toEqual(state.players);
  });

  it("restores a valid landed record unchanged", () => {
    const state = battlefield();
    landed(state, 3);
    state.supplyDrop!.holder = 1;
    state.supplyDrop!.progress = 12;
    expect(restore(serialize(state)).supplyDrop).toEqual(state.supplyDrop);
  });

  const valid = () => {
    const state = battlefield();
    landed(state, 1);
    return JSON.parse(serialize(state)) as Record<string, unknown> & {
      supplyDrop: Record<string, unknown>;
    };
  };
  it.each<[string, (s: ReturnType<typeof valid>) => void]>([
    [
      "a string record",
      (s) => ((s as Record<string, unknown>).supplyDrop = "crate"),
    ],
    [
      "an array record",
      (s) => ((s as Record<string, unknown>).supplyDrop = []),
    ],
    ["an empty record", (s) => (s.supplyDrop = {})],
    ["a missing tileX", (s) => delete s.supplyDrop.tileX],
    ["a fractional tileX", (s) => (s.supplyDrop.tileX = 20.5)],
    ["a negative tileY", (s) => (s.supplyDrop.tileY = -1)],
    ["a tileX outside the map", (s) => (s.supplyDrop.tileX = 40)],
    ["a tileY outside the map", (s) => (s.supplyDrop.tileY = 28)],
    ["a string landTick", (s) => (s.supplyDrop.landTick = "600")],
    ["a null landTick", (s) => (s.supplyDrop.landTick = null)],
    ["holder 2", (s) => (s.supplyDrop.holder = 2)],
    ["a string holder", (s) => (s.supplyDrop.holder = "0")],
    ["a negative progress", (s) => (s.supplyDrop.progress = -1)],
    ["a fractional progress", (s) => (s.supplyDrop.progress = 0.5)],
    ["a missing progress", (s) => delete s.supplyDrop.progress],
    ["a zero randomState", (s) => (s.randomState = 0)],
    ["a negative randomState", (s) => (s.randomState = -1)],
    ["a fractional randomState", (s) => (s.randomState = 1.5)],
    ["a randomState above uint32", (s) => (s.randomState = 2 ** 32)],
    ["a string randomState", (s) => (s.randomState = "1")],
  ])("rejects a snapshot with %s", (_name, corrupt) => {
    const snapshot = valid();
    expect(() => restore(JSON.stringify(snapshot))).not.toThrow();
    corrupt(snapshot);
    expect(() => restore(JSON.stringify(snapshot))).toThrow();
  });
});
