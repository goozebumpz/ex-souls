import type Phaser from 'phaser';
import { COLORS } from '../config.ts';

interface TextOptions {
  size?: number;
  color?: string;
  originX?: number;
}

/** Текст в едином стиле прототипа. */
export function addText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  content: string,
  { size = 8, color = COLORS.text, originX = 0.5 }: TextOptions = {},
): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, content, { fontFamily: 'monospace', fontSize: `${size}px`, color })
    .setOrigin(originX, 0.5)
    .setResolution(4);
}
