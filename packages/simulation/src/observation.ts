import type { Entity, GameState, PlayerId, Point } from "@bac/shared";
import { tileOf } from "./buildings/occupancy";
import { DEFINITIONS } from "@bac/content";
import { battleDistance } from "./layers";
import { isExplored, isVisible } from "./systems/vision";
import { footprintVisible, pointVisible } from "./systems/sight-memory";
import { inBuildArea } from "./buildings/placement";
import { isCamouflaged } from "./systems/camouflage";

export { pointVisible };

/** The `entityId` of an observed event whose source is out of sight. */
export const HIDDEN_SOURCE = 0;

/** Whether `player` has explored the tile containing a world point. */
export function pointExplored(
  state: Readonly<GameState>,
  player: PlayerId,
  point: Point,
): boolean {
  const { tileX, tileY } = tileOf(point);
  return isExplored(state, player, tileX, tileY);
}

/** Every tile marked, kept per map so finished-match frames allocate nothing. */
const allExplored = new WeakMap<GameState["map"], number[]>();

/** The whole battlefield, unhidden, for a match that has ended. */
function revealed(state: Readonly<GameState>): GameState {
  let tiles = allExplored.get(state.map);
  if (!tiles) {
    tiles = state.map.terrain.map(() => 1);
    allExplored.set(state.map, tiles);
  }
  return {
    ...state,
    explored: [tiles, tiles],
    visible: [tiles, tiles],
    rememberedBuildings: [[], []],
  };
}

/**
 * Whether `player` can see `entity` now: always for their own, otherwise
 * when it stands on a tile in the player's current sight (a building on any
 * tile of its footprint). With live sight (#358) ground explored earlier
 * does not count; without it, every explored tile is in sight (`sightOf`).
 * Tunnels have their own rules: a unit underground is seen only by the
 * player's own units underground within their vision, and both entrances of
 * a tunnel the player has discovered stay known.
 */
export function canObserve(
  state: Readonly<GameState>,
  player: PlayerId,
  entity: Entity,
): boolean {
  if (entity.owner === player) return true;
  // A camouflaged enemy is hidden even on explored ground, and with live
  // sight even in sight (#321, #358).
  if (isCamouflaged(state, entity)) return false;
  if (entity.tunnel)
    return state.entities.some(
      (own) =>
        own.owner === player &&
        own.health > 0 &&
        !!own.tunnel &&
        battleDistance(own, entity) <= DEFINITIONS[own.kind].vision,
    );
  if (entity.kind === "tunnel-entrance") {
    const connection = state.tunnels.find((t) =>
      t.entrances.includes(entity.id),
    );
    if (connection && knownTunnel(state, player, connection)) return true;
  }
  return footprintVisible(state, player, entity);
}

/** Discovering either entrance reveals the shared connection and its paired exit. */
function knownTunnel(
  state: Readonly<GameState>,
  player: PlayerId,
  t: GameState["tunnels"][number],
): boolean {
  return (
    t.owner === player ||
    pointExplored(state, player, t.route[0]!) ||
    pointExplored(state, player, t.route.at(-1)!)
  );
}

/**
 * Everything `player` is allowed to know, as a game state: the opponent and
 * the screen both read this, so neither sees more than the other could.
 *
 * - Enemy entities appear only within the player's current sight (#358).
 *   Enemy buildings seen before and not since are in
 *   `rememberedBuildings`, without health or anything else current.
 *   Without live sight, sight is every explored tile (`sightOf`).
 * - With live sight, every crystal field is shown, the map being public,
 *   but outside current sight with the amount the player last saw
 *   (`rememberedDeposits`). A salvage pile (#136) is not part of the map: it
 *   appears where a Harvester was destroyed, so outside current sight it is
 *   shown only once the player has seen it. Without live sight, only
 *   deposits on explored ground are shown.
 * - Mines are hidden from the other player, even on explored tiles, except
 *   inside that player's own build area. No new mine may be laid there, so
 *   this only shows mines from older snapshots, which building placement
 *   would otherwise detect.
 * - Another player's Base Blast is kept only while its headquarters is seen.
 * - Only the player's own pending commands, credits, research, exploration,
 *   sight and memory are kept.
 * - The supply crate is a public objective: its tile, landing tick and so its
 *   phase and countdown are always kept. Who holds it, and for how long, is
 *   kept only while the player sees the crate's tile; otherwise a copy
 *   reports `holder: null, progress: 0`.
 * - Another player's battle events appear when they start or end on a tile
 *   in sight. An end out of sight is moved onto the visible end, and a
 *   hidden origin also loses its shooter id (0, never an entity id), so a
 *   shot from out of sight is seen and heard landing without revealing
 *   where it came from or what fired it. Either way the shot loses its hit
 *   details (shooter and target kind and id), drawing as a plain shot.
 *
 * Once the match has ended, nothing is hidden any more: both players see the
 * whole battlefield, every entity, mine and event, as the result screen's
 * battlefield inspection shows it.
 *
 * The result shares unchanged objects with `state`; treat it as read-only.
 */
export function observe(
  state: Readonly<GameState>,
  player: PlayerId,
): GameState {
  if (state.outcome !== "playing") return revealed(state);
  const hidden = {
    credits: 0,
    gathered: 0,
    lost: 0,
    produced: 0,
    nextBuildTick: 0,
    camouflage: 0,
    upgrades: {},
    // The other player's drone stock is as private as their credits.
    drones: 0,
    nextDroneTick: 0,
  };
  const players: GameState["players"] =
    player === 0 ? [state.players[0], hidden] : [hidden, state.players[1]];
  /** The player's own value in its slot, `none` in the other's. */
  const own = <T>(value: T, none: T): [T, T] =>
    player === 0 ? [value, none] : [none, value];
  const seen = (point: Point) => pointVisible(state, player, point);
  // The other side's events that involve one of its camouflaged units, by
  // id (a Medic healing one, say), would give it away, so they are left out
  // for as long as it stays hidden, wherever it has moved since (#321). A
  // heal from an older snapshot has no healed id: it is matched by position.
  const camouflaged = state.entities.filter(
    (e) => e.owner !== player && isCamouflaged(state, e),
  );
  const hiddenIds = new Set(camouflaged.map((e) => e.id));
  const atCamouflaged = (point: Point) =>
    camouflaged.some((e) => e.x === point.x && e.y === point.y);
  const concealed = (e: GameState["events"][number]) =>
    hiddenIds.has(e.entityId) ||
    (e.healedId !== undefined
      ? hiddenIds.has(e.healedId)
      : e.type === "heal" && (atCamouflaged(e.from) || atCamouflaged(e.to)));
  const car = state.cableCar;
  const journey = car?.journey;
  const entities = state.entities
    .filter((e) => canObserve(state, player, e))
    .map((e) => {
      let visible = e;
      // Own units remember who shot them; keep that id only while the
      // attacker itself is observable, so it reveals nothing hidden.
      if (e.lastAttackerId !== null) {
        const attacker = state.entities.find((a) => a.id === e.lastAttackerId);
        if (!attacker || !canObserve(state, player, attacker))
          visible = { ...visible, lastAttackerId: null, lastAttackedTick: -1 };
      }
      // A formation's private plan can identify members still in the shroud.
      if (e.owner !== player && e.passageMove) {
        visible = { ...visible };
        delete visible.passageMove;
      }
      return visible;
    });
  const memory = state.rememberedDeposits[player];
  return {
    ...state,
    map: {
      ...state.map,
      deposits: state.liveSight
        ? state.map.deposits.flatMap((d) => {
            if (seen(d)) return [d];
            const last = memory.find((m) => m.id === d.id);
            // A field is remembered from the start; a pile never seen is
            // left out, or it would show where a Harvester was destroyed.
            return last ? [{ ...d, amount: last.amount }] : [];
          })
        : state.map.deposits.filter(seen),
    },
    ...(car && journey
      ? {
          cableCar: {
            ...car,
            journey: {
              ...journey,
              passengers: journey.passengers.filter(
                (unit) => unit.owner === player,
              ),
            },
          },
        }
      : {}),
    entities,
    tunnels: state.tunnels.filter((t) => knownTunnel(state, player, t)),
    mines: state.mines.filter(
      (m) => m.owner === player || inBuildArea(state, player, m.tileX, m.tileY),
    ),
    trenches: state.trenches.filter(
      (t) => t.owner === player || isExplored(state, player, t.tileX, t.tileY),
    ),
    commands: state.commands.filter((c) => c.playerId === player),
    events: state.events.flatMap((e) => {
      if (e.owner === player) return [e];
      if (concealed(e)) return [];
      // Which unit the other side healed is kept only while the player can
      // observe that unit, as for a remembered attacker, so no hidden unit's
      // id is given away.
      if (e.healedId !== undefined) {
        const healed = state.entities.find((u) => u.id === e.healedId);
        if (!healed || !canObserve(state, player, healed)) {
          e = { ...e };
          delete e.healedId;
        }
      }
      if (e.tunnelId !== undefined) {
        const source = state.entities.find((unit) => unit.id === e.entityId);
        return source?.tunnel?.id === e.tunnelId &&
          canObserve(state, player, source)
          ? [e]
          : [];
      }
      const from = seen(e.from),
        to = seen(e.to);
      if (from && to) return [e];
      // A shot's hit details name both ends, so they go with either one.
      const bare = { ...e };
      delete bare.hit;
      if (from) return [{ ...bare, to: e.from }];
      if (to) return [{ ...bare, from: e.to, entityId: HIDDEN_SOURCE }];
      return [];
    }),
    // A Base Blast is seen with its headquarters.
    baseBlasts: state.baseBlasts.filter(
      (b) =>
        b.owner === player || entities.some((e) => e.id === b.headquartersId),
    ),
    airstrikes: state.airstrikes.filter(
      (a) => a.owner === player || isVisible(state, player, a.tileX, a.tileY),
    ),
    wrecks: state.wrecks.filter((w) => w.owner === player || seen(w)),
    // Strike drones (#159): your own always; an enemy drone while it flies
    // over ground in sight or is aimed at a tile in sight (#358), so the
    // warning marker reaches a defender watching that ground, like an
    // airstrike's. Its launching headquarters stays anonymous unless that
    // headquarters is observed.
    drones: state.drones.flatMap((d) => {
      if (d.owner === player) return [d];
      if (!seen(d) && !isVisible(state, player, d.tileX, d.tileY)) return [];
      const base = state.entities.find((e) => e.id === d.headquartersId);
      return [
        base && canObserve(state, player, base)
          ? d
          : { ...d, headquartersId: HIDDEN_SOURCE },
      ];
    }),
    supplyDrop: observedSupplyDrop(state, player),
    players,
    explored: own(state.explored[player], []),
    visible: own(state.visible[player], []),
    // Only buildings not seen now: a building in sight is in `entities`.
    rememberedBuildings: own(
      state.rememberedBuildings[player].filter(
        (b) => !entities.some((e) => e.id === b.id),
      ),
      [],
    ),
    rememberedDeposits: own(state.rememberedDeposits[player], []),
    ...(state.rememberedTerritory
      ? {
          rememberedTerritory: own(state.rememberedTerritory[player], []),
        }
      : {}),
    ...observedTerritory(state, player),
    // Survival (#230): the wave schedule and credited budgets are public, but
    // which red units exist is hidden information. Only red, which owns the
    // wave units, sees their ids; the player sees enemies through `entities`.
    ...(state.survival && {
      survival: {
        credited: state.survival.credited,
        units: player === 1 ? state.survival.units : [],
      },
    }),
  };
}

/** The crate as `player` knows it; see `observe`. Never mutates `state`. */
function observedSupplyDrop(
  state: Readonly<GameState>,
  player: PlayerId,
): GameState["supplyDrop"] {
  const drop = state.supplyDrop;
  if (!drop || isVisible(state, player, drop.tileX, drop.tileY)) return drop;
  return { ...drop, holder: null, progress: 0 };
}

/**
 * Territory (#365) follows the same rule as entities: the real owner and
 * capture progress on ground the observer has explored, a neutral tile with
 * no progress elsewhere. Enemy units on explored ground are always visible,
 * so the border shows nothing they do not already show. With live sight
 * (#358) they are not, so out of current sight the border is the one the
 * player last saw (`rememberedTerritory`), with no progress.
 */
function observedTerritory(
  state: Readonly<GameState>,
  player: PlayerId,
): Pick<GameState, "territory"> {
  const territory = state.territory;
  if (!territory) return {};
  const explored = state.explored[player];
  const memory = state.rememberedTerritory?.[player];
  if (state.liveSight && memory) {
    // Live sight (#358): enemies on explored ground out of sight are hidden,
    // so the border there is the one last seen, with no capture under way.
    const visible = state.visible[player];
    return {
      territory: {
        owner: territory.owner.map((o, i) =>
          explored[i] !== 1 ? -1 : visible[i] === 1 ? o : (memory[i] ?? -1),
        ),
        progress: territory.progress.map((p, i) => (visible[i] === 1 ? p : 0)),
      },
    };
  }
  return {
    territory: {
      owner: territory.owner.map((o, i) => (explored[i] === 1 ? o : -1)),
      progress: territory.progress.map((p, i) => (explored[i] === 1 ? p : 0)),
    },
  };
}
