import { TILE, type Difficulty } from "@bac/shared";

/** Radius around headquarters considered home defense / staging territory. */
export const DEFENSE_RADIUS = 6500;

/** Radius around an enemy Harvester used to count nearby guards/defenses. */
export const HARVESTER_GUARD_RADIUS = 7 * TILE;

/** Distance from home headquarters beyond which an idle fighter is considered a field raider. */
export const FIELD_RAIDER_DISTANCE = 10 * TILE;

/** The Normal opponent keeps at most one Tank per this many combat units. */
export const FIGHTERS_PER_TANK = 4;

/** Combat squad size for Hard-mode Harvester/economy raids. */
export const RAID_SQUAD_SIZE = 6;

/** Maximum defensive Turrets built near headquarters in Hard mode. */
export const MAX_AI_TURRETS = 2;

export interface DifficultyProfile {
  /** Simulation ticks between AI decision cycles. */
  decisionInterval: number;
  /** Target number of Harvesters to maintain. */
  targetHarvesters: number;
  /** Maximum items kept in the HQ production queue. */
  maxQueue: number;
  /** Maintain at most one Tank per this many combat units. */
  fightersPerTank: number;
  /** Maintain at most one Medic per this many combat units (0 disables Medics). */
  fightersPerMedic: number;
  /** Maximum concurrent Medics to field. */
  maxMedics: number;
  /** Whether to research legal headquarters upgrades (Sentinel Weapons). */
  useResearch: boolean;
  /** Whether to scramble home defenders when Red's Harvesters are attacked. */
  defendHarvesters: boolean;
  /** Maximum defensive Turrets built near headquarters (0 disables turrets). */
  maxTurrets: number;
  /** Minimum combat units before placing a Turret. */
  minFightersForTurret: number;
  /** Earliest tick for periodic main-army assaults. */
  firstAttackTick: number;
  /** Tick interval between periodic main-army assaults. */
  attackIntervalTicks: number;
  /** Minimum fighters required for a periodic main-army assault. */
  minAttackForce: number;
  /** Squad size for dedicated Harvester/base raids (0 disables raids). */
  raidSquadSize: number;
}

export const DIFFICULTY_PROFILES: Readonly<
  Record<Difficulty, DifficultyProfile>
> = {
  normal: {
    decisionInterval: 20,
    targetHarvesters: 2,
    maxQueue: 2,
    fightersPerTank: FIGHTERS_PER_TANK,
    fightersPerMedic: 0,
    maxMedics: 0,
    useResearch: false,
    defendHarvesters: false,
    maxTurrets: 0,
    minFightersForTurret: 0,
    firstAttackTick: 1800,
    attackIntervalTicks: 600,
    minAttackForce: 4,
    raidSquadSize: 0,
  },
  hard: {
    decisionInterval: 10,
    targetHarvesters: 3,
    maxQueue: 3,
    fightersPerTank: 3,
    fightersPerMedic: 5,
    maxMedics: 2,
    useResearch: true,
    defendHarvesters: true,
    maxTurrets: MAX_AI_TURRETS,
    minFightersForTurret: 9,
    firstAttackTick: 1800,
    attackIntervalTicks: 400,
    minAttackForce: 6,
    raidSquadSize: RAID_SQUAD_SIZE,
  },
};
