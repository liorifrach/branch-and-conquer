import { describe, expect, it } from "vitest";
import type {
  Entity,
  EntityKind,
  GameState,
  PlayerId,
  UnitDefinition,
} from "@bac/shared";
import { DEFINITIONS, tileCenter, validateDefinitions } from "@bac/content";
import {
  createGame,
  headquarters,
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
