import { expect, test } from "vitest";
import { createGame, spawnEntity } from "../../packages/simulation/src/index";
import { describeOrder } from "../../apps/web/src/ui/labels";

test("a Crystal Extractor says how many crystals are left, or that its field is empty (#350)", () => {
  const state = createGame();
  const field = state.map.deposits.find((d) => !d.salvage)!;
  const extractor = spawnEntity(state, "crystal-extractor", 0, {
    x: field.x + 1000,
    y: field.y,
  });
  extractor.extractsDepositId = field.id;
  field.amount = 1240;
  expect(describeOrder(extractor, state)).toBe(
    "Extracting · 1,240 crystals left",
  );
  field.amount = 0;
  expect(describeOrder(extractor, state)).toBe(
    "Depleted · its crystal field is empty",
  );
  extractor.construction = 150;
  expect(describeOrder(extractor, state)).toMatch(/^Under construction · /);
});
