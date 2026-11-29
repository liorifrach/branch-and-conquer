import { expect, test, type Page } from "@playwright/test";
import { openGame } from "./keyboard-match";

/** New version notice (#816): a newer live build is announced, never forced. */

const NEWER = "f".repeat(40);

/** Serves `revision` as the live build and asks the page to check now. */
async function liveBuild(page: Page, revision: string) {
  await page.route("**/build-info.json", (route) =>
    route.fulfill({ json: { version: "0.1.0", revision } }),
  );
  await page.evaluate(() => window.__BAC__!.checkVersion());
}

const notice = (page: Page) => page.locator("#version-notice");

test("a newer build is offered on the menu and only mentioned during a match", async ({
  page,
}) => {
  const errors = await openGame(page);
  const start = page.getByRole("button", { name: "Start skirmish" });
  await start.focus();

  await liveBuild(page, NEWER);
  await expect(notice(page)).toBeVisible();
  await expect(notice(page)).toContainText(
    "A new version of the game is available.",
  );
  await expect(
    notice(page).getByRole("button", { name: "Reload" }),
  ).toBeVisible();
  // Announcing never moves focus.
  await expect(start).toBeFocused();
  // It fits beside the status message without overflowing the bar.
  expect(
    await page
      .locator(".statusbar")
      .evaluate((bar) => bar.scrollWidth <= bar.clientWidth),
  ).toBe(true);

  // During a match: no Reload button, and the match keeps running.
  await start.click();
  await page.waitForFunction(() => window.__BAC__!.snapshot().state.tick > 2);
  await expect(notice(page)).toContainText("Reload from the main menu");
  await expect(
    notice(page).getByRole("button", { name: "Reload" }),
  ).toBeHidden();
  const tick = await page.evaluate(() => window.__BAC__!.snapshot().state.tick);
  await page.waitForFunction(
    (from) => window.__BAC__!.snapshot().state.tick > from + 5,
    tick,
  );
  await expect(page.locator("#paused-banner")).toBeHidden();

  // Dismiss hides it; the same revision is not announced again.
  await notice(page)
    .getByRole("button", { name: /Dismiss/ })
    .click();
  await expect(notice(page)).toBeHidden();
  await page.evaluate(() => window.__BAC__!.checkVersion());
  await expect(notice(page)).toBeHidden();
  expect(errors).toEqual([]);
});

test("Reload on the menu loads the page again; the same or an invalid build says nothing", async ({
  page,
}) => {
  const errors = await openGame(page);

  // The running revision, read from the page itself, is not news.
  const current = await page.evaluate(async () => {
    const path = "/src/build-info.ts";
    const { BUILD_INFO } = await import(/* @vite-ignore */ path);
    return BUILD_INFO.revision as string;
  });
  await liveBuild(page, current);
  await expect(notice(page)).toBeHidden();

  await page.unroute("**/build-info.json");
  await page.route("**/build-info.json", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html>" }),
  );
  await page.evaluate(() => window.__BAC__!.checkVersion());
  await expect(notice(page)).toBeHidden();

  await page.unroute("**/build-info.json");
  await liveBuild(page, NEWER);
  await expect(notice(page)).toBeVisible();
  await Promise.all([
    page.waitForEvent("load"),
    notice(page).getByRole("button", { name: "Reload" }).click(),
  ]);
  await page.waitForFunction(() => !!window.__BAC__?.screenPoint(1));
  await expect(notice(page)).toBeHidden();
  expect(errors).toEqual([]);
});
