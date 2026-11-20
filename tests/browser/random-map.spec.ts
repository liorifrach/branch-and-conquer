import { expect, test } from "@playwright/test";
import { restartFromPause } from "./match-controls";

test("selects Randomly Generated Map with replayable seed, keeps seed on restart, varies by seed, and switches back", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/?seed=424242");
  const battlefield = page.getByRole("combobox", {
    name: "Battlefield",
    exact: true,
  });
  const seedRow = page.locator("#battlefield-seed-row");
  const seedInput = page.locator("#battlefield-seed");
  const newSeedButton = page.getByRole("button", {
    name: "New seed",
    exact: true,
  });
  const start = page.getByRole("button", { name: /^Start skirmish/ });
  const pause = page.getByRole("button", { name: /^Pause/ });
  const canvas = page.locator("#game canvas");

  const snapshotMap = () =>
    page.evaluate(() => {
      const { state } = window.__BAC__!.snapshot();
      return {
        id: state.map.id ?? "verdant-divide",
        generatorVersion: state.map.generatorVersion,
        width: state.map.width,
        height: state.map.height,
        seed: state.seed,
        terrain: state.map.terrain.join(""),
        exploredCount: state.explored[0].filter((t) => t === 1).length,
        totalTiles: state.map.terrain.length,
      };
    });

  // Seed input stays hidden while Verdant Divide is selected.
  await expect(battlefield).toHaveValue("verdant-divide");
  await expect(seedRow).toBeHidden();

  // Select Randomly Generated Map from the dropdown.
  await battlefield.selectOption({ label: "Randomly Generated Map" });
  await expect(battlefield).toHaveValue("random");
  await expect(seedRow).toBeVisible();
  await expect(seedInput).toHaveValue("424242");

  await start.click();
  await expect.poll(async () => (await snapshotMap()).id).toBe("random");
  const firstRun = await snapshotMap();
  expect(firstRun.generatorVersion).toBe(1);
  expect(firstRun.width).toBe(72);
  expect(firstRun.height).toBe(48);
  expect(firstRun.seed).toBe(424242);
  // Fog of war is active on the generated map.
  expect(firstRun.exploredCount).toBeGreaterThan(0);
  expect(firstRun.exploredCount).toBeLessThan(firstRun.totalTiles / 4);

  await expect(page.locator("#map-name")).toHaveText("RANDOMLY GENERATED MAP");
  await expect(page.locator("#map-details")).toHaveText(
    "72 × 48 · SEED 424242 · FOG OF WAR",
  );
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());
  await expect(canvas).toBeVisible();

  // Restart keeps both the random map and the exact same seed/terrain.
  await pause.click();
  await restartFromPause(page);
  await expect(page.locator("#paused-banner")).toBeHidden();
  const afterRestart = await snapshotMap();
  expect(afterRestart.id).toBe("random");
  expect(afterRestart.seed).toBe(424242);
  expect(afterRestart.terrain).toBe(firstRun.terrain);

  // Return to Main menu, pick a different seed, and verify a different layout generates.
  await pause.click();
  await page.getByRole("button", { name: "Main menu", exact: true }).click();
  await expect(battlefield).toHaveValue("random");
  await expect(seedRow).toBeVisible();
  await expect(seedInput).toHaveValue("424242");

  // New seed button updates the seed input cleanly.
  await newSeedButton.click();
  const rolledValue = await seedInput.inputValue();
  expect(rolledValue).toMatch(/^\d{6}$/);

  // Explicit seed replay works for a second known seed.
  await seedInput.fill("777777");
  await start.click();
  await expect.poll(async () => (await snapshotMap()).seed).toBe(777777);
  const secondRun = await snapshotMap();
  expect(secondRun.id).toBe("random");
  expect(secondRun.terrain).not.toBe(firstRun.terrain);
  await expect(page.locator("#map-details")).toHaveText(
    "72 × 48 · SEED 777777 · FOG OF WAR",
  );
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());

  // Switch back to Verdant Divide cleanly and confirm seed row hides again.
  await pause.click();
  await page.getByRole("button", { name: "Main menu", exact: true }).click();
  await battlefield.selectOption({ label: "Verdant Divide" });
  await expect(seedRow).toBeHidden();
  await start.click();
  await expect
    .poll(async () => (await snapshotMap()).id)
    .toBe("verdant-divide");
  await expect(page.locator("#map-name")).toHaveText("VERDANT DIVIDE");
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());

  expect(errors).toEqual([]);
});
