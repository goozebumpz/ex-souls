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

/** Сколько подсказка видна после появления, мс. */
const HINT_VISIBLE_MS = 8000;
const HINT_FADE_MS = 800;

/**
 * Подсказка управления, которая гаснет через несколько секунд и снова появляется
 * при смене устройства ввода (клавиатура ↔ геймпад).
 */
export function bindFadingHint(
  scene: Phaser.Scene,
  text: Phaser.GameObjects.Text,
  build: () => string,
): void {
  const show = () => {
    scene.tweens.killTweensOf(text);
    text.setText(build()).setAlpha(1);
    scene.tweens.add({ targets: text, alpha: 0, delay: HINT_VISIBLE_MS, duration: HINT_FADE_MS });
  };
  show();
  const unsubscribe = input.onDeviceChange(show);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);
}

/** Название области: появляется при входе и гаснет, как в souls. */
export function fadeAreaTitle(scene: Phaser.Scene, text: Phaser.GameObjects.Text): void {
  text.setAlpha(1);
  scene.tweens.add({ targets: text, alpha: 0, delay: 2500, duration: 1000 });
}

/** Подпись движения: «WASD» на клавиатуре, «L-стик» на геймпаде. */
export function moveLabel(): string {
  if (input.activeDevice === 'gamepad') return 'L-стик';
  return (['moveUp', 'moveLeft', 'moveDown', 'moveRight'] as const)
    .map((a) => input.label(a))
    .join('');
}
