import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGame, spawnEntity, step } from "@bac/simulation";
import { tileCenter } from "@bac/content";
import type { GameState } from "@bac/shared";
import { EffectsRenderer } from "../../../apps/web/src/rendering/EffectsRenderer";
import { muzzle } from "../../../apps/web/src/rendering/buildings";
import { WORLD_TO_SCREEN } from "../../../apps/web/src/rendering/metrics";

vi.mock("../../../apps/web/src/audio", () => ({ sound: vi.fn() }));
vi.mock("../../../apps/web/src/soundscape/weapon-player", () => ({
  playFiringSound: vi.fn(),
}));
vi.mock("../../../apps/web/src/game/session", () => ({
  view: { started: true, paused: false },
}));

/** Records the drawing calls the renderer makes. */
function recorder() {
  const calls: { method: string; args: number[] }[] = [];
  const record =
    (method: string) =>
    (...args: number[]) => {
      calls.push({ method, args });
      return graphics;
    };
  const graphics = {
    lineStyle: record("lineStyle"),
    lineBetween: record("lineBetween"),
    fillStyle: record("fillStyle"),
    fillCircle: record("fillCircle"),
  } as unknown as Parameters<EffectsRenderer["render"]>[1];
  return { graphics, calls };
}

/** A Sniper Tower that has just fired at a Sentinel six tiles away. */
function towerShot(): { state: GameState; towerId: number } {
  const state = createGame();
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  const tower = spawnEntity(state, "sniper-tower", 0, tileCenter(10, 13));
  spawnEntity(state, "soldier", 1, tileCenter(16, 13)).health = 100_000;
  while (
    !state.events.some((e) => e.type === "shot" && e.entityId === tower.id)
  )
    step(state);
  return { state, towerId: tower.id };
}

/** The same frame `age` ticks after the shot, optionally without the tower. */
function later(state: GameState, age: number, without?: number): GameState {
  return {
    ...state,
    tick: state.tick + age,
    entities: state.entities.filter((e) => e.id !== without),
  };
}

let reducedMotion = false;
beforeEach(() => {
  reducedMotion = false;
  vi.stubGlobal("document", { hidden: false });
  vi.stubGlobal("window", {
    matchMedia: () => ({ matches: reducedMotion }),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("Sniper Tower shot effect", () => {
  it("leaves from the end of the drawn rifle, not the tower's base", () => {
    const { state, towerId } = towerShot();
    const tower = state.entities.find((e) => e.id === towerId)!;
    const shot = state.events.find(
      (e) => e.type === "shot" && e.entityId === towerId,
    )!;
    const { graphics, calls } = recorder();
    new EffectsRenderer().render(state, graphics);
    const [fromX, fromY] = calls.find((c) => c.method === "lineBetween")!.args;
    const angle = Math.atan2(shot.to.y - shot.from.y, shot.to.x - shot.from.x);
    expect(muzzle("sniper-tower", 0, 0, angle)).not.toBeNull();
    expect({ x: fromX, y: fromY }).toEqual(
      muzzle(
        "sniper-tower",
        tower.x * WORLD_TO_SCREEN,
        tower.y * WORLD_TO_SCREEN,
        angle,
      ),
    );
    // Above the tower's position, where the rifle is drawn.
    expect(fromY!).toBeLessThan(tower.y * WORLD_TO_SCREEN);
  });

  it("keeps its heavy trail after the tower is destroyed", () => {
    const { state, towerId } = towerShot();
    const renderer = new EffectsRenderer();
    renderer.render(state, recorder().graphics);
    // The tower falls while its trail is still fading.
    const { graphics, calls } = recorder();
    renderer.render(later(state, 3, towerId), graphics);
    const widths = calls
      .filter((c) => c.method === "lineStyle")
      .map((c) => c.args[0]);
    expect(widths).toContain(4);
    expect(widths).not.toContain(1.7);
  });

  it("forgets shooters when the match restarts", () => {
    const { state, towerId } = towerShot();
    const renderer = new EffectsRenderer();
    renderer.render(state, recorder().graphics);
    renderer.reset();
    const { graphics, calls } = recorder();
    renderer.render(later(state, 1, towerId), graphics);
    expect(
      calls.filter((c) => c.method === "lineStyle").map((c) => c.args[0]),
    ).not.toContain(4);
  });

  it("with reduced motion, keeps its geometry fixed and fades only its opacity", () => {
    const { state } = towerShot();
    /** The heavy shot's drawing at several ages after it fired. */
    const frames = (reduced: boolean) => {
      reducedMotion = reduced;
      const renderer = new EffectsRenderer();
      return [0, 3, 6].map((age) => {
        const { graphics, calls } = recorder();
        renderer.render(later(state, age), graphics);
        const of = (method: string) =>
          calls.filter((c) => c.method === method).map((c) => c.args);
        return {
          geometry: {
            trails: of("lineBetween"),
            widths: of("lineStyle").map((a) => a[0]),
            impact: of("fillCircle"),
          },
          opacity: [
            ...of("lineStyle").map((a) => a[2]!),
            ...of("fillStyle").map((a) => a[1]!),
          ],
        };
      });
    };
    const reduced = frames(true);
    // Geometry: every age draws the same trail, widths and impact.
    for (const frame of reduced)
      expect(frame.geometry).toEqual(reduced[0]!.geometry);
    // Fade: every drawn part becomes more transparent as the shot ages.
    for (let i = 1; i < reduced.length; i++)
      reduced[i]!.opacity.forEach((alpha, part) =>
        expect(alpha).toBeLessThan(reduced[i - 1]!.opacity[part]!),
      );
    // Normal motion keeps its shrinking impact.
    const radii = frames(false).map((f) => f.geometry.impact[0]![2]);
    expect(radii[0]).toBeGreaterThan(radii[1]!);
    expect(radii[1]).toBeGreaterThan(radii[2]!);
  });
});
