/**
 * Where the Attack Helicopter's main rotor is drawn over its baked sprite
 * (#328), as shares of the sprite's display size so they follow any zoom.
 *
 * Derived from the model and the bake (tools/sprite-baker): the model is
 * 2.64 units long and fitted to 1.25 units (scale 0.4735) in a frame that
 * shows 1.44 units, and the camera looks down at 55°. The rotor hub is 0.91
 * units above the model's base, so it appears 0.91 × 0.4735 × cos 55° / 1.44
 * of the frame above the sprite's origin; the blades reach 1.15 model units.
 * The mast stands at the centre of the model's ground plan, so the hub is
 * straight above the origin at every heading.
 */
export const HELICOPTER_ROTOR = {
  hubLift: 0.172,
  radius: 0.378,
  /** A horizontal circle seen from a 55° camera: its height is sin 55° of its width. */
  squash: Math.sin((55 * Math.PI) / 180),
} as const;
