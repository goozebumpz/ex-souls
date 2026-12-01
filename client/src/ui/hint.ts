import Phaser from 'phaser';
import { input } from '../input/index.ts';

/** Текст, который перерисовывается при смене активного устройства (клавиатура ↔ геймпад). */
export function bindDeviceText(
  scene: Phaser.Scene,
  text: Phaser.GameObjects.Text,
  build: () => string,
): void {
  const render = () => text.setText(build());
  render();
  const unsubscribe = input.onDeviceChange(render);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);
}

/** Подпись движения: «WASD» на клавиатуре, «L-стик» на геймпаде. */
export function moveLabel(): string {
  if (input.activeDevice === 'gamepad') return 'L-стик';
  return (['moveUp', 'moveLeft', 'moveDown', 'moveRight'] as const)
    .map((a) => input.label(a))
    .join('');
}
