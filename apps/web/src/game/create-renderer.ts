import Phaser from "phaser";
import { BattleScene } from "./BattleScene";
import { createWebGLCanvas, showWebGLUnavailable } from "./renderer-support";
export const battle = new BattleScene();
export function startRenderer(parent: HTMLElement): Phaser.Game | null {
  const graphics = createWebGLCanvas();
  if (!graphics) {
    showWebGLUnavailable();
    return null;
  }
  return new Phaser.Game({
    type: Phaser.WEBGL,
    ...graphics,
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
