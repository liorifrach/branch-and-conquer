/**
 * Mouse-wheel and trackpad scrolling over the battlefield (#500).
 *
 * Scrolling up and down zooms, in proportion to how far the player scrolls,
 * so the many small events of a trackpad swipe add up to a gentle zoom
 * instead of a fixed jump each. It zooms around the center of the view so
 * what the player is looking at stays in the middle. Scrolling sideways moves
 * the view left or right, gently, and never zooms.
 */

/** How the browser measures a wheel delta (`WheelEvent.deltaMode`). */
const DOM_DELTA_LINE = 1,
  DOM_DELTA_PAGE = 2;
/** Pixels per line and per page, to read every delta mode alike. */
const LINE_PIXELS = 16,
  PAGE_PIXELS = 800;
/**
 * Zoom per scrolled pixel, as an exponent: one mouse-wheel notch (about 100
 * pixels) zooms by about 5%.
 */
const ZOOM_PER_PIXEL = 0.0005;
/** The largest zoom step one wheel event may make, in either direction. */
export const MAX_WHEEL_STEP = 1.1;
/** Screen pixels the view moves per scrolled pixel sideways: half speed. */
const PAN_PER_PIXEL = 0.5;
/** The farthest one sideways wheel event may move the view, in screen pixels. */
export const MAX_WHEEL_PAN = 40;

export interface WheelDelta {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
}

/**
 * The zoom factor for one wheel event: below 1 zooms out (scrolling down),
 * above 1 zooms in, and 1 leaves the zoom alone.
 */
export function wheelZoomFactor(event: WheelDelta): number {
  // A mostly sideways scroll moves the view instead (`wheelPanPixels`).
  if (sideways(event)) return 1;
  const factor = Math.exp(-event.deltaY * unit(event) * ZOOM_PER_PIXEL);
  return Math.min(MAX_WHEEL_STEP, Math.max(1 / MAX_WHEEL_STEP, factor));
}

/**
 * How far one wheel event moves the view sideways, in screen pixels:
 * positive moves it right, and 0 for an up-and-down scroll.
 */
export function wheelPanPixels(event: WheelDelta): number {
  if (!sideways(event)) return 0;
  const pixels = event.deltaX * unit(event) * PAN_PER_PIXEL;
  return Math.min(MAX_WHEEL_PAN, Math.max(-MAX_WHEEL_PAN, pixels));
}

/** Zooms or moves `camera` for one wheel event. */
export function applyWheel(
  camera: { zoomBy(factor: number): void; panBy(screenPixels: number): void },
  event: WheelDelta,
): void {
  const pan = wheelPanPixels(event);
  if (pan) {
    camera.panBy(pan);
    return;
  }
  const factor = wheelZoomFactor(event);
  if (factor !== 1) camera.zoomBy(factor);
}

/** Whether a scroll is mostly sideways. */
function sideways(event: WheelDelta): boolean {
  return Math.abs(event.deltaX) > Math.abs(event.deltaY);
}

/** Pixels per delta unit, so every delta mode reads alike. */
function unit(event: WheelDelta): number {
  return event.deltaMode === DOM_DELTA_LINE
    ? LINE_PIXELS
    : event.deltaMode === DOM_DELTA_PAGE
      ? PAGE_PIXELS
      : 1;
}
