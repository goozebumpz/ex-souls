import Phaser from 'phaser';
import { FADE_MS } from '../config.ts';
import type { SceneKey } from './keys.ts';

/**
 * Плавно гасит экран и переключает на другую сцену.
 * Повторный вызов, пока экран уже гаснет, игнорируется; незавершённое появление сцены прерывается.
 */
export function fadeToScene(scene: Phaser.Scene, key: SceneKey, data?: object): void {
  const camera = scene.cameras.main;
  const fade = camera.fadeEffect;
  // direction === true — затемнение (fade-out), false — появление (fade-in).
  if (fade.isRunning && fade.direction) return;

  // Не отключаем scene.input: флаг переживает перезапуск сцены и ломает ввод при повторном входе.
  camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
    scene.scene.start(key, data);
  });
  camera.fade(FADE_MS, 0, 0, 0, true);
}

/** Плавное появление сцены. Вызывать в начале create(). */
export function fadeIn(scene: Phaser.Scene): void {
  scene.cameras.main.fadeIn(FADE_MS, 0, 0, 0);
}
