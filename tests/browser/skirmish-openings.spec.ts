import { expect, test } from "@playwright/test";

async function roster(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    const state = window.__BAC__!.snapshot().state;
    return {
      opening: state.opening ?? "standard",
      // The AI may spend on tick zero before Pause is clicked. Account for
      // its paid queue instead of requiring its live wallet to stay untouched.
      reserveAndQueue: state.players.map(
        (p, owner) =>
          p.credits -
          p.gathered +
          state.entities
            .filter((e) => e.owner === owner)
            .reduce(
              (sum, e) =>
                sum + e.queue.reduce((total, job) => total + job.price, 0),
              0,
            ),
      ),
      units: [0, 1].map((owner) =>
        state.entities
          .filter((e) => e.owner === owner && e.kind !== "headquarters")
          .map((e) => e.kind),
      ),
    };
  });
}

test("native Economy selection, symmetric deployment, restart and result replay", async ({
  page,
}, info) => {
  await page.goto("/?seed=2026");
  await page.getByRole("radio", { name: /^Standard/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: /^Economy/ })).toBeChecked();
  await expect(page.locator(".skirmish-openings")).toContainText(
    "850 per army",
  );
  await expect(page.locator(".skirmish-openings")).toContainText(
    "320 credits left",
  );
  await page.screenshot({ path: info.outputPath("opening-menu.png") });
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.getByRole("button", { name: /^Pause/ }).click();
  const initial = await roster(page);
  expect(initial.opening).toBe("economy");
  expect(initial.units).toEqual([
    ["harvester", "harvester", "soldier"],
    ["harvester", "harvester", "soldier"],
  ]);
  expect(initial.reserveAndQueue).toEqual([320, 320]);
  await page.screenshot({ path: info.outputPath("economy-start.png") });
  await page.locator("#restart-match").click();
  await page.locator("#restart-match").press("Enter");
  await expect.poll(() => roster(page)).toEqual(initial);
  // A staged terminal state exercises the native result/replay entry point.
  await page.evaluate(async () => {
    const url = performance
      .getEntriesByType("resource")
      .map((e) => e.name)
      .find((n) => new URL(n).pathname.endsWith("/src/game/session.ts"))!;
    const { view } = await import(/* @vite-ignore */ url);
    view.state.entities = view.state.entities.filter(
      (e: { kind: string; owner: number }) =>
        e.kind !== "headquarters" || e.owner !== 1,
    );
    window.__BAC__!.advance(1);
  });
  await expect(page.locator("#result-screen")).toBeVisible();
  await expect(page.locator("#result-bests-title")).toHaveText(
    "Personal bests · Economy",
  );
  await page.getByRole("button", { name: /Play again/ }).click();
  await expect.poll(() => roster(page)).toEqual(initial);
});

test("Armored Defense and mode isolation", async ({ page }) => {
  await page.goto("/?seed=2026");
  await page.getByRole("radio", { name: /^Armored Defense/ }).check();
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.getByRole("button", { name: /^Pause/ }).click();
  const initial = await roster(page);
  expect(initial.opening).toBe("armored-defense");
  expect(initial.units).toEqual([
    ["harvester", "soldier", "tank"],
    ["harvester", "soldier", "tank"],
  ]);
  expect(initial.reserveAndQueue).toEqual([240, 240]);
  await page.locator("#pause-menu").click();
  await page.getByRole("button", { name: /Survival ·/ }).click();
  await page.getByRole("button", { name: /^Pause/ }).click();
  const survival = await roster(page);
  expect(survival.opening).toBe("standard");
  expect(survival.units).toEqual([
    ["harvester", "soldier", "soldier", "soldier"],
    [],
  ]);
  await page.locator("#pause-menu").click();
  await page.getByRole("button", { name: /Play the tutorial/ }).click();
  await expect.poll(async () => (await roster(page)).opening).toBe("standard");
  expect((await roster(page)).units[0]).toEqual([
    "harvester",
    "soldier",
    "soldier",
    "soldier",
  ]);
});
