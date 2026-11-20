import { expect, test } from "@playwright/test";
import type { GameView } from "../../apps/web/src/game/session";

type Change = "explore" | "damage" | "destroy";

test("objective panel follows the observed enemy HQ: unknown → located → damaged → result", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.waitForFunction(() => window.__BAC__?.viewDrawn());
  await page.getByRole("button", { name: /^Pause/ }).click();

  const row = page.locator("#enemy-hq");
  const value = page.locator("#enemy-hq-value");
  const fill = page.locator("#enemy-hq-fill");
  const shoot = (name: string) =>
    page
      .locator(".sidebar")
      .screenshot({ path: test.info().outputPath(`${name}.png`) });
  const change = (what: Change) =>
    page.evaluate(async (what) => {
      const viewPath = "/src/game/session.ts";
      const { view }: { view: GameView } = await import(
        /* @vite-ignore */ viewPath
      );
      const state = view.state;
      const hq = state.entities.find(
        (e) => e.owner === 1 && e.kind === "headquarters",
      )!;
      if (what === "explore")
        state.explored[0] = state.map.terrain.map(() => 1);
      if (what === "damage") hq.health = 1820;
      if (what === "destroy") {
        state.entities = state.entities.filter((e) => e !== hq);
        state.outcome = "blue";
      }
    }, what);

  // Unknown: no number and no bar, even after hidden damage.
  await change("damage");
  await expect(value).toHaveText("Not yet located");
  await expect(row).toHaveAttribute("data-status", "unknown");
  await expect(page.locator(".enemy-hq-track")).toHaveCSS(
    "visibility",
    "hidden",
  );
  // Select combat units: the row stays visible without scrolling the panel.
  await page.keyboard.press("g");
  const box = (await row.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  expect(box.height).toBeLessThanOrEqual(24);
  expect(await page.locator(".sidebar").evaluate((e) => e.scrollTop)).toBe(0);
  await shoot("unknown");

  // Located: the live value already taken, same as the battlefield label.
  await change("explore");
  await expect(value).toHaveText("1,820 / 2,400");
  await expect(row).toHaveAttribute("data-status", "located");
  await expect(page.locator(".enemy-hq-track")).toHaveCSS(
    "visibility",
    "visible",
  );
  await expect
    .poll(() => fill.evaluate((e) => e.style.width))
    .toBe(`${Math.round((1820 / 2400) * 1000) / 10}%`);
  expect((await row.boundingBox())!.height).toBe(box.height);
  await shoot("located-damaged");

  // Result: the final value, zero for a destroyed HQ.
  await change("destroy");
  await expect(value).toHaveText("0 / 2,400");
  await expect(row).toHaveAttribute("data-status", "destroyed");
  await expect.poll(() => fill.evaluate((e) => e.style.width)).toBe("0%");
});
