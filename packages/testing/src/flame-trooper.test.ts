import { expect, it } from "vitest";
import { tileCenter } from "@bac/content";
import {
  canAttackGarrison,
  createGame,
  hashState,
  restore,
  serialize,
  spawnEntity,
  step,
  submitCommand,
} from "@bac/simulation";
import { productionGroupOf } from "../../../apps/web/src/ui/production-groups";
import { exploreAll } from "./explore";

it.each([0, 1] as const)(
  "fires a stationary infantry-only cone for owner %i",
  (owner) => {
    const state = exploreAll(createGame());
    state.entities = state.entities.filter(
      (entity) => entity.kind === "headquarters",
    );
    state.map.terrain.fill(0);
    state.map.elevation!.fill(0);
    const origin = tileCenter(25, 22);
    const trooper = spawnEntity(state, "flame-trooper", owner, origin);
    const enemy = owner === 0 ? 1 : 0;
    const position = (dx: number, dy: number) => ({
      x: origin.x + dx,
      y: origin.y + dy,
    });
    const target = spawnEntity(state, "soldier", enemy, position(1000, 0));
    const inside = spawnEntity(state, "soldier", enemy, position(1550, 800));
    const outside = spawnEntity(state, "soldier", enemy, position(1400, 900));
    const far = spawnEntity(state, "soldier", enemy, position(1986, 0));
    const tank = spawnEntity(state, "tank", enemy, position(1450, 0));
    const dog = spawnEntity(state, "attack-dog", enemy, position(1250, -500));
    const ally = spawnEntity(state, "soldier", owner, position(1500, -400));
    for (const unit of [target, inside, outside, far, tank, dog, ally])
      unit.weapon!.nextAttack = Number.MAX_SAFE_INTEGER;

    const command = { playerId: owner, entityIds: [trooper.id] };
    expect(productionGroupOf("flame-trooper")).toBe("infantry");
    expect(canAttackGarrison(trooper)).toBe(false);
    expect(
      submitCommand(state, {
        ...command,
        type: "attack",
        tick: state.tick,
        targetId: dog.id,
      }).ok,
    ).toBe(false);
    expect(
      submitCommand(state, {
        ...command,
        type: "move",
        tick: state.tick,
        destination: position(-1000, 0),
      }).ok,
    ).toBe(true);
    step(state);
    step(state);
    expect(target.health).toBe(target.maxHealth);
    expect(
      submitCommand(state, {
        ...command,
        type: "attack",
        tick: state.tick,
        targetId: target.id,
      }).ok,
    ).toBe(true);
    step(state);
    expect(target.health).toBe(target.maxHealth - 18);
    expect(inside.health).toBe(inside.maxHealth - 18);
    expect(target.burn).toBeDefined();
    expect(inside.burn).toEqual(target.burn);
    for (const unit of [outside, far, tank, dog, ally])
      expect(unit.health).toBe(unit.maxHealth);

    const restored = restore(serialize(state));
    for (let tick = 0; tick < 31; tick++) {
      step(state);
      step(restored);
      expect(hashState(restored)).toBe(hashState(state));
    }
    expect(target.health).toBe(target.maxHealth - 45);
    expect(target.burn!.until - state.tick).toBe(38);
    state.entities = state.entities.filter((unit) => unit.id !== trooper.id);
    for (let tick = 0; tick < 40; tick++) step(state);
    expect(target.health).toBe(target.maxHealth - 57);
    expect(target.burn).toBeUndefined();
    step(state);
    expect(target.health).toBe(target.maxHealth - 57);
  },
);

it("trains the Flame Trooper from the headquarters infantry queue", () => {
  const state = createGame();
  state.players[0].credits = 160;
  const headquarters = state.entities.find(
    (entity) => entity.kind === "headquarters" && entity.owner === 0,
  )!;
  expect(
    submitCommand(state, {
      type: "produce",
      playerId: 0,
      tick: state.tick,
      headquartersId: headquarters.id,
      kind: "flame-trooper",
    }).ok,
  ).toBe(true);
  for (let tick = 0; tick <= 140; tick++) step(state);
  expect(
    state.entities.filter(
      (entity) => entity.kind === "flame-trooper" && entity.owner === 0,
    ),
  ).toHaveLength(1);
});
