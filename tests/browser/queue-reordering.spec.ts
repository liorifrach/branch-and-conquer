import { expect, test } from "@playwright/test";
import { KEYBOARD_TEST_BUDGET, openGame } from "./keyboard-match";

test("queue controls reorder waiting units without touching active production", async ({
  page,
}) => {
  test.setTimeout(KEYBOARD_TEST_BUDGET);
  const errors = await openGame(page);
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__!.snapshot().state.tick > 2);

  await page.evaluate(async () => {
    const path = "/src/game/session.ts";
    const {
      view,
    }: {
      view: typeof import("../../apps/web/src/game/session").view;
    } = await import(/* @vite-ignore */ path);
    const hq = view.state.entities.find(
      (e) => e.owner === 0 && e.kind === "headquarters",
    )!;
    hq.queue = [
      { id: 901, kind: "tank", total: 300, remaining: 290 },
      { id: 902, kind: "soldier", total: 100, remaining: 100 },
      { id: 903, kind: "harvester", total: 180, remaining: 180 },
    ];
    view.state.nextProductionId = 904;
  });
  const order = () =>
    page.evaluate(() => {
      const state = window.__BAC__!.snapshot().state;
      return state.entities
        .find((e) => e.owner === 0 && e.kind === "headquarters")!
        .queue.map((item) => item.id);
    });

  const activeUp = page.locator(".queue-item").first().locator(".queue-up");
  const waitingUp = page.locator(".queue-item").nth(2).locator(".queue-up");
  await expect(waitingUp).toBeEnabled();
  await expect(activeUp).toBeDisabled();
  await expect(
    page.locator(".queue-item").nth(1).locator(".queue-up"),
  ).toBeDisabled();

  await waitingUp.click();
  await expect.poll(order).toEqual([901, 903, 902]);
  await expect(page.locator(".queue-item strong")).toHaveText([
    "Tank",
    "Harvester",
    "Sentinel",
  ]);
  await expect(
    page.locator(".queue-item").nth(1).locator(".queue-down"),
  ).toBeEnabled();
  // The same unit can move back down, preserving its queue identity.
  await page.locator(".queue-item").nth(1).locator(".queue-down").click();
  await expect.poll(order).toEqual([901, 902, 903]);

  const data = await page.evaluate(() => {
    const hq = window
      .__BAC__!.snapshot()
      .state.entities.find((e) => e.owner === 0 && e.kind === "headquarters")!;
    return hq.queue.map((item) => ({ id: item.id, remaining: item.remaining }));
  });
  expect(data[0]!.id).toBe(901);
  expect(data[0]!.remaining).toBeGreaterThan(0);
  expect(data[1]).toEqual({ id: 902, remaining: 100 });
  expect(data[2]).toEqual({ id: 903, remaining: 180 });
  expect(errors).toEqual([]);
});
