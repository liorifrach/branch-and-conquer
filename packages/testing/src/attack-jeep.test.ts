import { expect, it } from "vitest";
import { DEFINITIONS, tileCenter } from "@bac/content";
import { createGame, headquarters, step, submitCommand } from "@bac/simulation";
import { productionGroupOf } from "../../../apps/web/src/ui/production-groups";
import { exploreAll } from "./explore";

it("produces a selectable ground vehicle and follows a normal move order", () => {
  const kind = "attack-jeep";
  expect(productionGroupOf(kind)).toBe("vehicles");
  const state = exploreAll(createGame());
  state.entities = state.entities.filter(
    (entity) => entity.kind === "headquarters",
  );
  state.players[0].credits = 1000;
  const hq = headquarters(state, 0)!;
  expect(
    submitCommand(state, {
      type: "produce",
      playerId: 0,
      tick: state.tick,
      headquartersId: hq.id,
      kind,
    }),
  ).toEqual({ ok: true });

  for (let tick = 0; tick <= DEFINITIONS[kind].buildTicks; tick++) step(state);
  const jeep = state.entities.find(
    (entity) => entity.kind === kind && entity.owner === 0,
  )!;
  expect(jeep).toBeDefined();
  expect(jeep.health).toBe(180);

  const start = { x: jeep.x, y: jeep.y };
  expect(
    submitCommand(state, {
      type: "move",
      playerId: 0,
      tick: state.tick,
      entityIds: [jeep.id],
      destination: tileCenter(
        Math.floor(hq.x / 1000) + 5,
        Math.floor(hq.y / 1000),
      ),
    }),
  ).toEqual({ ok: true });
  for (let tick = 0; tick < 30; tick++) step(state);
  expect({ x: jeep.x, y: jeep.y }).not.toEqual(start);
});
