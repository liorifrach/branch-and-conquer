import { expect, test } from "@playwright/test";

/** Buttons that must expose their key, by id, with the key they show. */
const EXPECTED: Record<string, string> = {
  pause: "Space",
  home: "H",
  "select-army": "G",
  "attack-move": "E",
  stop: "X",
  "produce-soldier": "R",
  "produce-tank": "T",
  "produce-harvester": "C",
  "clear-obstacle": "C",
  "build-turret": "F",
  "build-sniper-tower": "Q",
  "build-port": "Z",
  ...Object.fromEntries(
    [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [`control-group-${n}`, String(n)]),
  ),
};

test("every button that shows a key hint exposes the same key with aria-keyshortcuts (#476)", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("#pause").waitFor({ state: "attached" });
  const buttons = await page.evaluate(() =>
    [...document.querySelectorAll("button")]
      .filter((button) => button.querySelector("kbd"))
      .map((button) => ({
        id: button.id,
        hint: button.querySelector("kbd")!.textContent!.trim(),
        shortcut: button.getAttribute("aria-keyshortcuts"),
      })),
  );
  // The attribute matches the visible hint (ARIA writes the spacebar "Space").
  for (const { id, hint, shortcut } of buttons)
    expect(shortcut?.toLowerCase(), id).toBe(hint.toLowerCase());
  // Guard against the check passing because the hints went missing.
  const byId = Object.fromEntries(buttons.map((b) => [b.id, b.shortcut]));
  for (const [id, key] of Object.entries(EXPECTED))
    expect(byId[id], id).toBe(key);
});

test("pausing keeps the Pause button's key (the label changes, the shortcut does not)", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start skirmish" }).click();
  await page.getByRole("button", { name: /^Pause/ }).click();
  await expect(page.locator("#pause")).toHaveAttribute(
    "aria-keyshortcuts",
    "Space",
  );
  await expect(page.locator("#pause")).toContainText("Resume");
});
