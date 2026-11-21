import {
  BATTLEFIELDS,
  FOOTPRINT,
  TERRITORY,
  tileCenter,
  type TerritoryRules,
} from "@bac/content";
import type {
  BattlefieldId,
  EntityKind,
  GameState,
  PlayerId,
} from "@bac/shared";
import {
  connectedTerritory,
  createGame,
  depositOpenTo,
  headquarters,
  spawnEntity,
  step,
  submitCommand,
  tileOf,
  walkable,
} from "@bac/simulation";
import { ownCorridor } from "./territory-helpers";

/**
 * Paired economic validation of the harvesting restriction (#365), as the
 * maintainer asked: the same seed, staged forces and reinforcement ticks,
 * run once with the restriction and once without it.
 *
 * - `contested-deposit`: a red squad takes a neutral deposit blue harvests;
 *   a blue relief arrives at tick 1800 to take it back.
 * - `cut-off`: blue owns a corridor from its headquarters to that deposit;
 *   the red squad sits on the corridor's middle, so the deposit stays blue
 *   but is cut off until the relief reconnects it.
 *
 * Harvest orders are given only at tick 0, while the deposit is neutral:
 * command validation always uses the shipped rules, so a later order to an
 * enemy deposit would be refused in both conditions alike.
 */

export interface EconomyRow {
  scenario: "contested-deposit" | "cut-off";
  map: BattlefieldId;
  restriction: boolean;
  /** Crystals delivered by each side over the run. */
  income: [number, number];
  /** Blue's income while the deposit was closed to it. */
  incomeWhileLost: number;
  /** First tick the contested deposit was closed to blue, or null. */
  lostTick: number | null;
  /** First tick it was open to blue again after lostTick, or null. */
  regainedTick: number | null;
  /** First tick after regainedTick a blue Harvester took crystals there, or null. */
  harvestAgainTick: number | null;
  /** Ticks during which blue had no route back (sampled every 20 ticks). */
  routeBlockedTicks: number;
  /** Whether blue had a route back at the end. */
  routeBackAtEnd: boolean;
  /** cut-off only: first tick the deposit was disconnected from blue's HQ, and reconnected. */
  disconnectedTick: number | null;
  reconnectedTick: number | null;
}

/** The contested deposit: neutral at the start and nearer the blue HQ. */
const CONTESTED: Record<BattlefieldId, number> = {
  "verdant-divide": 3,
  "copper-spring": 4,
};
/** Each side's home deposit. */
const HOME: Record<PlayerId, number> = { 0: 1, 1: 2 };
const RELIEF_TICK = 1800;
const SAMPLE_TICKS = 20;

/**
 * Whether blue can walk from its headquarters to `target` without crossing
 * ground red owns: a 4-neighbour search over walkable tiles. Territory never
 * blocks movement; this asks whether a route back exists that does not pass
 * through enemy territory.
 */
export function routeBack(
  state: Readonly<GameState>,
  target: { x: number; y: number },
): boolean {
  const hq = headquarters(state, 0);
  if (!hq) return false;
  const { width, height } = state.map;
  const owner = state.territory?.owner;
  const start = tileOf(hq);
  const goal = target.y * width + target.x;
  const seen = new Uint8Array(width * height);
  const startIndex = start.tileY * width + start.tileX;
  seen[startIndex] = 1;
  const queue = [startIndex];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head]!;
    if (i === goal) return true;
    const x = i % width,
      y = Math.floor(i / width);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx,
        ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const j = ny * width + nx;
      if (seen[j] || owner?.[j] === 1) continue;
      // The headquarters' own footprint is where units leave from.
      const home =
        Math.abs(nx - start.tileX) <= FOOTPRINT.headquarters &&
        Math.abs(ny - start.tileY) <= FOOTPRINT.headquarters;
      if (j !== goal && !home && !walkable(state as GameState, nx, ny))
        continue;
      seen[j] = 1;
      queue.push(j);
    }
  }
  return false;
}

/** Spawns units in a small block around a tile; returns their ids. */
function spawnAt(
  state: GameState,
  owner: PlayerId,
  kinds: EntityKind[],
  tile: { x: number; y: number },
): number[] {
  return kinds.map(
    (kind, i) =>
      spawnEntity(
        state,
        kind,
        owner,
        tileCenter(tile.x + (i % 3) - 1, tile.y + Math.floor(i / 3) - 1),
      ).id,
  );
}

const repeat = (kind: EntityKind, n: number): EntityKind[] =>
  Array<EntityKind>(n).fill(kind);

function order(
  state: GameState,
  owner: PlayerId,
  type: "attack-move" | "harvest",
  ids: number[],
  target: { x: number; y: number } | number,
): void {
  if (type === "harvest")
    submitCommand(state, {
      type,
      playerId: owner,
      tick: state.tick,
      entityIds: ids,
      depositId: target as number,
    });
  else {
    const tile = target as { x: number; y: number };
    submitCommand(state, {
      type,
      playerId: owner,
      tick: state.tick,
      entityIds: ids,
      destination: tileCenter(tile.x, tile.y),
    });
  }
}

function run(
  scenario: EconomyRow["scenario"],
  map: BattlefieldId,
  restriction: boolean,
  maxTicks: number,
): EconomyRow {
  const rules: TerritoryRules = {
    ...TERRITORY,
    restrictEnemyDeposits: restriction,
  };
  const state = createGame(2026, map);
  state.entities = state.entities.filter((e) => e.kind === "headquarters");
  const deposit = state.map.deposits.find((d) => d.id === CONTESTED[map])!;
  const tile = {
    x: Math.floor(deposit.x / 1000),
    y: Math.floor(deposit.y / 1000),
  };
  const rally = (p: PlayerId) => {
    const [x, y] = BATTLEFIELDS[map].rally[p];
    return { x, y };
  };
  const index = tile.y * state.map.width + tile.x;

  // Blue: two Harvesters on the contested deposit and two guards there.
  order(
    state,
    0,
    "harvest",
    spawnAt(state, 0, repeat("harvester", 2), rally(0)),
    deposit.id,
  );
  spawnAt(state, 0, repeat("soldier", 2), tile);
  // Red: two Harvesters at home and a squad for the deposit or the corridor.
  order(
    state,
    1,
    "harvest",
    spawnAt(state, 1, repeat("harvester", 2), rally(1)),
    HOME[1],
  );
  let squadTarget = tile;
  if (scenario === "cut-off") {
    const path = ownCorridor(state, 0, tile.x, tile.y);
    squadTarget = path[Math.floor(path.length / 2)]!;
  }
  order(
    state,
    1,
    "attack-move",
    spawnAt(state, 1, [...repeat("soldier", 6), "tank"], rally(1)),
    squadTarget,
  );

  let lostTick: number | null = null,
    regainedTick: number | null = null,
    harvestAgainTick: number | null = null,
    disconnectedTick: number | null = null,
    reconnectedTick: number | null = null,
    incomeWhileLost = 0,
    routeBlockedTicks = 0;
  const closed = () => !depositOpenTo(state, 0, deposit, rules);
  while (state.tick < maxTicks && state.outcome === "playing") {
    if (state.tick === RELIEF_TICK)
      order(
        state,
        0,
        "attack-move",
        spawnAt(
          state,
          0,
          [...repeat("soldier", 8), ...repeat("tank", 2)],
          rally(0),
        ),
        squadTarget,
      );
    const gatheredBefore = state.players[0].gathered;
    step(state, undefined, rules);
    const tick = state.tick;
    if (lostTick !== null && regainedTick === null)
      incomeWhileLost += state.players[0].gathered - gatheredBefore;
    if (lostTick === null && closed()) lostTick = tick;
    else if (lostTick !== null && regainedTick === null && !closed())
      regainedTick = tick;
    if (
      regainedTick !== null &&
      harvestAgainTick === null &&
      state.events.some(
        (e) =>
          e.type === "crystal-pickup" &&
          e.owner === 0 &&
          e.tick === tick - 1 &&
          e.to.x === deposit.x &&
          e.to.y === deposit.y,
      )
    )
      harvestAgainTick = tick;
    if (scenario === "cut-off") {
      const connected = connectedTerritory(state, 0)[index] === 1;
      if (disconnectedTick === null && !connected) disconnectedTick = tick;
      else if (
        disconnectedTick !== null &&
        reconnectedTick === null &&
        connected
      )
        reconnectedTick = tick;
    }
    if (tick % SAMPLE_TICKS === 0 && !routeBack(state, tile))
      routeBlockedTicks += SAMPLE_TICKS;
  }
  return {
    scenario,
    map,
    restriction,
    income: [state.players[0].gathered, state.players[1].gathered],
    incomeWhileLost,
    lostTick,
    regainedTick,
    harvestAgainTick,
    routeBlockedTicks,
    routeBackAtEnd: routeBack(state, tile),
    disconnectedTick,
    reconnectedTick,
  };
}

export function runEconomyExperiment(
  options: { maxTicks?: number } = {},
): EconomyRow[] {
  const maxTicks = options.maxTicks ?? 6000;
  const rows: EconomyRow[] = [];
  for (const scenario of ["contested-deposit", "cut-off"] as const)
    for (const map of Object.keys(BATTLEFIELDS) as BattlefieldId[])
      for (const restriction of [true, false])
        rows.push(run(scenario, map, restriction, maxTicks));
  return rows;
}

export function economyTable(rows: EconomyRow[]): string {
  const header =
    "| Scenario | Map | Restriction | Income blue/red | Blue income while lost | Lost | Regained | Harvests again | No route back (ticks) | Route back at end | Disconnected | Reconnected |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |";
  const t = (v: number | null) => (v === null ? "—" : String(v));
  return [
    header,
    ...rows.map(
      (r) =>
        `| ${r.scenario} | ${r.map} | ${r.restriction ? "on" : "off"} | ${r.income.join(" / ")} | ${r.incomeWhileLost} | ${t(r.lostTick)} | ${t(r.regainedTick)} | ${t(r.harvestAgainTick)} | ${r.routeBlockedTicks} | ${r.routeBackAtEnd ? "yes" : "no"} | ${t(r.disconnectedTick)} | ${t(r.reconnectedTick)} |`,
    ),
  ].join("\n");
}
