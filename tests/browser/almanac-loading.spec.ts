import { expect, test, type Page } from "@playwright/test";

const dialog = (page: Page) => page.getByRole("dialog", { name: "Almanac" });
const almanacButton = (page: Page) =>
  page
    .getByRole("navigation", { name: "Main menu" })
    .getByRole("button", { name: "Almanac" });
const shownPortraits = (page: Page) =>
  dialog(page).locator(".almanac-portrait canvas:not([hidden])");
const placeholders = (page: Page) =>
  dialog(page).locator(".almanac-portrait span:not([hidden])");

test("an Almanac opened while the artwork loads fills its portraits when ready", async ({
  page,
}) => {
  // This scenario contains a whole game load, which other scenarios do
  // before their own timer starts: 9.4–16.3 s here in a 2-CPU Node 24
  // container built from the maintainer Dockerfile, about twice that on the
  // maintainer's machine. It gets a bounded 60 s budget, and the wait for
  // the released load below gets 30 s instead of the default 5 s.
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // Hold back the Sentinel sheet so the scene cannot become ready yet.
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  // Only the image download: in development the PNG is also imported as a
  // script module, which the page needs to start at all.
  await page.route(/soldier-0[^/]*\.png/, async (route) => {
    if (route.request().resourceType() !== "script") await released;
    await route.continue();
  });
  // The held image would delay the "load" event, so wait for the menu only.
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(almanacButton(page)).toBeVisible();
  const start = page.getByRole("button", { name: "Start skirmish" });
  await expect(start).toBeDisabled();
  // A closed dialog is not in the accessibility tree; count by markup.
  const cards = await page.locator("#almanac-dialog .almanac-card").count();
  expect(cards).toBeGreaterThan(0);

  // Opened during loading: symbols and a loading note, no portraits yet.
  await almanacButton(page).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole("status")).toHaveText(
    "Loading unit artwork…",
  );
  await expect(shownPortraits(page)).toHaveCount(0);
  await expect(placeholders(page)).toHaveCount(cards);

  // Closing before loading finishes returns focus and leaves nothing paused.
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await expect(almanacButton(page)).toBeFocused();
  expect(
    await page.evaluate(async () => {
      const sessionModule = "/src/game/session.ts";
      const { view } = (await import(/* @vite-ignore */ sessionModule)) as {
        view: { paused: boolean };
      };
      return view.paused;
    }),
  ).toBe(false);

  // Reopened and left open while loading completes: portraits fill in place.
  await almanacButton(page).click();
  await expect(dialog(page)).toBeVisible();
  await expect(shownPortraits(page)).toHaveCount(0);
  release();
  await expect(start).toBeEnabled({ timeout: 30_000 });
  await expect(shownPortraits(page)).toHaveCount(cards);
  await expect(placeholders(page)).toHaveCount(0);
  await expect(dialog(page).getByRole("status")).toBeHidden();
  await expect(dialog(page)).toBeVisible();

  await page.getByRole("button", { name: "Close almanac" }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(almanacButton(page)).toBeFocused();
  expect(await page.evaluate(() => window.__BAC__!.snapshot().state.tick)).toBe(
    0,
  );
  expect(errors).toEqual([]);
});
