import { errors, type Locator } from "@playwright/test";

/**
 * Autoplay controls can become unavailable between observation and a real
 * pointer click. Bound that optional action, but preserve unexpected failures.
 */
export async function clickMatchControl(
  control: Pick<Locator, "isEnabled" | "click">,
  result: Pick<Locator, "isVisible">,
): Promise<boolean> {
  if ((await result.isVisible()) || !(await control.isEnabled())) return false;
  try {
    await control.click({ timeout: 2000 });
    return true;
  } catch (error) {
    if (!(error instanceof errors.TimeoutError)) throw error;
    if ((await result.isVisible()) || !(await control.isEnabled()))
      return false;
    throw error;
  }
}
