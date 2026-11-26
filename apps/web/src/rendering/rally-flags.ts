import { RALLY_CATEGORIES } from "@bac/content";
import type { Entity, Point, RallyCategory } from "@bac/shared";

/** One rally flag to draw: the default point or a category's own (#544). */
export interface RallyFlag {
  category: RallyCategory | "default";
  point: Point;
  /** Fill colour; the shape also differs, so colour is never the only cue. */
  color: number;
  shape: "pennant" | "banner" | "swallowtail";
}

const STYLE: Record<
  RallyFlag["category"],
  Pick<RallyFlag, "color" | "shape">
> = {
  default: { color: 0x8fc25a, shape: "pennant" },
  infantry: { color: 0x6fb6ff, shape: "swallowtail" },
  vehicles: { color: 0xf0a24a, shape: "banner" },
};

/** The flags of a headquarters: its default rally, then each set category. */
export function rallyFlags(hq: Entity): RallyFlag[] {
  const flags: RallyFlag[] = [
    { category: "default", point: hq.rally, ...STYLE.default },
  ];
  for (const category of RALLY_CATEGORIES) {
    const point = hq.rallyOverrides?.[category];
    if (point) flags.push({ category, point, ...STYLE[category] });
  }
  return flags;
}

/** The flag's cloth as polygon corners, relative to the top of its pole. */
export function flagCloth(
  shape: RallyFlag["shape"],
  size: number,
): [number, number][] {
  if (shape === "banner")
    return [
      [0, 0],
      [size, 0],
      [size, size * 0.66],
      [0, size * 0.66],
    ];
  if (shape === "swallowtail")
    return [
      [0, 0],
      [size, 0],
      [size * 0.6, size * 0.33],
      [size, size * 0.66],
      [0, size * 0.66],
    ];
  return [
    [0, 0],
    [size, size * 0.33],
    [0, size * 0.66],
  ];
}
