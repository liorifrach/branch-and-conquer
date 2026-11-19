import type { DamageObserver } from "./entities";
import type { GameState } from "@bac/shared";
import { applyCommand } from "./commands/apply-command";
import { production } from "./systems/production";
import { updateUnit } from "./systems/units";
import { resolveOutcome } from "./systems/outcome";
import { resolveMines } from "./systems/mines";
import { resolveAirstrikes } from "./systems/airstrikes";
import { resolveRepairs } from "./buildings/repair";
import { revealVision } from "./systems/vision";
import { passageActions, updatePassageMove } from "./systems/passage-move";

export function step(state: GameState, observer?: DamageObserver): void {
  if (state.outcome !== "playing") return;
  const ready = state.commands.filter((c) => c.tick <= state.tick);
  state.commands = state.commands.filter((c) => c.tick > state.tick);
  for (const command of ready) applyCommand(state, command);
  for (const hq of state.entities.filter((e) => e.kind === "headquarters"))
    production(state, hq);
  const passages = passageActions(state);
  for (const entity of state.entities) {
    if (entity.kind === "headquarters" || entity.health <= 0) continue;
    const action = passages?.get(entity.id);
    if (action) updatePassageMove(state, entity, action);
    else updateUnit(state, entity, observer);
  }
  resolveRepairs(state);
  resolveMines(state, observer);
  resolveAirstrikes(state, observer);
  revealVision(state);
  resolveOutcome(state);
  state.events = state.events.filter((e) => state.tick - e.tick < 40);
  state.tick++;
}
