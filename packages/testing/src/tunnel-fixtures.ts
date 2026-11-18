import type { EntityKind, PlayerId } from "@bac/shared";
import { TUNNEL_BUILD_TICKS, tileCenter } from "@bac/content";
import { createGame, spawnEntity, step, submitCommand } from "@bac/simulation";
import { advance } from "./index";

export function tunnelGame(owner: PlayerId = 0, ready = true) {
  const s = createGame();
  s.entities = s.entities.filter((e) => e.kind === "headquarters");
  s.players[owner].credits = 2000;
  const start =
    owner === 0 ? { tileX: 9, tileY: 16 } : { tileX: 30, tileY: 11 };
  const end = owner === 0 ? { tileX: 15, tileY: 16 } : { tileX: 24, tileY: 11 };
  const build = {
    type: "build-tunnel" as const,
    playerId: owner,
    tick: s.tick,
    start,
    end,
  };
  const result = submitCommand(s, build);
  if (!result.ok) throw new Error(result.reason);
  step(s);
  const t = s.tunnels[0]!;
  if (ready) advance(s, TUNNEL_BUILD_TICKS - 1);
  return { s, t, start, end };
}

export function entrant(
  game: ReturnType<typeof tunnelGame>,
  owner: PlayerId,
  entry: 0 | 1,
  kind: EntityKind = "soldier",
) {
  const tile = entry === 0 ? game.start : game.end;
  const unit = spawnEntity(
    game.s,
    kind,
    owner,
    tileCenter(tile.tileX, tile.tileY + 1),
  );
  unit.order = { type: "idle" };
  const command = {
    type: "enter-tunnel" as const,
    playerId: owner,
    tick: game.s.tick,
    entityIds: [unit.id],
    entranceId: game.t.entrances[entry],
  };
  return { unit, command };
}
