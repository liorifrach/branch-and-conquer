import type {
  Entity,
  GameCommand,
  GameState,
  PlayerId,
  UnitKind,
} from "@bac/shared";
import { DEFINITIONS, UPGRADES } from "@bac/content";
import { researchCheck } from "@bac/simulation";
import type { DifficultyProfile } from "./profiles";

export interface ProductionPlan {
  commands: GameCommand[];
  /** Credits still free for optional spending (e.g. Turrets) without stalling HQ savings. */
  creditsLeft: number;
}

/**
 * Chooses the next unit to produce at HQ using only legal costs and visible state.
 * Normal keeps the exact `harvester -> tank -> soldier` rule.
 * Hard builds a 3-Harvester combined-arms army (Tanks, Medics, and upgraded Sentinels).
 */
export function chooseNextUnit(
  hq: Entity,
  harvesters: readonly Entity[],
  fighters: readonly Entity[],
  profile: DifficultyProfile,
): UnitKind {
  const queued = (kind: UnitKind) =>
    hq.queue.filter((p) => p.kind === kind).length;
  const totalOf = (kind: UnitKind) =>
    fighters.filter((e) => e.kind === kind).length + queued(kind);

  if (harvesters.length + queued("harvester") < profile.targetHarvesters) {
    return "harvester";
  }

  if (profile.fightersPerMedic > 0 && fighters.length >= 4) {
    const medics = totalOf("medic");
    const desiredMedics = Math.min(
      profile.maxMedics,
      Math.floor(fighters.length / profile.fightersPerMedic),
    );
    if (medics < desiredMedics) return "medic";
  }

  const tanks = totalOf("tank");
  if (tanks < Math.floor(fighters.length / profile.fightersPerTank)) {
    return "tank";
  }

  return "soldier";
}

/**
 * Plans legal HQ unit production and (on Hard) Sentinel Weapons research.
 * Keeps HQ producing nonstop and funds research from surplus credits.
 */
export function planHeadquartersProduction(
  state: Readonly<GameState>,
  playerId: PlayerId,
  hq: Entity,
  harvesters: readonly Entity[],
  fighters: readonly Entity[],
  creditsLeft: number,
  profile: DifficultyProfile,
): ProductionPlan {
  const commands: GameCommand[] = [];
  const base = { playerId, tick: state.tick };
  let remaining = creditsLeft;

  const kind = chooseNextUnit(hq, harvesters, fighters, profile);
  const needCost = DEFINITIONS[kind].cost;
  let queuedUnit = false;
  if (hq.queue.length < profile.maxQueue && remaining >= needCost) {
    commands.push({
      ...base,
      type: "produce",
      headquartersId: hq.id,
      kind,
    });
    remaining -= needCost;
    queuedUnit = true;
  }

  // On Hard, research Sentinel Weapons (+3 Sentinel damage) as soon as HQ is
  // busy and the 3-Harvester economy is running, so the 600-tick upgrade
  // finishes in time for the main push.
  const hqBusy = hq.queue.length > 0 || queuedUnit;
  if (
    profile.useResearch &&
    hqBusy &&
    harvesters.length >= profile.targetHarvesters &&
    fighters.length >= 6 &&
    remaining >= UPGRADES["sentinel-weapons"].cost &&
    researchCheck(state, playerId, hq.id, "sentinel-weapons").ok
  ) {
    commands.push({
      ...base,
      type: "research",
      headquartersId: hq.id,
      upgrade: "sentinel-weapons",
    });
    remaining -= UPGRADES["sentinel-weapons"].cost;
  }

  // If HQ wants an expensive unit (e.g. a Tank or Harvester) and is saving up
  // for it, protect those savings so optional Turrets do not stall unit output.
  const savingForUnit =
    !queuedUnit && hq.queue.length < profile.maxQueue && remaining < needCost;
  const spendableSurplus = savingForUnit ? 0 : remaining;

  return { commands, creditsLeft: spendableSurplus };
}
