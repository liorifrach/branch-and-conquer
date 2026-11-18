import type Phaser from "phaser";
import { headquarters, isUnit } from "@bac/simulation";
import { view } from "../game/session";
import { MatchPanel } from "./MatchPanel";
import { SelectionPanel } from "./SelectionPanel";
import { ProductionPanel } from "./ProductionPanel";
import { ControlGroupPanel } from "./ControlGroupPanel";
import { updateTunnelPanel } from "./tunnel-panel";
export class CommandPanel {
  private readonly match = new MatchPanel();
  private readonly selection: SelectionPanel;
  private readonly production = new ProductionPanel();
  private readonly controlGroups = new ControlGroupPanel();
  constructor(scene: Phaser.Scene) {
    this.selection = new SelectionPanel(scene);
  }
  update(): void {
    const state = view.state,
      hq = headquarters(state, 0);
    const units = state.entities.filter((e) => e.owner === 0 && isUnit(e));
    this.match.update(state, units);
    this.selection.update(
      state.entities.filter((e) => view.selected.includes(e.id)),
    );
    this.production.update(state, hq);
    this.controlGroups.update();
    updateTunnelPanel();
  }
}
