import { expect, test, type Page, type TestInfo } from "@playwright/test";

const KEY = "bac-records";

// Same tick-to-mm:ss convention as the HUD match clock (20 ticks/second).
const clock = (tick: number) => {
  const seconds = Math.floor(tick / 20);
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};

const stored = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key), KEY);
const storedCount = async (page: Page) =>
  (JSON.parse((await stored(page)) ?? "[]") as unknown[]).length;
const tick = (page: Page) =>
  page.evaluate(() => window.__BAC__!.snapshot().state.tick);

async function open(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__);
}

/** Starts a match and pauses it, so only test steps advance it. */
async function startPaused(page: Page) {
  const start = page.getByRole("button", { name: "Start skirmish" });
  if (await start.isVisible()) await start.click();
  else await page.getByRole("button", { name: /Play again/ }).click();
  await expect(page.locator("#result-screen")).toBeHidden();
  await page.getByRole("button", { name: /^Pause/ }).click();
}

/** A real defeat: Blue stays idle while the opponent attacks. */
async function defeat(page: Page) {
  await startPaused(page);
  const end = await page.evaluate(() => window.__BAC__!.advance(12000));
  expect(end.outcome).toBe("red");
  await expect(page.locator("#result-title")).toHaveText("Command lost.");
}

/**
 * A staged victory after `ticks`: Red's headquarters is set to zero health,
 * so the next tick removes it and decides the match, as combat would.
 */
async function victory(page: Page, ticks: number) {
  await startPaused(page);
  await page.evaluate((ticks) => window.__BAC__!.advance(ticks), ticks);
  await page.evaluate(async () => {
    const path = "/src/game/session.ts";
    const { view } = await import(/* @vite-ignore */ path);
    view.state.entities.find(
      (e: { owner: number; kind: string }) =>
        e.owner === 1 && e.kind === "headquarters",
    ).health = 0;
  });
  const end = await page.evaluate(() => window.__BAC__!.advance(1));
  expect(end.outcome).toBe("blue");
  await expect(page.locator("#result-title")).toHaveText("Victory.");
  return tick(page);
}

/** The whole card, its actions included, fits the current viewport. */
async function expectCardFits(page: Page, info: TestInfo, name: string) {
  const card = page.locator("#result-screen .start-card");
  const box = (await card.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  await expect(page.locator("#restart")).toBeInViewport();
  await expect(page.locator("#clear-records")).toBeInViewport();
  await page.screenshot({ path: info.outputPath(name) });
}

test("finished matches are recorded once and their bests persist until cleared", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page);
  const bests = page.getByRole("region", { name: "Personal bests" });

  // A defeat counts as played, but sets no best.
  await defeat(page);
  await expect(page.locator("#result-record")).toHaveText(
    "Matches played 1 · won 0",
  );
  await expect(page.locator("#best-time")).toHaveText("—");
  await expect(page.locator("#best-lost")).toHaveText("—");

  // The first victory sets both bests.
  const firstWin = await victory(page, 900);
  await expect(page.locator("#result-record")).toHaveText(
    "Matches played 2 · won 1",
  );
  await expect(page.locator("#best-time")).toHaveText(
    `${clock(firstWin)} New best`,
  );
  await expect(page.locator("#best-lost .best-new")).toHaveText("New best");
  await expectCardFits(page, info, "personal-bests-victory.png");

  // The card keeps refreshing after the match ends; still one record each.
  await page.evaluate(
    () =>
      new Promise((done) => requestAnimationFrame(() => setTimeout(done, 500))),
  );
  expect(await storedCount(page)).toBe(2);

  // After a reload, a slower victory is counted but does not beat the time.
  await page.reload();
  await page.waitForFunction(() => !!window.__BAC__);
  await victory(page, 2400);
  await expect(page.locator("#result-record")).toHaveText(
    "Matches played 3 · won 2",
  );
  await expect(page.locator("#best-time")).toHaveText(clock(firstWin));
  await expect(bests.locator("#best-time .best-new")).toHaveCount(0);
  expect(await storedCount(page)).toBe(3);

  // Clear records empties the stored list and the shown bests.
  await page.getByRole("button", { name: "Clear records" }).click();
  await expect(page.locator("#result-record")).toHaveText(
    "Matches played 0 · won 0",
  );
  await expect(page.locator("#best-time")).toHaveText("—");
  expect(await stored(page)).toBeNull();
  // The cleared match is not recorded again while its card stays open.
  await page.evaluate(() => new Promise((done) => setTimeout(done, 300)));
  expect(await stored(page)).toBeNull();

  // Play again still works from the keyboard-reachable button.
  await page.getByRole("button", { name: /Play again/ }).click();
  await expect(page.locator("#result-screen")).toBeHidden();
  expect(errors).toEqual([]);
});

test("corrupt stored records are ignored", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript((key) => {
    if (!sessionStorage.getItem("seeded")) {
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem(key, "{broken");
    }
  }, KEY);
  await open(page);
  await defeat(page);
  await expect(page.locator("#result-record")).toHaveText(
    "Matches played 1 · won 0",
  );
  expect(await storedCount(page)).toBe(1);
  expect(errors).toEqual([]);
});

test("the result screen still works when storage refuses records", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    };
  });
  await open(page);
  await defeat(page);
  await expect(page.locator("#result-bests-unavailable")).toBeVisible();
  await expect(page.locator("#result-record")).toBeHidden();
  await expect(page.locator("#clear-records")).toBeHidden();
  await page.getByRole("button", { name: /Play again/ }).click();
  await expect(page.locator("#result-screen")).toBeHidden();
  expect(errors).toEqual([]);
});
