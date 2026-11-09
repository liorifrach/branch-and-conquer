import "@fontsource/barlow/400.css";
import "@fontsource/barlow/500.css";
import "@fontsource/barlow/600.css";
import "@fontsource/barlow/700.css";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "./style.css";
import { battle, startRenderer } from "./game/create-renderer";
import { mountLayout } from "./ui/layout";
import { bindControls } from "./ui/controls";
import { CommandPanel } from "./ui/CommandPanel";
import { installObservations } from "./debug/observations";
import { $ } from "./ui/dom";
mountLayout(document.querySelector<HTMLDivElement>("#app")!);
const game = startRenderer($("game"));
void battle.ready.then(() => {
  $<HTMLButtonElement>("start").disabled = false;
  $<HTMLButtonElement>("home").disabled = false;
});
$("game").querySelector("canvas")?.setAttribute("aria-label", "Battlefield");
bindControls(battle);
const panel = new CommandPanel(battle);
const uiTimer = window.setInterval(() => panel.update(), 100);
window.addEventListener(
  "pagehide",
  () => {
    window.clearInterval(uiTimer);
    game.destroy(true);
  },
  { once: true },
);
if (import.meta.env.DEV) installObservations(battle);
