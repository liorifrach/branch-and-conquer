import { expect, test, type Page } from "@playwright/test";

// Same tick-to-mm:ss convention as the HUD match clock (20 ticks/second).
const clock = (tick: number) => {
  const seconds = Math.floor(tick / 20);
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};

// A jump re-runs the match from its start a few milliseconds a frame.
const SEEK = { timeout: 90_000 };

const liveState = (page: Page) =>
  page.evaluate(() => JSON.stringify(window.__BAC__!.snapshot().state));
const replayTick = (page: Page) =>
  page.evaluate(() => window.__BAC__!.snapshot().state.tick);

/**
 * Plays a real match to its end: Blue gives one order through the panel, then
 * stays idle while the opponent attacks. Returns the final tick.
 */
async function finishedMatch(page: Page): Promise<number> {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__);
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.locator("#home").click();
  await page.locator("#produce-soldier").click();
  await page.getByRole("button", { name: /^Pause/ }).click();
  for (let i = 0; i < 4; i++) {
    const end = await page.evaluate(() => window.__BAC__!.advance(12000));
    if (end.outcome !== "playing") break;
  }
  await expect(page.locator("#result-screen")).toBeVisible();
  return replayTick(page);
}

test("a finished match can be watched again, paused, sped up and sought", async ({
  page,
}, info) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const end = await finishedMatch(page);
  const finalState = await liveState(page);
  await expect(
    page.getByRole("button", { name: "Watch replay" }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("result-card-watch-replay.png"),
  });

  // The result card offers the replay; opening it hides the card and the
  // command panel, and shows the controls at the start of the match.
  await page.getByRole("button", { name: "Watch replay" }).click();
  await expect(page.locator("#result-screen")).toBeHidden();
  await expect(page.locator("#replay-bar")).toBeVisible();
  await expect(page.locator("#replay-time")).toHaveText(
    `00:00 / ${clock(end)}`,
  );
  // It starts playing at once, so a few ticks may have passed.
  expect(await replayTick(page)).toBeLessThan(100);
  await expect(page.locator(".sidebar")).toHaveJSProperty("inert", true);

  // Watching cannot give an order: the same order the player gave is refused.
  const refused = await page.evaluate(async () => {
    const path = "/src/game/session.ts";
    const { issue, view } = await import(/* @vite-ignore */ path);
    const hq = view.state.entities.find(
      (e: { owner: number; kind: string }) =>
        e.owner === 0 && e.kind === "headquarters",
    );
    return issue({ type: "produce", headquartersId: hq.id, kind: "soldier" });
  });
  expect(refused).toBe(false);

  // Pause, step exact ticks, change the speed.
  await page.locator("#replay-toggle").click();
  await expect(page.locator("#replay-toggle")).toContainText("Play");
  await page.evaluate(() => window.__BAC__!.advance(600));
  await expect(page.locator("#replay-time")).toHaveText(
    `${clock(600)} / ${clock(end)}`,
  );
  await page.locator('[data-replay-speed="4"]').click();
  await expect(page.locator('[data-replay-speed="4"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator('[data-replay-speed="1"]')).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await page.screenshot({ path: info.outputPath("replay-viewer.png") });

  // Seeking forward, then back, lands on the asked tick.
  const middle = Math.floor(end / 2);
  await page.locator("#replay-seek").fill(String(middle));
  await expect.poll(() => replayTick(page), SEEK).toBe(middle);
  await expect(page.locator("#replay-time")).toHaveText(
    `${clock(middle)} / ${clock(end)}`,
  );
  await page.locator("#replay-seek").fill("300");
  await expect.poll(() => replayTick(page), SEEK).toBe(300);
  await expect(page.locator("#replay-time")).toHaveText(
    `${clock(300)} / ${clock(end)}`,
  );

  // Seeking to the end ends in exactly the state the match ended in.
  await page.locator("#replay-seek").fill(String(end));
  await expect(page.locator("#replay-status")).toContainText(
    "matches the recorded match",
    SEEK,
  );
  expect(await replayTick(page)).toBe(end);
  expect(await liveState(page)).toBe(finalState);
  await expect(page.locator("#result-screen")).toBeHidden();

  // Back to results shows the finished match again, unchanged.
  await page.locator("#replay-close").click();
  await expect(page.locator("#replay-bar")).toBeHidden();
  await expect(page.locator("#result-screen")).toBeVisible();
  await expect(page.locator(".sidebar")).toHaveJSProperty("inert", false);
  expect(await liveState(page)).toBe(finalState);

  // Escape closes a replay too.
  await page.getByRole("button", { name: "Watch replay" }).click();
  await expect(page.locator("#replay-bar")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#replay-bar")).toBeHidden();
  await expect(page.locator("#result-screen")).toBeVisible();

  // A new match starts normally and has nothing to watch until it ends.
  await page.getByRole("button", { name: /Play again/ }).click();
  await expect(page.locator("#result-screen")).toBeHidden();
  await expect(page.locator("#replay-bar")).toBeHidden();
  expect(await replayTick(page)).toBeLessThan(100);
  expect(errors).toEqual([]);
});
