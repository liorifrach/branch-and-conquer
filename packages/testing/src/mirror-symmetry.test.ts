import { describe, expect, it } from "vitest";
import { SkirmishOpponent } from "@bac/computer-ai";
import { tileCenter } from "@bac/content";
import {
  createGame,
  headquarters,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import {
  TILE,
  type BattlefieldId,
  type GameState,
  type Point,
} from "@bac/shared";
import { productionExits } from "../../simulation/src/systems/production-exits";
import { productionExitTiles } from "../../simulation/src/systems/spawn-perimeter";

/**
 * #343: the battlefields are half-turn symmetric, so a position and its
 * half-turn mirror must play out the same way for either side.
 */
const MAPS: BattlefieldId[] = ["verdant-divide", "copper-spring"];

const mirror = (state: GameState, point: Point): Point => ({
  x: state.map.width * TILE - point.x,
  y: state.map.height * TILE - point.y,
});
const mirrorTile = (state: GameState, t: { tileX: number; tileY: number }) => ({
  tileX: state.map.width - 1 - t.tileX,
  tileY: state.map.height - 1 - t.tileY,
});

/** Each side's units in list order, red's mirrored onto blue's half. */
function sides(state: GameState) {
  const describe = (owner: 0 | 1) =>
    state.entities
      .filter((e) => e.owner === owner)
      .map((e) => {
        const at = owner === 0 ? e : mirror(state, e);
        const order = e.order as { type: string; destination?: Point };
        const to =
          order.destination &&
          (owner === 0 ? order.destination : mirror(state, order.destination));
        return {
          kind: e.kind,
          x: at.x,
          y: at.y,
          health: e.health,
          order: order.type,
          to,
        };
      });
  return { blue: describe(0), red: describe(1) };
}

describe("mirrored starts play out mirrored (#343)", () => {
  it.each(MAPS)("lists each side's starting units as twins on %s", (map) => {
    const { blue, red } = sides(createGame(2026, map));
    expect(red).toEqual(blue);
  });

  it.each(MAPS)(
    "tries mirrored production exits in the same order on %s",
    (map) => {
      const state = createGame(2026, map);
      const blueHq = headquarters(state, 0)!;
      const redHq = headquarters(state, 1)!;
      expect([...productionExitTiles(redHq)]).toEqual(
        [...productionExitTiles(blueHq)].map((t) => mirrorTile(state, t)),
      );
      expect(productionExits(redHq)).toEqual(
        productionExits(blueHq).map((p) => mirror(state, p)),
      );
    },
  );

  it.each(MAPS)(
    "sends the computer's scouts to mirrored ground on %s",
    (map) => {
      const state = createGame(2026, map);
      const ai = new SkirmishOpponent();
      const scout = (playerId: 0 | 1) =>
        ai.commands(state, playerId).find((c) => c.type === "attack-move") as {
          destination: Point;
        };
      expect(mirror(state, scout(1).destination)).toEqual(scout(0).destination);
    },
  );

  it("sidesteps a blocking unit to the mirrored side", () => {
    const state = createGame();
    state.entities = state.entities.filter((e) => e.kind === "headquarters");
    const { width, height } = state.map;
    state.map.terrain.fill(0);
    state.map.elevation!.fill(0);
    // A walker heading east with a unit in its way, and red's mirror image.
    const setup = (owner: 0 | 1) => {
      const place = (p: Point) => (owner === 0 ? p : mirror(state, p));
      // Red spawns in the other order, so the twin walkers' ids differ in
      // parity, as they usually do in a match.
      const blocker = () =>
        spawnEntity(state, "soldier", owner, place({ x: 31_100, y: 20_500 }));
      if (owner === 1) blocker();
      const walker = spawnEntity(
        state,
        "soldier",
        owner,
        place(tileCenter(30, 20)),
      );
      if (owner === 0) blocker();
      expect(
        submitCommand(state, {
          type: "move",
          playerId: owner,
          tick: state.tick,
          entityIds: [walker.id],
          destination: place(tileCenter(36, 20)),
        }).ok,
      ).toBe(true);
      return walker;
    };
    const blue = setup(0);
    const red = setup(1);
    expect((red.id - blue.id) % 2).toBe(1);
    expect((width % 2) + (height % 2)).toBe(0);
    let sidestepped = false;
    for (let i = 0; i < 40; i++) {
      step(state);
      expect(mirror(state, red)).toEqual({ x: blue.x, y: blue.y });
      if (blue.y !== 20_500) sidestepped = true;
    }
    expect(sidestepped, "the walker had to step aside").toBe(true);
  });

  it.each(MAPS)(
    "keeps a computer-vs-computer match an exact mirror through its opening on %s",
    (map) => {
      const state = createGame(2026, map);
      const ai = [new SkirmishOpponent(), new SkirmishOpponent()];
      for (let tick = 0; tick < 300; tick++) {
        for (const playerId of [0, 1] as const)
          for (const command of ai[playerId]!.commands(state, playerId))
            submitCommand(state, command);
        step(state);
        const { blue, red } = sides(state);
        expect(red, `tick ${tick}`).toEqual(blue);
        expect(state.players[1].credits).toBe(state.players[0].credits);
      }
    },
  );
});
