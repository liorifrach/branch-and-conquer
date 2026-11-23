/**
 * Mouse-wheel and trackpad zoom (#500).
 *
 * The zoom follows how far the player scrolls, so the many small events of a
 * trackpad swipe add up to a gentle zoom instead of a fixed jump each, and it
 * zooms around the center of the view so what the player is looking at stays
 * in the middle. A sideways scroll does not zoom.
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
  // A mostly sideways scroll is not a zoom request.
  if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return 1;
  const unit =
    event.deltaMode === DOM_DELTA_LINE
      ? LINE_PIXELS
      : event.deltaMode === DOM_DELTA_PAGE
        ? PAGE_PIXELS
        : 1;
  const factor = Math.exp(-event.deltaY * unit * ZOOM_PER_PIXEL);
  return Math.min(MAX_WHEEL_STEP, Math.max(1 / MAX_WHEEL_STEP, factor));
}

/** Zooms `camera` for one wheel event, around the center of the view. */
export function applyWheelZoom(
  camera: { zoomBy(factor: number): void },
  event: WheelDelta,
): void {
  const factor = wheelZoomFactor(event);
  if (factor !== 1) camera.zoomBy(factor);
}
