import {
  TICKS_PER_SECOND,
  type BattlefieldId,
  type UnitKind,
} from "@bac/shared";
import { DEFINITIONS } from "./units";
import { BATTLEFIELDS, DEFAULT_BATTLEFIELD } from "./maps";

/**
 * Survival mode (issue #230, stage 1): three fixed waves. Everything here is
 * content: the simulation credits each wave's budget on its tick, and the
 * survival opponent spends it through ordinary produce commands.
 */
export interface SurvivalWave {
  /** Units of the wave, produced in this order at the red headquarters. */
  units: readonly UnitKind[];
  /** Simulation tick on which the wave's budget is credited to red. */
  tick: number;
}

const repeat = (kind: UnitKind, count: number): UnitKind[] =>
  Array<UnitKind>(count).fill(kind);

/**
 * 60 s to build up, then a wave every 60 s. The waves are large: red builds
 * them one unit at a time through its normal queue, so later waves keep
 * arriving as a stream after their budget is credited (the schedule stays
 * fixed), and at most the population limit of red units exist at once.
 */
export const SURVIVAL_WAVES: readonly SurvivalWave[] = Object.freeze([
  { tick: 60 * TICKS_PER_SECOND, units: repeat("soldier", 10) },
  {
    tick: 120 * TICKS_PER_SECOND,
    units: [
      ...repeat("soldier", 20),
      ...repeat("tank", 5),
      ...repeat("aircraft", 2),
    ],
  },
  {
    tick: 180 * TICKS_PER_SECOND,
    units: [
      ...repeat("soldier", 30),
      ...repeat("tank", 15),
      ...repeat("aircraft", 10),
    ],
  },
]);

/** The budget credited for a wave: exactly the price of its units. */
export function survivalWaveCost(wave: SurvivalWave): number {
  return wave.units.reduce((sum, kind) => sum + DEFINITIONS[kind].cost, 0);
}

/** Every wave unit in production order, wave after wave. */
export const SURVIVAL_UNITS: readonly UnitKind[] = Object.freeze(
  SURVIVAL_WAVES.flatMap((wave) => wave.units),
);

/** Units in waves 1..`waves`, for counting progress. */
export function survivalUnitsThrough(waves: number): number {
  return SURVIVAL_WAVES.slice(0, waves).reduce(
    (sum, wave) => sum + wave.units.length,
    0,
  );
}

/**
 * Where survival waves attack: the blue headquarters' starting tile on the
 * battlefield, as placed by `createGame`. It is part of the map layout, not
 * live intelligence about the player.
 */
export function survivalTargetTile(battlefield: BattlefieldId | undefined): {
  tileX: number;
  tileY: number;
} {
  const [tileX, tileY] =
    BATTLEFIELDS[battlefield ?? DEFAULT_BATTLEFIELD].headquarters[0];
  return { tileX, tileY };
}
