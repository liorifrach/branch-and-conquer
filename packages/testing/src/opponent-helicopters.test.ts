import { describe, expect, it } from "vitest";
import {
  desiredHelicopterCount,
  FIRST_HELICOPTER_TICK,
  helicopterCommands,
  SkirmishOpponent,
} from "@bac/computer-ai";
import { tileCenter } from "@bac/content";
import { type Entity, type EntityKind, type GameState } from "@bac/shared";
import {
  createGame,
  headquarters,
  observe,
  spawnEntity,
  submitCommand,
} from "@bac/simulation";
import { exploreAll } from "./explore";

/** The opponent's helicopters (#328 phase 2): production, raids, retreat. */

const RED = 1 as const;

/** A scouted map with the red side's army, at a tick the opponent plans on. */
function battlefield(tick: number, army: EntityKind[]): GameState {
  const s = exploreAll(createGame());
  s.tick = tick;
  s.players[RED].credits = 5000;
  const hq = headquarters(s, RED)!;
  // It runs its economy first: two Harvesters before any fighter.
  while (
    s.entities.filter((e) => e.owner === RED && e.kind === "harvester").length <
    2
  )
    spawnEntity(s, "harvester", RED, { x: hq.rally.x, y: hq.rally.y - 1200 });
  army.forEach((kind, i) => {
    const unit = spawnEntity(s, kind, RED, {
      x: hq.rally.x - (i % 4) * 600,
      y: hq.rally.y + Math.floor(i / 4) * 600,
    });
    unit.order = { type: "idle" };
  });
  return s;
}

const SIX = Array<EntityKind>(6).fill("soldier");

/** What the opponent queues at its headquarters on this tick. */
function produced(s: GameState): string[] {
  return new SkirmishOpponent()
    .commands(s, RED)
    .flatMap((c) => (c.type === "produce" ? [c.kind] : []));
}

/** Every command it issues is accepted by the rules. */
function allAccepted(s: GameState): boolean {
  return new SkirmishOpponent()
    .commands(s, RED)
    .every((command) => submitCommand(s, command).ok);
}

describe("how many helicopters the opponent wants", () => {
  it("wants none early or with a small army, then about one fighter in six", () => {
    expect(desiredHelicopterCount(12, [], FIRST_HELICOPTER_TICK - 20)).toBe(0);
    expect(desiredHelicopterCount(5, [], FIRST_HELICOPTER_TICK)).toBe(0);
    expect(desiredHelicopterCount(6, [], FIRST_HELICOPTER_TICK)).toBe(1);
    expect(desiredHelicopterCount(12, [], FIRST_HELICOPTER_TICK)).toBe(2);
  });

  it("answers the player's flyers with helicopters at once, up to a third of its army", () => {
    const s = createGame();
    const flyers = [0, 1, 2, 3].map((i) =>
      spawnEntity(s, "aircraft", 0, tileCenter(10 + i, 10)),
    );
    expect(desiredHelicopterCount(3, flyers.slice(0, 1), 0)).toBe(1);
    expect(desiredHelicopterCount(9, flyers, 0)).toBe(3);
  });
});

describe("what the opponent produces", () => {
  it("builds a helicopter once its army is large enough and the early game is over", () => {
    const army = [...SIX, "tank", "tank"] as EntityKind[];
    expect(produced(battlefield(FIRST_HELICOPTER_TICK, army))).toEqual([
      "aircraft",
    ]);
    expect(produced(battlefield(FIRST_HELICOPTER_TICK - 20, army))).toEqual([
      "soldier",
    ]);
  });

  it("builds a helicopter before a Tank when it sees the player's flyers, even early", () => {
    const s = battlefield(200, ["soldier", "soldier", "soldier"]);
    const hq = headquarters(s, RED)!;
    spawnEntity(s, "aircraft", 0, { x: hq.x - 4000, y: hq.y + 4000 });
    expect(produced(s)).toEqual(["aircraft"]);
  });

  it("still waits until it can pay, without buying a cheaper unit meanwhile", () => {
    const army = [...SIX, "tank", "tank"] as EntityKind[];
    const s = battlefield(FIRST_HELICOPTER_TICK, army);
    s.players[RED].credits = 300;
    expect(produced(s)).toEqual([]);
  });
});

/** The red helicopter and a blue Harvester it can see. */
function raid(tick: number) {
  const s = battlefield(tick, ["aircraft"]);
  const hq = headquarters(s, RED)!;
  const helicopter = s.entities.find(
    (e) => e.owner === RED && e.kind === "aircraft",
  )!;
  const harvester = spawnEntity(s, "harvester", 0, tileCenter(30, 20));
  return { s, hq, helicopter, harvester };
}

const plan = (s: GameState, _hq: Entity, threatened = false) =>
  helicopterCommands(
    observe(s, RED),
    RED,
    s.entities.filter((e) => e.owner === RED && e.kind === "aircraft"),
    threatened,
    s.tick,
  );

describe("how the opponent flies its helicopters", () => {
  it("sends an idle helicopter to attack the nearest Harvester it can see", () => {
    const { s, hq, helicopter, harvester } = raid(2000);
    const { commands, busy } = plan(s, hq);
    expect(commands).toEqual([
      expect.objectContaining({
        type: "attack",
        entityIds: [helicopter.id],
        targetId: harvester.id,
      }),
    ]);
    expect(busy).toEqual([helicopter]);
    expect(allAccepted(s)).toBe(true);
  });

  it("does not raid a Harvester on ground it has not explored", () => {
    const { s, hq } = raid(2000);
    s.explored[RED] = s.explored[RED].map(() => 0);
    expect(plan(s, hq).commands).toEqual([]);
  });

  it("does not raid while its own base is threatened", () => {
    const { s, hq } = raid(2000);
    expect(plan(s, hq, true).commands).toEqual([]);
  });

  it("keeps a damaged helicopter fighting instead of sending it home", () => {
    const { s, hq, helicopter, harvester } = raid(2000);
    helicopter.health = 20;
    expect(plan(s, hq).commands).toEqual([
      expect.objectContaining({ type: "attack", targetId: harvester.id }),
    ]);
  });

  it("hunts an enemy helicopter it can see before it raids a Harvester", () => {
    const { s, hq, helicopter } = raid(2000);
    const enemy = spawnEntity(s, "aircraft", 0, tileCenter(40, 30));
    const { commands, busy } = plan(s, hq);
    expect(commands).toEqual([
      expect.objectContaining({
        type: "attack",
        entityIds: [helicopter.id],
        targetId: enemy.id,
      }),
    ]);
    expect(busy).toEqual([helicopter]);
    expect(allAccepted(s)).toBe(true);
  });

  it("hunts an enemy helicopter even while its base is threatened", () => {
    const { s, hq } = raid(2000);
    const enemy = spawnEntity(s, "aircraft", 0, tileCenter(40, 30));
    expect(plan(s, hq, true).commands).toEqual([
      expect.objectContaining({ type: "attack", targetId: enemy.id }),
    ]);
  });

  it("does not hunt an Anti-Tank Drone, which cannot shoot a helicopter", () => {
    const { s, hq, harvester } = raid(2000);
    spawnEntity(s, "anti-tank-drone", 0, tileCenter(40, 30));
    expect(plan(s, hq).commands).toEqual([
      expect.objectContaining({ type: "attack", targetId: harvester.id }),
    ]);
  });
});
