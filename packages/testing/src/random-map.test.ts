import { describe, expect, it } from "vitest";
import {
  BATTLEFIELDS,
  RANDOM_MAP_VERSION,
  SUPPLY_DROP,
  TERRAIN_BRIDGE,
  TERRAIN_FOREST,
  TERRAIN_ROCK,
  TERRAIN_WATER,
  createRandomBattlefield,
  supplySitesFor,
  validateSupplyCentre,
  validateSupplySites,
  verifyRandomBattlefield,
} from "@bac/content";
import {
  createGame,
  distance,
  findPath,
  hashState,
  headquarters,
  observe,
  restore,
  serialize,
  supplyDropSite,
  walkable,
} from "@bac/simulation";
import { rulesetId } from "../../../apps/web/src/records";
import { advance } from "./index";

const SEED_CORPUS = [
  0,
  1,
  2,
  7,
  42,
  1337,
  2026,
  999999,
  0x7fffffff,
  0xffffffff,
  ...Array.from({ length: 110 }, (_, i) => 100 + i),
];

describe("Randomly Generated Map (#299)", () => {
  it("keeps Verdant Divide as default and rejects unknown battlefield ids", () => {
    expect(createGame()).toEqual(createGame(2026, "verdant-divide"));
    expect(() =>
      createGame(2026, "unknown-map" as unknown as "random"),
    ).toThrow(/Unknown battlefield/);
  });

  it("generates deterministic, symmetric, fair maps with two separate routes across a 120-seed corpus", () => {
    const terrainSignatures = new Set<string>();
    let sawWater = false;
    let sawBridge = false;
    let sawRock = false;
    let sawForest = false;

    for (const seed of SEED_CORPUS) {
      const state = createGame(seed, "random");
      const { map } = state;

      expect(map.id).toBe("random");
      expect(map.generatorVersion).toBe(RANDOM_MAP_VERSION);
      expect(state.seed).toBe(seed >>> 0);

      const check = verifyRandomBattlefield(map);
      expect(check.ok, `seed ${seed}: ${check.reason ?? ""}`).toBe(true);
      expect(check.primaryRouteLength).toBeGreaterThan(20);
      expect(check.alternateRouteLength).toBeGreaterThan(20);

      // Equal home deposit reserves and equal starting mining travel distance
      const blueHarvester = state.entities.find(
        (e) => e.kind === "harvester" && e.owner === 0,
      )!;
      const redHarvester = state.entities.find(
        (e) => e.kind === "harvester" && e.owner === 1,
      )!;
      const blueHome = map.deposits[0]!;
      const redHome = map.deposits[1]!;
      expect(blueHome.amount).toBe(redHome.amount);
      expect(distance(blueHarvester, blueHome)).toBe(
        distance(redHarvester, redHome),
      );
      const bluePath = findPath(state, blueHarvester, blueHome);
      const redPath = findPath(state, redHarvester, redHome);
      expect(bluePath.length).toBeGreaterThan(0);
      expect(bluePath.length).toBe(redPath.length);

      // Both HQs and rallies are valid and mirrored
      const [blueHqTile, redHqTile] = BATTLEFIELDS.random.headquarters;
      expect(headquarters(state, 0)).toBeDefined();
      expect(headquarters(state, 1)).toBeDefined();
      expect(walkable(state, blueHqTile[0] + 2, blueHqTile[1] - 2)).toBe(true);
      expect(walkable(state, redHqTile[0] - 2, redHqTile[1] + 2)).toBe(true);

      terrainSignatures.add(map.terrain.join(""));
      if (map.terrain.includes(TERRAIN_WATER)) sawWater = true;
      if (map.terrain.includes(TERRAIN_BRIDGE)) sawBridge = true;
      if (map.terrain.includes(TERRAIN_ROCK)) sawRock = true;
      if (map.terrain.includes(TERRAIN_FOREST)) sawForest = true;
    }

    // Genuine layout diversity across seeds
    expect(terrainSignatures.size).toBeGreaterThan(100);
    expect(sawWater).toBe(true);
    expect(sawBridge).toBe(true);
    expect(sawRock).toBe(true);
    expect(sawForest).toBe(true);
  });

  it("reproduces the exact same map and state for the same seed, and varies across seeds", () => {
    const first = createGame(424242, "random");
    const second = createGame(424242, "random");
    const other = createGame(777777, "random");

    expect(first).toEqual(second);
    expect(hashState(first)).toBe(hashState(second));
    expect(first.map.terrain).not.toEqual(other.map.terrain);
    expect(first.map).toMatchObject(createRandomBattlefield(424242));
  });

  it("retains Fog of War observation for deposits and enemy entities on generated maps", () => {
    const state = createGame(123456, "random");
    const blueView = observe(state, 0);
    const redView = observe(state, 1);

    // Neither side sees the opposing headquarters at tick 0
    expect(
      blueView.entities.some((e) => e.kind === "headquarters" && e.owner === 1),
    ).toBe(false);
    expect(
      redView.entities.some((e) => e.kind === "headquarters" && e.owner === 0),
    ).toBe(false);

    // Each side sees its own home deposit, not the opponent's home deposit
    expect(blueView.map.deposits.some((d) => d.id === 1)).toBe(true);
    expect(blueView.map.deposits.some((d) => d.id === 2)).toBe(false);
    expect(redView.map.deposits.some((d) => d.id === 2)).toBe(true);
    expect(redView.map.deposits.some((d) => d.id === 1)).toBe(false);

    // Most of the battlefield starts shrouded
    const exploredBlue = state.explored[0].filter((t) => t === 1).length;
    expect(exploredBlue).toBeGreaterThan(0);
    expect(exploredBlue).toBeLessThan(state.map.terrain.length / 4);
  });

  it("preserves generated topology, seed, and generatorVersion across serialize/restore and rejects corrupt snapshots", () => {
    const state = createGame(314159, "random");
    advance(state, 80, [1]);

    const snapshot = serialize(state);
    const restored = restore(snapshot);
    expect(restored.map.id).toBe("random");
    expect(restored.map.generatorVersion).toBe(RANDOM_MAP_VERSION);
    expect(restored.seed).toBe(314159);
    expect(restored.map.terrain).toEqual(state.map.terrain);
    expect(restored.map.deposits).toEqual(state.map.deposits);

    advance(state, 160, [1]);
    advance(restored, 160, [1]);
    expect(hashState(restored)).toBe(hashState(state));

    // Legacy Verdant Divide snapshot without map.id or generatorVersion restores cleanly
    const legacy = JSON.parse(serialize(createGame(2026))) as Record<
      string,
      unknown
    >;
    const legacyMap = legacy.map as Record<string, unknown>;
    delete legacyMap.id;
    delete legacyMap.generatorVersion;
    expect(() => restore(JSON.stringify(legacy))).not.toThrow();

    // Corrupt map.id is rejected
    const badId = JSON.parse(snapshot) as { map: { id: string } };
    badId.map.id = "bogus-map";
    expect(() => restore(JSON.stringify(badId))).toThrow(
      /Invalid battlefield in snapshot/,
    );

    // Corrupt generatorVersion is rejected
    for (const badVersion of [0, -1, 1.5, "1", null]) {
      const badGen = JSON.parse(snapshot) as {
        map: { generatorVersion: unknown };
      };
      badGen.map.generatorVersion = badVersion;
      expect(() => restore(JSON.stringify(badGen))).toThrow(
        /Invalid map generator version/,
      );
    }

    // Corrupt terrain code is rejected
    const badTerrain = JSON.parse(snapshot) as { map: { terrain: number[] } };
    badTerrain.map.terrain[0] = 99;
    expect(() => restore(JSON.stringify(badTerrain))).toThrow(
      /Unsupported or invalid snapshot/,
    );
  });

  it("lets SkirmishOpponent legally harvest, scout, and produce on generated maps", () => {
    for (const seed of [101, 202, 303, 404]) {
      const state = createGame(seed, "random");
      const exploredBefore = state.explored[1].filter((t) => t === 1).length;

      advance(state, 600, [0, 1]);

      const exploredAfter = state.explored[1].filter((t) => t === 1).length;
      expect(state.players[0].gathered).toBeGreaterThan(0);
      expect(state.players[1].gathered).toBeGreaterThan(0);
      expect(state.players[1].produced).toBeGreaterThan(0);
      expect(exploredAfter).toBeGreaterThan(exploredBefore);
    }
  });

  it("computes fair mirrored supply drop sites on generated maps and validates them on restore", () => {
    for (const seed of [42, 101, 2026, 424242, 777777]) {
      const state = createGame(seed, "random");
      const sites = supplySitesFor(state.map);
      expect(() =>
        validateSupplySites(state.map, sites.region, sites.headquarters),
      ).not.toThrow();
      expect(() =>
        validateSupplyCentre(sites.region, sites.centre),
      ).not.toThrow();
      // Drop 0 lands on the centre pair, drops 1 & 2 mirror each other.
      const d0 = supplyDropSite(seed, 0, state.map);
      const d1 = supplyDropSite(seed, 1, state.map);
      const d2 = supplyDropSite(seed, 2, state.map);
      expect(state.map.terrain[d0.tileY * state.map.width + d0.tileX]).toBe(0);
      expect(d2).toEqual({
        tileX: state.map.width - 1 - d1.tileX,
        tileY: state.map.height - 1 - d1.tileY,
      });
    }

    // Advance past first supply-drop landing, restore mid-crate, and continue identically.
    const state = createGame(424242, "random");
    advance(state, SUPPLY_DROP.firstLandTick + 40, [0, 1]);
    expect(state.supplyDrop).not.toBeNull();
    const snapshot = serialize(state);
    const restored = restore(snapshot);
    expect(restored.supplyDrop).toEqual(state.supplyDrop);
    advance(state, 160, [0, 1]);
    advance(restored, 160, [0, 1]);
    expect(hashState(restored)).toBe(hashState(state));

    // Tampering with the crate's tile in a random-map snapshot is rejected.
    const tampered = JSON.parse(snapshot) as {
      supplyDrop: { tileX: number; tileY: number };
    };
    tampered.supplyDrop.tileX = 1;
    tampered.supplyDrop.tileY = 1;
    expect(() => restore(JSON.stringify(tampered))).toThrow(
      /Invalid supply drop in snapshot/,
    );

    // A corrupt random-map snapshot whose terrain leaves zero supply sites is rejected.
    const emptyRegion = JSON.parse(serialize(createGame(42, "random"))) as {
      map: { terrain: number[] };
    };
    emptyRegion.map.terrain = emptyRegion.map.terrain.map(() => TERRAIN_ROCK);
    expect(() => restore(JSON.stringify(emptyRegion))).toThrow(
      /Invalid battlefield in snapshot/,
    );
  });

  it("keeps random-map rulesetId versioned and distinct from fixed maps without changing Verdant Divide or Copper Spring", () => {
    const verdant = createGame(2026, "verdant-divide").map;
    const copper = createGame(2026, "copper-spring").map;
    const randomV1 = createGame(424242, "random").map;
    const randomV2 = { ...randomV1, generatorVersion: 2 };

    expect(rulesetId(verdant)).not.toBe(rulesetId(copper));
    expect(rulesetId(randomV1)).not.toBe(rulesetId(verdant));
    expect(rulesetId(randomV1)).not.toBe(rulesetId(copper));
    expect(rulesetId(randomV1)).not.toBe(rulesetId(randomV2));
  });

  it("supports Survival mode on generated maps across serialize/restore", () => {
    const state = createGame(424242, "random", "survival");
    expect(state.mode).toBe("survival");
    expect(state.map.id).toBe("random");
    const restored = restore(serialize(state));
    expect(restored.mode).toBe("survival");
    expect(restored.map.terrain).toEqual(state.map.terrain);
  });
});
