import { expect, test, type Page } from "@playwright/test";
import { exploreBattlefield } from "./fog";

// A selection must not block the main thread: before #68's repair the first
// portrait readback took 0.6–1.0 s in a 2-CPU Node 24 container (2.6–7.2 s
// on slower machines). Afterwards selections cause no task longer than an
// idle battlefield frame (≤ ~80 ms there), so 400 ms leaves room for slower
// machines while still failing the old readback.
const LONGEST_TASK_MS = 400;

const portrait = (page: Page) => page.locator("#portrait");

/** Runs `select`, waits for the `key` portrait, returns the longest task. */
async function longestTaskWhile(
  page: Page,
  key: string,
  select: () => Promise<unknown>,
): Promise<number> {
  await page.evaluate(() => {
    const w = window as unknown as {
      longest: number;
      observer?: PerformanceObserver;
    };
    w.longest = 0;
    w.observer?.disconnect();
    w.observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        w.longest = Math.max(w.longest, entry.duration);
    });
    w.observer.observe({ type: "longtask" });
  });
  await select();
  await expect(portrait(page)).toHaveAttribute("data-portrait", key);
  await expect(portrait(page)).toBeVisible();
  // Long-task entries are delivered asynchronously; let them arrive.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 50)));
  return page.evaluate(
    () => (window as unknown as { longest: number }).longest,
  );
}

/** Selects entities through the session, like a box selection would. */
async function selectIds(page: Page, ids: number[]): Promise<void> {
  await page.evaluate(async (ids) => {
    const session = "/src/game/session.ts";
    const { view } = (await import(/* @vite-ignore */ session)) as {
      view: { selected: number[] };
    };
    view.selected = ids;
  }, ids);
}

async function clickEntity(page: Page, id: number): Promise<void> {
  const point = await page.evaluate(
    (id) => window.__BAC__!.screenPoint(id)!,
    id,
  );
  await page.mouse.click(point.x, point.y);
}

async function entityId(page: Page, owner: number, kind: string) {
  return page.evaluate(
    ([owner, kind]) =>
      window
        .__BAC__!.snapshot()
        .state.entities.find((e) => e.owner === owner && e.kind === kind)!.id,
    [owner, kind] as const,
  );
}

/**
 * Reads the shown portrait: its size, how many pixels are visible, and a
 * fingerprint of every pixel, so tests compare the artwork itself.
 */
async function portraitPixels(page: Page) {
  return portrait(page).evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas
      .getContext("2d", { willReadFrequently: true })!
      .getImageData(0, 0, canvas.width, canvas.height);
    let visible = 0,
      fingerprint = 0;
    for (let i = 0; i < data.length; i++) {
      fingerprint = (fingerprint * 31 + data[i]!) | 0;
      if (i % 4 === 3 && data[i]! > 0) visible++;
    }
    return {
      width: canvas.width,
      height: canvas.height,
      visible,
      fingerprint,
    };
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await page.getByRole("button", { name: "Start skirmish" }).click();
});

test("selecting units and buildings updates the portrait without a long main-thread task", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await expect(portrait(page)).toBeHidden();

  // The first selection, by pointer: the case that used to block.
  const sentinel = await entityId(page, 0, "soldier");
  expect(
    await longestTaskWhile(page, "soldier-0", () =>
      clickEntity(page, sentinel),
    ),
  ).toBeLessThan(LONGEST_TASK_MS);
  await expect(page.locator("#selection-title")).toHaveText("Sentinel");
  const blueSentinel = await portraitPixels(page);
  expect(blueSentinel).toMatchObject({ width: 96, height: 96 });
  expect(blueSentinel.visible).toBeGreaterThan(500);

  // Each baked sheet's portrait is one frame at that sheet's own size: the
  // headquarters' single 256 px frame and the Harvester's 80 px frame.
  expect(
    await longestTaskWhile(page, "headquarters-0", () => clickEntity(page, 1)),
  ).toBeLessThan(LONGEST_TASK_MS);
  await expect(page.locator("#selection-title")).toHaveText("Headquarters");
  const headquarters = await portraitPixels(page);
  expect(headquarters).toMatchObject({ width: 256, height: 256 });
  expect(headquarters.visible).toBeGreaterThan(500);
  const harvester = await entityId(page, 0, "harvester");
  expect(
    await longestTaskWhile(page, "harvester-0", () =>
      selectIds(page, [harvester]),
    ),
  ).toBeLessThan(LONGEST_TASK_MS);
  const rover = await portraitPixels(page);
  expect(rover).toMatchObject({ width: 80, height: 80 });
  expect(rover.visible).toBeGreaterThan(500);

  // The other team's unit gets its own team-coloured portrait. Red's base
  // starts unexplored and hidden enemies cannot stay selected, so this staged
  // step explores the battlefield first (see fog.ts).
  await exploreBattlefield(page);
  const redSentinel = await entityId(page, 1, "soldier");
  expect(
    await longestTaskWhile(page, "soldier-1", () =>
      selectIds(page, [redSentinel]),
    ),
  ).toBeLessThan(LONGEST_TASK_MS);
  const red = await portraitPixels(page);
  expect(red.visible).toBeGreaterThan(500);
  expect(red.fingerprint).not.toBe(blueSentinel.fingerprint);

  // Selecting the first kind again shows the identical artwork.
  expect(
    await longestTaskWhile(page, "soldier-0", () =>
      clickEntity(page, sentinel),
    ),
  ).toBeLessThan(LONGEST_TASK_MS);
  expect(await portraitPixels(page)).toEqual(blueSentinel);
  expect(errors).toEqual([]);
});

test("portraits stay correct after a restart", async ({ page }) => {
  // Restart rebuilds the battlefield: ~12 s of load plus ~10 s of reset at
  // 1920×1080 in the maintainer's container (#64's measured trace), so this
  // scenario does nothing else and gets a bounded 60 s budget.
  test.setTimeout(60_000);
  const sentinel = await entityId(page, 0, "soldier");
  await longestTaskWhile(page, "soldier-0", () => clickEntity(page, sentinel));
  const before = await portraitPixels(page);
  await page.getByRole("button", { name: /^Pause/ }).click();
  await page.getByRole("button", { name: "Restart skirmish" }).click();
  // Restart clears the selection and resumes play.
  await expect(portrait(page)).toBeHidden();
  await expect(page.locator("#paused-banner")).toBeHidden();
  const again = await entityId(page, 0, "soldier");
  expect(
    await longestTaskWhile(page, "soldier-0", () => clickEntity(page, again)),
  ).toBeLessThan(LONGEST_TASK_MS);
  expect(await portraitPixels(page)).toEqual(before);
});
