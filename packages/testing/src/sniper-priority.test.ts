import { describe, expect, test } from "vitest";
import { tileCenter, DEFINITIONS } from "@bac/content";
import {
  createGame,
  spawnEntity,
  step,
  submitCommand,
  serialize,
  restore,
  hashState,
} from "@bac/simulation";
import { nearestEnemy } from "../../simulation/src/systems/combat";
import { exploreAll } from "./explore";

function fixture() {
  const state = exploreAll(createGame());
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  const tower = spawnEntity(state, "sniper-tower", 0, tileCenter(15, 20));
  const near = spawnEntity(state, "soldier", 1, tileCenter(17, 20));
  const far = spawnEntity(state, "tank", 1, tileCenter(19, 20));
  return { state, tower, near, far };
}

describe("Sniper Tower target priority", () => {
  test("nearest by default, then prefer matching armor among eligible targets", () => {
    const { state, tower, near, far } = fixture();
    expect(nearestEnemy(state, tower, DEFINITIONS[tower.kind].range)?.id).toBe(
      near.id,
    );
    expect(
      nearestEnemy(state, tower, DEFINITIONS[tower.kind].range, "heavy")?.id,
    ).toBe(far.id);
    expect(
      nearestEnemy(state, tower, DEFINITIONS[tower.kind].range, "light")?.id,
    ).toBe(near.id);
    far.x += 20000;
    expect(
      nearestEnemy(state, tower, DEFINITIONS[tower.kind].range, "heavy")?.id,
    ).toBe(near.id);
  });

  test("an actual tower shot follows the chosen armor priority", () => {
    const { state, tower, far } = fixture();
    expect(
      submitCommand(state, {
        type: "sniper-priority",
        playerId: 0,
        tick: state.tick,
        buildingId: tower.id,
        priority: "heavy",
      }),
    ).toEqual({ ok: true });
    step(state);
    expect(tower.sniperTargetPriority).toBe("heavy");
    expect(
      state.events.some(
        (event) =>
          event.type === "shot" &&
          event.entityId === tower.id &&
          event.hit?.targetId === far.id,
      ),
    ).toBe(true);
  });

  test("command validates ownership, value, and kind and persists through replay", () => {
    const { state, tower } = fixture();
    const command = {
      type: "sniper-priority" as const,
      playerId: 0 as const,
      tick: state.tick,
      buildingId: tower.id,
      priority: "heavy" as const,
    };
    const before = serialize(state);
    for (const invalid of [
      { ...command, priority: "all" },
      { ...command, playerId: 1 },
      { ...command, buildingId: state.entities[0]!.id },
    ]) {
      expect(submitCommand(state, invalid).ok).toBe(false);
      expect(serialize(state)).toBe(before);
    }
    expect(submitCommand(state, command)).toEqual({ ok: true });
    expect(tower.sniperTargetPriority).toBeUndefined();
    const replica = restore(serialize(state));
    step(state);
    step(replica);
    expect(tower.sniperTargetPriority).toBe("heavy");
    expect(hashState(replica)).toBe(hashState(state));
  });
});
