import { describe, expect, it } from "vitest";
import { BUILD_RADIUS_TILES, DEFINITIONS, tileCenter } from "@bac/content";
import {
  createGame,
  hashState,
  headquarters,
  restore,
  serialize,
  siteCheck,
  spawnEntity,
  step,
  submitCommand,
  tileOf,
} from "@bac/simulation";
import type { Difficulty, GameCommand, GameState } from "@bac/shared";
import {
  chooseRaidTarget,
  chooseTurretSite,
  MAX_AI_TURRETS,
  planTurretBuild,
  RAID_SQUAD_SIZE,
  SkirmishOpponent,
  DIFFICULTY_PROFILES,
} from "@bac/computer-ai";

function runOpponentTicks(
  state: GameState,
  ticks: number,
  opponent = new SkirmishOpponent(),
): GameCommand[] {
  const accepted: GameCommand[] = [];
  for (let i = 0; i < ticks && state.outcome === "playing"; i++) {
    for (const command of opponent.commands(state, 1)) {
      const res = submitCommand(state, command);
      expect(res.ok).toBe(true);
      accepted.push(command);
    }
    step(state);
  }
  return accepted;
}

describe("opponent difficulty and snapshot persistence", () => {
  it("defaults new games to normal and rejects invalid difficulties", () => {
    expect(createGame().difficulty).toBe("normal");
    expect(createGame(2026, "hard").difficulty).toBe("hard");
    for (const bad of ["easy", "medium", "", null, 123, {}]) {
      expect(() => createGame(2026, bad as Difficulty)).toThrow();
    }
  });

  it("keeps normal difficulty unchanged with zero turrets and no early raids", () => {
    const state = createGame(2026, "normal");
    const opponent = new SkirmishOpponent();
    spawnEntity(state, "harvester", 0, tileCenter(7, 10));
    for (let i = 0; i < 1780; i++) {
      for (const command of opponent.commands(state, 1)) {
        expect(command.type).not.toBe("build");
        expect(command.type).not.toBe("attack");
        expect(submitCommand(state, command).ok).toBe(true);
      }
      step(state);
    }
    expect(
      state.entities.filter((e) => e.owner === 1 && e.kind === "turret"),
    ).toHaveLength(0);
    expect(
      state.entities.filter((e) => e.owner === 1 && e.kind === "harvester")
        .length,
    ).toBeLessThanOrEqual(2);
  });

  it("hard difficulty builds a 3-harvester economy, legal defensive turrets, and pressures earlier than normal", () => {
    const normal = createGame(2026, "normal");
    const hard = createGame(2026, "hard");
    const normalCmds = runOpponentTicks(normal, 2400);
    const hardCmds = runOpponentTicks(hard, 2400);

    const redTurrets = hard.entities.filter(
      (e) => e.owner === 1 && e.kind === "turret",
    );
    expect(redTurrets.length).toBeGreaterThanOrEqual(1);
    expect(redTurrets.length).toBeLessThanOrEqual(MAX_AI_TURRETS);
    expect(
      hard.entities.filter((e) => e.owner === 1 && e.kind === "harvester")
        .length,
    ).toBe(3);

    const firstNormalPush = normalCmds.find(
      (c) => c.type === "attack-move" || c.type === "attack",
    )?.tick;
    const firstHardPush = hardCmds.find(
      (c) => c.type === "attack-move" || c.type === "attack",
    )?.tick;
    expect(firstHardPush).toBeDefined();
    expect(firstNormalPush).toBeDefined();
    expect(firstHardPush!).toBeLessThan(firstNormalPush!);
  });

  it("does not double-reserve turret cost on the build tick and does not stall when no legal site exists", () => {
    const state = createGame(2026, "hard");
    // Satisfy Hard's turret prerequisites: 3 harvesters and 6 combat units
    // (including 1 Tank so next production is a Sentinel rather than saving for a Tank).
    spawnEntity(state, "harvester", 1, tileCenter(32, 11));
    spawnEntity(state, "harvester", 1, tileCenter(32, 17));
    spawnEntity(state, "tank", 1, tileCenter(31, 12));
    for (let i = 0; i < 2; i++)
      spawnEntity(state, "soldier", 1, tileCenter(31, 13 + i));

    // Exact credits for 1 turret + 1 Sentinel: Hard must order BOTH on this tick.
    state.players[1].credits =
      DEFINITIONS.turret.cost + DEFINITIONS.soldier.cost;
    const opponent = new SkirmishOpponent();
    const commands = opponent.commands(state, 1);
    expect(commands.some((c) => c.type === "build")).toBe(true);
    expect(commands.some((c) => c.type === "produce")).toBe(true);
    for (const command of commands) {
      expect(submitCommand(state, command).ok).toBe(true);
    }

    // Now block every tile in the build radius around Red HQ so siteCheck fails everywhere.
    const blocked = createGame(2026, "hard");
    const blockedHq = headquarters(blocked, 1)!;
    const blockedEnemy = headquarters(blocked, 0)!;
    const home = tileOf(blockedHq);
    for (
      let y = home.tileY - BUILD_RADIUS_TILES;
      y <= home.tileY + BUILD_RADIUS_TILES;
      y++
    ) {
      for (
        let x = home.tileX - BUILD_RADIUS_TILES;
        x <= home.tileX + BUILD_RADIUS_TILES;
        x++
      ) {
        if (siteCheck(blocked, 1, "turret", x, y).ok) {
          blocked.map.terrain[y * blocked.map.width + x] = 1;
        }
      }
    }
    spawnEntity(blocked, "harvester", 1, tileCenter(32, 11));
    spawnEntity(blocked, "harvester", 1, tileCenter(32, 17));
    spawnEntity(blocked, "tank", 1, tileCenter(31, 12));
    for (let i = 0; i < 2; i++)
      spawnEntity(blocked, "soldier", 1, tileCenter(31, 13 + i));
    blocked.players[1].credits = DEFINITIONS.soldier.cost;

    expect(
      chooseTurretSite(blocked, 1, blockedHq, blockedEnemy, []),
    ).toBeUndefined();
    const harvesters = blocked.entities.filter(
      (e) => e.owner === 1 && e.kind === "harvester",
    );
    const fighters = blocked.entities.filter(
      (e) => e.owner === 1 && DEFINITIONS[e.kind].behavior === "combat",
    );
    const plan = planTurretBuild(
      blocked,
      1,
      blockedHq,
      blockedEnemy,
      harvesters,
      fighters,
      [],
      DIFFICULTY_PROFILES.hard,
    );
    expect(plan.command).toBeUndefined();
    expect(plan.creditsLeft).toBe(DEFINITIONS.soldier.cost);
    const blockedCmds = opponent.commands(blocked, 1);
    expect(blockedCmds.some((c) => c.type === "build")).toBe(false);
    expect(blockedCmds.some((c) => c.type === "produce")).toBe(true);
  });

  it("prefers an unguarded enemy harvester and pivots to headquarters once only one harvester remains", () => {
    const state = createGame(2026, "hard");
    const redHq = headquarters(state, 1)!;
    const blueHq = headquarters(state, 0)!;
    // Place an extra blue harvester in the open (far from blue's starting Sentinels).
    const guardedHarvester = state.entities.find(
      (e) => e.owner === 0 && e.kind === "harvester",
    )!;
    const exposedHarvester = spawnEntity(
      state,
      "harvester",
      0,
      tileCenter(14, 21),
    );
    // Blue's 3 starting Sentinels are near guardedHarvester, leaving exposedHarvester unguarded.
    const choice = chooseRaidTarget(state, 1, redHq, blueHq);
    expect(choice.raidingHarvesters).toBe(true);
    expect(choice.target.id).toBe(exposedHarvester.id);

    // Run until Hard launches a 6-fighter raid targeting the exposed harvester.
    const opponent = new SkirmishOpponent();
    let sawExposedRaid = false;
    let soldExtra = false;
    let sawBasePivot = false;

    for (let i = 0; i < 2400 && state.outcome === "playing"; i++) {
      // Once the raid on the exposed harvester starts, legally sell the guarded
      // harvester as soon as it is within sell range of Blue's HQ so Blue drops
      // to 1 harvester and raiders must pivot to Blue's HQ.
      if (sawExposedRaid && !soldExtra) {
        const res = submitCommand(state, {
          type: "sell",
          playerId: 0,
          tick: state.tick,
          entityIds: [guardedHarvester.id],
        });
        expect(res.ok).toBe(true);
        soldExtra = true;
      }

      for (const command of opponent.commands(state, 1)) {
        expect(submitCommand(state, command).ok).toBe(true);
        if (
          command.type === "attack" &&
          command.targetId === exposedHarvester.id &&
          command.entityIds.length === RAID_SQUAD_SIZE
        ) {
          sawExposedRaid = true;
        }
        if (
          soldExtra &&
          ((command.type === "attack" && command.targetId === blueHq.id) ||
            (command.type === "attack-move" &&
              command.destination.x === blueHq.x &&
              command.destination.y === blueHq.y))
        ) {
          sawBasePivot = true;
        }
      }
      step(state);
    }

    expect(sawExposedRaid).toBe(true);
    expect(soldExtra).toBe(true);
    expect(sawBasePivot).toBe(true);
  });

  it("persists hard difficulty through snapshot restore with identical command streams and state hashes", () => {
    const original = createGame(77, "hard");
    const opponentBefore = new SkirmishOpponent();
    runOpponentTicks(original, 900, opponentBefore);

    const snapshot = serialize(original);
    const restored = restore(snapshot);
    expect(restored.difficulty).toBe("hard");

    // Continue both with brand-new stateless opponent instances.
    const originalAfter = runOpponentTicks(
      original,
      1200,
      new SkirmishOpponent(),
    );
    const restoredAfter = runOpponentTicks(
      restored,
      1200,
      new SkirmishOpponent(),
    );

    expect(restoredAfter).toEqual(originalAfter);
    expect(hashState(restored)).toBe(hashState(original));
    expect(
      restored.entities.filter((e) => e.owner === 1 && e.kind === "turret")
        .length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      restored.entities.filter((e) => e.owner === 1 && e.kind === "harvester")
        .length,
    ).toBe(3);
  });

  it("defaults legacy snapshots without difficulty to normal and rejects invalid present difficulty values", () => {
    const normal = createGame(77, "normal");
    runOpponentTicks(normal, 600, new SkirmishOpponent());

    const raw = JSON.parse(serialize(normal)) as Record<string, unknown>;
    delete raw.difficulty;
    const restored = restore(JSON.stringify(raw));
    expect(restored.difficulty).toBe("normal");

    const originalAfter = runOpponentTicks(
      normal,
      1200,
      new SkirmishOpponent(),
    );
    const restoredAfter = runOpponentTicks(
      restored,
      1200,
      new SkirmishOpponent(),
    );
    expect(restoredAfter).toEqual(originalAfter);
    // Deep equality verifies identical state regardless of legacy JSON key insertion order.
    expect(restored).toEqual(normal);
    expect(
      restored.entities.filter((e) => e.owner === 1 && e.kind === "turret"),
    ).toHaveLength(0);

    for (const bad of ["easy", "medium", "", null, 42, true, {}]) {
      const corrupt = JSON.parse(serialize(normal)) as Record<string, unknown>;
      corrupt.difficulty = bad;
      expect(() => restore(JSON.stringify(corrupt))).toThrow(
        "Invalid opponent difficulty in snapshot",
      );
    }
  });
});
