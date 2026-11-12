/** Directions baked into each unit sheet, evenly spaced around a full turn. */
export const DIRECTIONS = 16;

/**
 * Frame whose baked direction is closest to a simulation facing angle. Frame 0
 * faces right and frames turn clockwise on screen, like `facing` itself. Any
 * angle is accepted, including negative ones and more than a full turn.
 */
export function directionFrame(facing: number): number {
  const step = (Math.PI * 2) / DIRECTIONS;
  return ((Math.round(facing / step) % DIRECTIONS) + DIRECTIONS) % DIRECTIONS;
}
