import type Phaser from 'phaser';
import { COLORS } from '../config.ts';
import { addText } from './text.ts';

/** Всплывающая и тающая надпись над объектом (урон, «Парирование!» и т. п.). */
export function floatText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  content: string,
  { size = 8, color = COLORS.text }: { size?: number; color?: string } = {},
): void {
  const text = addText(scene, x, y, content, { size, color }).setDepth(50);
  scene.tweens.add({
    targets: text,
    y: y - 14,
    alpha: 0,
    duration: 600,
    onComplete: () => text.destroy(),
  });
}
