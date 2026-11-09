import type Phaser from "phaser";
import { headquarters } from "@bac/simulation";
import { view } from "../game/session";
import { WORLD_TO_SCREEN as scale } from "../rendering/metrics";
export class BattlefieldCamera {
  constructor(private readonly scene: Phaser.Scene) {}
  fit(): void {
    const camera = this.scene.cameras.main;
    camera.setZoom(
      Math.min(
        camera.width / (view.state.map.width * 40 + 100),
        camera.height / (view.state.map.height * 40 + 60),
      ),
    );
    const padX = Math.max(
      80,
      (camera.width / camera.zoom - view.state.map.width * 40) / 2,
    );
    const padY = Math.max(
      80,
      (camera.height / camera.zoom - view.state.map.height * 40) / 2,
    );
    camera.setBounds(
      -padX,
      -padY,
      view.state.map.width * 40 + padX * 2,
      view.state.map.height * 40 + padY * 2,
    );
    camera.centerOn(view.state.map.width * 20, view.state.map.height * 20);
  }
  focusHeadquarters(): void {
    const hq = headquarters(view.state, 0);
    if (hq) this.scene.cameras.main.centerOn(hq.x * scale, hq.y * scale);
  }
  pan(keys: Record<string, Phaser.Input.Keyboard.Key>, delta: number): void {
    const speed = (delta * 0.55) / this.scene.cameras.main.zoom,
      camera = this.scene.cameras.main;
    if (keys.A!.isDown || keys.LEFT!.isDown) camera.scrollX -= speed;
    if (keys.D!.isDown || keys.RIGHT!.isDown) camera.scrollX += speed;
    if (keys.W!.isDown || keys.UP!.isDown) camera.scrollY -= speed;
    if (keys.S!.isDown || keys.DOWN!.isDown) camera.scrollY += speed;
  }
}
