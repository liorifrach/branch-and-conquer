import { expect, test, type Page } from "@playwright/test";

const selected = (page: Page) =>
  page.evaluate(() => [...window.__BAC__!.snapshot().selected].sort());
const message = (page: Page) => page.locator("#message");

test("control groups save, recall, replace, clear, and reset with the match", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__!.snapshot().state.tick > 2);
  const soldiers = await page.evaluate(() =>
    window
      .__BAC__!.snapshot()
      .state.entities.filter((e) => e.owner === 0 && e.kind === "soldier")
      .map((e) => e.id)
      .sort(),
  );
  expect(soldiers).toHaveLength(3);
  const [first, second] = soldiers as [number, number, number];

  // Shift+1 saves the current selection; the bar shows the group and count.
  await expect(page.locator("#control-groups")).toBeHidden();
  await page.getByRole("button", { name: "Select combat units" }).click();
  await page.keyboard.press("Shift+Digit1");
  await expect(message(page)).toHaveText("Group 1 set: 3 units.");
  const groupOne = page.locator("#control-group-1");
  await expect(groupOne).toBeVisible();
  await expect(groupOne).toHaveAttribute("aria-label", /3 Sentinels/);
  await expect(groupOne).toHaveAttribute("aria-pressed", "true");

  // 1 restores exactly that selection after it changes.
  await page.keyboard.press("Escape");
  await expect.poll(() => selected(page)).toEqual([]);
  await expect(groupOne).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Digit1");
  await expect.poll(() => selected(page)).toEqual(soldiers);
  await expect(message(page)).toHaveText("Group 1 selected: 3 units.");

  // Saving again replaces the group.
  const firstPoint = await page.evaluate(
    (id) => window.__BAC__!.screenPoint(id)!,
    first,
  );
  await page.mouse.click(firstPoint.x, firstPoint.y);
  await expect.poll(() => selected(page)).toEqual([first]);
  await page.keyboard.press("Shift+Digit1");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Digit1");
  await expect.poll(() => selected(page)).toEqual([first]);

  // Adding: recall, Shift-click another unit, save again.
  const secondPoint = await page.evaluate(
    (id) => window.__BAC__!.screenPoint(id)!,
    second,
  );
  await page.keyboard.down("Shift");
  await page.mouse.click(secondPoint.x, secondPoint.y);
  await page.keyboard.up("Shift");
  await page.keyboard.press("Shift+Digit1");
  await expect(groupOne.locator("strong")).toHaveText("2");

  // Clicking a group in the bar selects it too.
  await page.keyboard.press("Escape");
  // Confirm the selection cleared before clicking.
  await expect.poll(() => selected(page)).toEqual([]);
  await groupOne.click();
  await expect.poll(() => selected(page)).toEqual([first, second].sort());

  // The headquarters can be grouped; an empty selection clears a group.
  await page.getByRole("button", { name: /Headquarters/ }).click();
  await page.keyboard.press("Shift+Digit2");
  await expect(page.locator("#control-group-2")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Digit2");
  await expect.poll(() => selected(page)).toEqual([1]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Shift+Digit2");
  await expect(message(page)).toHaveText("Group 2 cleared.");
  await expect(page.locator("#control-group-2")).toBeHidden();
  await page.keyboard.press("Digit2");
  await expect.poll(() => selected(page)).toEqual([]);
  await expect(message(page)).toHaveText(/^Group 2 is empty\./);

  // A destroyed unit drops out of its group. The test marks one destroyed;
  // the simulation removes it on its next tick, as after real combat.
  await page.evaluate(async (id) => {
    const path = "/src/game/session.ts";
    const { view } = await import(/* @vite-ignore */ path);
    view.state.entities.find((e: { id: number }) => e.id === id).health = 0;
  }, second);
  await page.waitForFunction(
    (id) => !window.__BAC__!.snapshot().state.entities.some((e) => e.id === id),
    second,
  );
  await page.keyboard.press("Digit1");
  await expect.poll(() => selected(page)).toEqual([first]);
  await expect(groupOne.locator("strong")).toHaveText("1");

  // Keys do nothing while paused.
  await page.keyboard.press("Escape");
  await expect.poll(() => selected(page)).toEqual([]);
  await page.getByRole("button", { name: /^Pause/ }).click();
  await page.keyboard.press("Digit1");
  await expect.poll(() => selected(page)).toEqual([]);

  // Restarting removes every group.
  await page.locator("#restart-match").click();
  await expect(page.locator("#control-groups")).toBeHidden();
  await page.keyboard.press("Digit1");
  await expect.poll(() => selected(page)).toEqual([]);
  await expect(message(page)).toHaveText(/^Group 1 is empty\./);
  expect(errors).toEqual([]);
});
