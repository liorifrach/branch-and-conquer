import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import {
  DEFINITIONS,
  HARVEST_AMOUNT,
  HARVEST_CAPACITY,
  HARVEST_TICKS,
} from "../../packages/content/src";
import { TICKS_PER_SECOND, TILE } from "../../packages/shared/src";
import { almanacEntries } from "../../apps/web/src/ui/almanac-data";

const dialog = (page: Page) => page.getByRole("dialog", { name: "Almanac" });
const card = (page: Page, kind: string) =>
  dialog(page).locator(`.almanac-card[data-kind="${kind}"]`);

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
});

test("lists every troop and building with stats taken from the game data", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page
    .getByRole("navigation", { name: "Main menu" })
    .getByRole("button", { name: "Almanac" })
    .click();
  await expect(dialog(page)).toBeVisible();

  // Every kind in the game appears, in its group, with the derived values.
  const entries = almanacEntries();
  expect(entries.map((e) => e.kind).sort()).toEqual(
    Object.keys(DEFINITIONS).sort(),
  );
  for (const entry of entries) {
    const item = card(page, entry.kind);
    await expect(item.getByRole("heading")).toHaveText(entry.name);
    await expect(item.locator(".almanac-role")).toHaveText(entry.role);
    await expect(
      dialog(page)
        .locator("section", {
          has: page.getByRole("heading", { name: entry.group }),
        })
        .locator(`.almanac-card[data-kind="${entry.kind}"]`),
    ).toHaveCount(1);
    for (const stat of [...entry.headline, ...entry.details])
      await expect(
        item.locator("dt", { hasText: stat.label }).first(),
      ).toBeAttached();
    const shown = await item
      .locator("dl")
      .evaluateAll((lists) =>
        lists.flatMap((list) =>
          [...list.querySelectorAll("div")].map(
            (row) =>
              `${row.querySelector("dt")!.textContent}=${row.querySelector("dd")!.textContent}`,
          ),
        ),
      );
    expect(shown).toEqual(
      [...entry.headline, ...entry.details].map((s) => `${s.label}=${s.value}`),
    );
  }

  // Independent of the almanac's own code: every expected value is computed
  // here from the content definitions and rules, so changing a stat in
  // packages/content updates the almanac and this test together, while a
  // hard-coded number in the almanac would fail.
  const decimal = (value: number) =>
    Number.isInteger(value) ? String(value) : value.toFixed(1);
  for (const [kind, def] of Object.entries(DEFINITIONS)) {
    const item = card(page, kind);
    const headline = item.locator(".almanac-headline");
    await expect(headline).toContainText(`Health${def.health}`);
    if (def.cost > 0) await expect(headline).toContainText(`Cost◆ ${def.cost}`);
    else await expect(item).not.toContainText("Cost");
    if (def.damage > 0) {
      await expect(headline).toContainText(
        `Damage / s${decimal((def.damage * TICKS_PER_SECOND) / def.cooldown)}`,
      );
      await expect(headline).toContainText(
        `Range${decimal(def.range / TILE)} tiles`,
      );
      await item.getByText("More stats").click();
      const details = item.locator(".almanac-details");
      await expect(details).toContainText(`Damage per shot${def.damage}`);
      await expect(details).toContainText(
        `Time between shots${decimal(def.cooldown / TICKS_PER_SECOND)} s`,
      );
    } else {
      // Units without a weapon never show zero combat figures.
      await expect(item).not.toContainText("Damage");
    }
    if (def.category === "unit") {
      const details = item.locator(".almanac-details");
      if (!(await details.isVisible()))
        await item.getByText("More stats").click();
      await expect(details).toContainText(
        `Speed${decimal((def.speed * TICKS_PER_SECOND) / TILE)} tiles / s`,
      );
      await expect(details).toContainText(
        `Build time${decimal(def.buildTicks / TICKS_PER_SECOND)} s`,
      );
    }
    if (def.behavior === "harvest") {
      // An economic unit shows its income from the harvesting rules.
      await expect(headline).toContainText(`Load${HARVEST_CAPACITY}`);
      await expect(headline).toContainText(
        `Rate${decimal((HARVEST_AMOUNT * TICKS_PER_SECOND) / HARVEST_TICKS)}/s`,
      );
    }
  }

  // Portraits use the battlefield artwork.
  for (const entry of entries)
    await expect(card(page, entry.kind).locator("img")).toBeVisible();

  await mkdir("output/playwright", { recursive: true });
  await page.screenshot({
    path: `output/playwright/almanac-${testInfo.project.name}.png`,
  });
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await expect(
    page.getByRole("navigation", { name: "Main menu" }),
  ).toBeVisible();
  expect(await page.evaluate(() => window.__BAC__!.snapshot().state.tick)).toBe(
    0,
  );
  expect(errors).toEqual([]);
});

test("opens from the pause panel and keeps the match paused when closed", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.getByRole("button", { name: /^Pause/ }).click();
  await page
    .locator("#paused-banner")
    .getByRole("button", { name: "Almanac" })
    .click();
  await expect(dialog(page)).toBeVisible();
  const tick = await page.evaluate(() => window.__BAC__!.snapshot().state.tick);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__BAC__!.snapshot().state.tick)).toBe(
    tick,
  );
  await page.getByRole("button", { name: "Close almanac" }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(page.locator("#paused-banner")).toBeVisible();
});
