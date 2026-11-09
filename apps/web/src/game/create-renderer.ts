import Phaser from "phaser";
import { BattleScene } from "./BattleScene";
export const battle = new BattleScene();
export function startRenderer(parent: HTMLElement): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: "#25382a",
    antialias: true,
    scene: battle,
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth,
      height: parent.clientHeight,
    },
    input: { keyboard: true, mouse: { preventDefaultWheel: true } },
    audio: { noAudio: true },
  });
}
